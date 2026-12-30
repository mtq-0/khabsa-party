/**
 * One Durable Object per room. Thin adapter around RoomCore: hibernatable WebSockets, alarms for
 * authoritative timers, chunked snapshot persistence. Members are authenticated by the Worker, which
 * forwards the verified profile in a header (a DO is not reachable from the internet directly).
 */
import { DurableObject } from 'cloudflare:workers';
import { BANKS } from '../engine/banks.ts';
import { RoomCore, type Conn, type MatchRecord, type Profile, type RoomEnv, type RoomState } from '../room/core.ts';
import type { ServerMsg } from '../shared/protocol.ts';
import type { Env } from './http.ts';
import { recordMatch } from './users.ts';

const CHUNK = 400_000;

interface Attachment {
  cid: string;
  uid: string;
  profile: Profile;
}

export class RoomDO extends DurableObject<Env> {
  private core: RoomCore | null = null;
  private dirty = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private alarmAt: number | null = null;
  private seq = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const state = await this.load();
      if (state) this.boot(state);
    });
    // keep idle sockets cheap: the runtime answers pings while the object hibernates
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  private roomEnv(): RoomEnv {
    return {
      now: () => Date.now(),
      rng: () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296,
      banks: BANKS,
      persist: () => this.markDirty(),
      schedule: (at) => this.schedule(at),
      matchEnded: (rec) => this.ctx.waitUntil(this.record(rec)),
      destroy: () => this.ctx.waitUntil(this.destroy()),
    };
  }

  private boot(state: RoomState) {
    this.core = new RoomCore(this.roomEnv(), state);
    // re-attach sockets that survived hibernation
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (a) this.core.attach(this.conn(ws, a));
    }
    this.core.markOrphans();
  }

  private conn(ws: WebSocket, a: Attachment): Conn {
    return {
      id: a.cid,
      uid: a.uid,
      send: (m: ServerMsg) => {
        try {
          ws.send(JSON.stringify(m));
        } catch {
          /* socket already closing */
        }
      },
      close: (code = 1000, reason = '') => {
        try {
          ws.close(code, reason);
        } catch {
          /* already closed */
        }
      },
    };
  }

  // ---------------------------------------------------------------- persistence

  private async load(): Promise<RoomState | null> {
    const meta = await this.ctx.storage.get<{ n: number }>('room:meta');
    if (!meta) return null;
    const keys = Array.from({ length: meta.n }, (_, i) => `room:${i}`);
    const parts = await this.ctx.storage.get<string>(keys);
    const json = keys.map((k) => parts.get(k) ?? '').join('');
    const state = JSON.parse(json) as RoomState;
    // re-inflate drawings stored separately
    const g = state.game as (RoomState['game'] & { blobs?: Record<string, unknown> }) | null;
    if (g && g.blobs) {
      const ids = Object.keys(g.blobs);
      const stored = await this.ctx.storage.get(ids.map((id) => `blob:${id}`));
      for (const id of ids) g.blobs[id] = stored.get(`blob:${id}`) ?? [];
    }
    return state;
  }

  private markDirty() {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.ctx.waitUntil(this.flush());
    }, 1500);
  }

  private savedBlobs = new Set<string>();
  private blobMatch = -1;

  private async flush() {
    if (!this.dirty || !this.core) return;
    this.dirty = false;
    const s = this.core.s;
    const g = s.game as (RoomState['game'] & { blobs?: Record<string, unknown> }) | null;
    const writes: Record<string, unknown> = {};
    if (this.blobMatch !== s.matchSeq) {
      // a new game: drawings of the previous one are not needed any more
      if (this.savedBlobs.size) await this.ctx.storage.delete([...this.savedBlobs].map((id) => `blob:${id}`));
      this.savedBlobs.clear();
      this.blobMatch = s.matchSeq;
    }
    let json: string;
    if (g?.blobs) {
      for (const [id, data] of Object.entries(g.blobs)) {
        if (!this.savedBlobs.has(id)) {
          writes[`blob:${id}`] = data;
          this.savedBlobs.add(id);
        }
      }
      json = JSON.stringify({ ...s, game: { ...g, blobs: Object.fromEntries(Object.keys(g.blobs).map((k) => [k, 0])) } });
    } else json = JSON.stringify(s);
    const n = Math.max(1, Math.ceil(json.length / CHUNK));
    for (let i = 0; i < n; i++) writes[`room:${i}`] = json.slice(i * CHUNK, (i + 1) * CHUNK);
    writes['room:meta'] = { n };
    await this.ctx.storage.put(writes);
  }

  private schedule(at: number | null) {
    if (at === this.alarmAt) return;
    this.alarmAt = at;
    if (at == null) this.ctx.waitUntil(this.ctx.storage.deleteAlarm());
    else this.ctx.waitUntil(this.ctx.storage.setAlarm(at));
  }

  private async record(rec: MatchRecord) {
    try {
      await recordMatch(this.env, rec);
    } catch (e) {
      console.error('recordMatch failed', e);
    }
  }

  private async destroy() {
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'room closed');
    this.core = null;
    this.dirty = false;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  // ---------------------------------------------------------------- entry points

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/create') {
      if (this.core) return new Response('exists', { status: 409 });
      const code = url.searchParams.get('code')!;
      this.boot(RoomCore.fresh(code, Date.now()));
      this.markDirty();
      await this.flush();
      // an empty room that nobody joins disappears on its own
      this.core!.wake();
      return new Response('ok');
    }
    if (url.pathname === '/info') {
      if (!this.core) return Response.json({ exists: false });
      const s = this.core.s;
      return Response.json({ exists: true, players: s.order.length, online: this.core.online().length, locked: s.locked, game: s.gameId, stage: s.stage });
    }
    if (url.pathname === '/ws') {
      if (!this.core) return new Response('no room', { status: 404 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      const profile = JSON.parse(decodeURIComponent(req.headers.get('X-Profile') ?? 'null')) as Profile | null;
      if (!profile) return new Response('unauthorized', { status: 401 });
      const deny = this.core.canJoin(profile.id);
      if (deny) return new Response(deny, { status: 403 });
      const pair = new WebSocketPair();
      const [client, server] = [pair[0], pair[1]];
      const a: Attachment = { cid: `${Date.now().toString(36)}-${++this.seq}-${Math.random().toString(36).slice(2, 7)}`, uid: profile.id, profile };
      this.ctx.acceptWebSocket(server, [profile.id]);
      server.serializeAttachment(a);
      this.core.connect(this.conn(server, a), profile);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('not found', { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const a = ws.deserializeAttachment() as Attachment | null;
    if (!a || !this.core) return ws.close(1011, 'gone');
    if (typeof message !== 'string') return;
    this.core.message(a.cid, message);
  }

  async webSocketClose(ws: WebSocket) {
    const a = ws.deserializeAttachment() as Attachment | null;
    if (a && this.core) this.core.disconnect(a.cid);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    this.alarmAt = null;
    if (!this.core) return;
    this.core.wake();
    await this.flush();
  }
}
