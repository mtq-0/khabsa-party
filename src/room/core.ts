/**
 * RoomCore — the authoritative state machine of one room. Pure TypeScript (no Cloudflare APIs) so the
 * whole multiplayer logic runs in unit tests; the Durable Object (src/worker/roomDO.ts) is a thin adapter.
 *
 * Guarantees:
 *  - every state change goes through `mutate()`: version++, persist, personalised broadcast
 *  - engine actions run on a structuredClone draft and are committed only if they do not throw
 *  - actions are de-duplicated by client action id and rejected when their phase key is stale
 *  - secrets only leave through Mode.view(state, viewer)
 */
import { sanitizeAvatar, type Avatar } from '../shared/characters.ts';
import { GAMES, GAME_IDS, isGameId, partySettings, sanitizeSettings, type GameId, type GameSettings } from '../shared/games.ts';
import { matchXp } from '../shared/progression.ts';
import { BRUSH_SIZES, MAX_ROOM_PLAYERS, REACTIONS, type ChatLine, type ClientMsg, type FinalResults, type MemberView, type PartyConfig, type PartyView, type RoomView, type ServerMsg, type Stroke } from '../shared/protocol.ts';
import { cleanText, maskProfanity, normalize, validName } from '../shared/text.ts';
import type { Banks } from '../engine/content.ts';
import { categoriesFor, createSource } from '../engine/content.ts';
import { GameError, type Base, type Carry, type Ctx, type Mode } from '../engine/kit.ts';
import { CATEGORY_KIND, MODES } from '../engine/registry.ts';
import { parseStroke } from '../engine/strokes.ts';


export interface Profile {
  id: string;
  name: string;
  avatar: Avatar;
  level: number;
  title: string | null;
  guest: boolean;
  achievements: string[];
}

export interface Member extends Omit<Profile, 'achievements'> {
  achievements: string[];
  joinedAt: number;
  offlineSince: number | null;
  ready: boolean;
  voice: { on: boolean; muted: boolean };
}

export interface PartyState extends PartyView {
  /** aggregated per-player stats over the party (for the funny end screen) */
  agg: Record<string, Record<string, number>>;
  autoNextAt: number | null;
}

export interface MatchRecord {
  matchId: string;
  gameId: GameId;
  code: string;
  startedAt: number;
  endedAt: number;
  players: { id: string; guest: boolean; place: number; score: number; won: boolean; stats: Record<string, number>; xp: number }[];
  party: { finished: boolean; winners: string[] } | null;
}

export interface RoomState {
  code: string;
  createdAt: number;
  hostId: string;
  hostOfflineSince: number | null;
  members: Record<string, Member>;
  order: string[];
  banned: string[];
  stage: RoomView['stage'];
  countdownEnd: number | null;
  gameId: GameId | 'party';
  settings: Partial<Record<GameId, GameSettings>>;
  party: PartyState | null;
  partyConfig: PartyConfig;
  game: Base | null;
  gameStartedAt: number;
  matchSeq: number;
  results: RoomView['results'];
  recent: string[];
  carry: Carry;
  chat: ChatLine[];
  chatSeq: number;
  chatOn: boolean;
  locked: boolean;
  version: number;
  canvas: { key: string; strokes: Stroke[]; size: number } | null;
  actionIds: string[];
  lastActive: number;
}

export interface Conn {
  id: string;
  uid: string;
  send(msg: ServerMsg): void;
  close(code?: number, reason?: string): void;
}

export interface RoomEnv {
  now(): number;
  rng(): number;
  banks: Banks;
  /** persist the full snapshot (adapter may debounce) */
  persist(state: RoomState): void;
  /** schedule the next wake-up (alarm) or clear it */
  schedule(at: number | null): void;
  /** a game finished: record progression */
  matchEnded(rec: MatchRecord): void;
  /** the room is gone: delete storage */
  destroy(): void;
}

export const HOST_GRACE_MS = 20_000;
export const LOBBY_DROP_MS = 3 * 60_000;
export const GAME_DROP_MS = 2 * 60_000;
export const ROOM_DROP_MS = 10 * 60_000;
export const ROOM_IDLE_MS = 15 * 60_000;
const COUNTDOWN_MS = 3500;
const PARTY_AUTO_NEXT_MS = 20_000;
const MAX_CANVAS_NUMBERS = 80_000;
const PARTY_POINTS = [10, 7, 5, 3, 2, 1];

/** token bucket per connection and message class */
class Bucket {
  tokens: number;
  last: number;
  constructor(
    private rate: number,
    private burst: number,
    now: number,
  ) {
    this.tokens = burst;
    this.last = now;
  }
  take(now: number, n = 1): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < n) return false;
    this.tokens -= n;
    return true;
  }
}

interface ConnMeta {
  conn: Conn;
  act: Bucket;
  chat: Bucket;
  draw: Bucket;
  rtc: Bucket;
  strikes: number;
}

export class RoomCore {
  s: RoomState;
  private conns = new Map<string, ConnMeta>();
  private categories: Record<string, { slug: string; name: string }[]>;
  private engineWake: number | null = null;
  private allCategorySlugs: string[];

  constructor(
    private env: RoomEnv,
    state: RoomState,
  ) {
    this.s = state;
    this.categories = Object.fromEntries(Object.entries(CATEGORY_KIND).map(([g, kind]) => [g, categoriesFor(env.banks, kind!)]));
    this.allCategorySlugs = env.banks.categories.map((c) => c.slug);
  }

  static fresh(code: string, now: number): RoomState {
    return {
      code,
      createdAt: now,
      hostId: '',
      hostOfflineSince: null,
      members: {},
      order: [],
      banned: [],
      stage: 'lobby',
      countdownEnd: null,
      gameId: 'outsider',
      settings: {},
      party: null,
      partyConfig: { playlist: [], length: 'short' },
      game: null,
      gameStartedAt: 0,
      matchSeq: 0,
      results: null,
      recent: [],
      carry: { roleCounts: {}, lastRole: [] },
      chat: [],
      chatSeq: 0,
      chatOn: true,
      locked: false,
      version: 0,
      canvas: null,
      actionIds: [],
      lastActive: now,
    };
  }

  // ------------------------------------------------------------------ connections

  /** Returns an error code if the profile may not join. */
  canJoin(uid: string): string | null {
    if (this.s.banned.includes(uid)) return 'BANNED';
    if (this.s.members[uid]) return null;
    if (this.s.locked) return 'LOCKED';
    if (this.s.order.length >= MAX_ROOM_PLAYERS) return 'FULL';
    return null;
  }

  connect(conn: Conn, p: Profile): string | null {
    const err = this.canJoin(p.id);
    if (err) return err;
    const now = this.env.now();
    // one live connection per member: a new tab/refresh replaces the old socket
    for (const [id, m] of this.conns) {
      if (m.conn.uid === p.id && id !== conn.id) {
        m.conn.send({ t: 'bye', reason: 'replaced' });
        m.conn.close(4000, 'replaced');
        this.conns.delete(id);
      }
    }
    this.conns.set(conn.id, { conn, act: new Bucket(8, 20, now), chat: new Bucket(1, 4, now), draw: new Bucket(40, 80, now), rtc: new Bucket(30, 60, now), strikes: 0 });
    this.mutate(() => {
      const existing = this.s.members[p.id];
      if (existing) {
        existing.offlineSince = null;
        existing.name = p.name;
        existing.avatar = p.avatar;
        existing.level = p.level;
        existing.title = p.title;
        existing.guest = p.guest;
        existing.achievements = p.achievements;
      } else {
        this.s.members[p.id] = { ...p, joinedAt: now, offlineSince: null, ready: false, voice: { on: false, muted: true } };
        this.s.order.push(p.id);
        this.system(`${p.name} دخل الغرفة`);
      }
      if (!this.s.hostId || !this.s.members[this.s.hostId]) this.s.hostId = p.id;
      if (this.s.hostId === p.id) this.s.hostOfflineSince = null;
    });
    // late joiners get the shared canvas and the recent chat
    if (this.s.canvas) conn.send({ t: 'sync', k: this.s.canvas.key, strokes: this.s.canvas.strokes });
    if (this.s.chat.length) conn.send({ t: 'history', lines: this.s.chat.slice(-40) });
    return null;
  }

  /**
   * After a restart: members without a live socket are offline now (their close events were lost),
   * so they can be dropped, a missing host replaced and an empty room expired.
   */
  markOrphans() {
    const now = this.env.now();
    let changed = false;
    for (const m of Object.values(this.s.members)) {
      if (m.offlineSince == null && !this.connected(m.id)) {
        m.offlineSince = now;
        m.voice = { on: false, muted: true };
        changed = true;
      }
    }
    if (this.s.hostId && !this.connected(this.s.hostId) && this.s.hostOfflineSince == null) {
      this.s.hostOfflineSince = now;
      changed = true;
    }
    if (changed) this.env.persist(this.s);
    this.reschedule();
  }

  /** Re-registers a socket that survived hibernation (no state change). */
  attach(conn: Conn) {
    const now = this.env.now();
    if (!this.s.members[conn.uid]) return conn.close(4004, 'not a member');
    this.conns.set(conn.id, { conn, act: new Bucket(8, 20, now), chat: new Bucket(1, 4, now), draw: new Bucket(40, 80, now), rtc: new Bucket(30, 60, now), strikes: 0 });
  }

  disconnect(connId: string) {
    const m = this.conns.get(connId);
    if (!m) return;
    this.conns.delete(connId);
    const uid = m.conn.uid;
    if ([...this.conns.values()].some((c) => c.conn.uid === uid)) return;
    const mem = this.s.members[uid];
    if (!mem) return;
    this.mutate(() => {
      mem.offlineSince = this.env.now();
      mem.voice = { on: false, muted: true };
      if (this.s.hostId === uid) this.s.hostOfflineSince = this.env.now();
    });
    // tell peers to drop the voice connection
    this.broadcastRaw({ t: 'rtc', from: uid, d: { type: 'bye' } }, uid);
  }

  connected(uid: string) {
    for (const m of this.conns.values()) if (m.conn.uid === uid) return true;
    return false;
  }

  // ------------------------------------------------------------------ messages

  message(connId: string, raw: string) {
    const meta = this.conns.get(connId);
    if (!meta) return;
    const now = this.env.now();
    if (raw.length > 100_000) return this.strike(meta, 'الرسالة كبيرة كثير');
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return this.strike(meta, 'رسالة غير مفهومة');
    }
    if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') return this.strike(meta, 'رسالة غير مفهومة');
    const uid = meta.conn.uid;
    if (!this.s.members[uid]) return;
    switch (msg.t) {
      case 'ping':
        return meta.conn.send({ t: 'pong', now });
      case 'act': {
        const id = typeof msg.id === 'string' ? msg.id.slice(0, 40) : '';
        if (!meta.act.take(now)) return meta.conn.send({ t: 'ack', id, ok: false, code: 'RATE', msg: 'شوي شوي! استنى ثانية.' });
        return this.action(meta.conn, id, String(msg.a ?? '').slice(0, 40), msg.p, typeof msg.k === 'string' ? msg.k : undefined);
      }
      case 'chat': {
        if (!meta.chat.take(now)) return;
        return this.chat(uid, msg.text);
      }
      case 'react': {
        if (!meta.chat.take(now, 0.5)) return;
        if (!(REACTIONS as readonly string[]).includes(msg.r)) return;
        return this.broadcastRaw({ t: 'react', from: uid, r: msg.r });
      }
      case 'draw':
        if (!meta.draw.take(now)) return;
        return this.draw(uid, msg);
      case 'rtc': {
        if (!meta.rtc.take(now)) return;
        const to = typeof msg.to === 'string' ? msg.to : '';
        if (!this.s.members[to] || to === uid) return;
        const d = msg.d;
        if (JSON.stringify(d ?? null).length > 20_000) return;
        for (const c of this.conns.values()) if (c.conn.uid === to) c.conn.send({ t: 'rtc', from: uid, d });
        return;
      }
      case 'voice': {
        if (!meta.act.take(now, 0.5)) return;
        const mem = this.s.members[uid];
        const next = { on: !!msg.on, muted: !!msg.muted };
        if (mem.voice.on === next.on && mem.voice.muted === next.muted) return;
        return this.mutate(() => (mem.voice = next));
      }
      case 'blob': {
        if (!meta.act.take(now, 0.25)) return;
        const g = this.s.game;
        const mode = g ? MODES[g.gameId] : null;
        if (!g || !mode?.blob || typeof msg.id !== 'string') return;
        const data = mode.blob(g, uid, msg.id.slice(0, 24));
        meta.conn.send({ t: 'blob', id: msg.id, data: data ?? null });
        return;
      }
      default:
        return this.strike(meta, 'رسالة غير معروفة');
    }
  }

  private strike(meta: ConnMeta, _why: string) {
    meta.strikes += 1;
    if (meta.strikes > 20) meta.conn.close(4008, 'abuse');
  }

  private chat(uid: string, text: unknown) {
    if (!this.s.chatOn) return;
    let t = maskProfanity(cleanText(text, 200));
    if (!t) return;
    // never leak a secret word through the chat
    const g = this.s.game;
    const secrets = g && !g.done ? MODES[g.gameId].secrets?.(g) ?? [] : [];
    for (const w of secrets) {
      const nw = normalize(w);
      if (nw && normalize(t).includes(nw)) {
        t = '🤐 (رسالة فيها الكلمة السرية، انخفت)';
        break;
      }
    }
    const line: ChatLine = { id: ++this.s.chatSeq, from: uid, text: t, at: this.env.now() };
    this.s.chat.push(line);
    if (this.s.chat.length > 60) this.s.chat.shift();
    this.broadcastRaw({ t: 'chat', m: line });
    this.env.persist(this.s);
  }

  private system(text: string) {
    const line: ChatLine = { id: ++this.s.chatSeq, from: '', text, at: this.env.now(), sys: true };
    this.s.chat.push(line);
    if (this.s.chat.length > 60) this.s.chat.shift();
    this.broadcastRaw({ t: 'chat', m: line });
  }

  private draw(uid: string, msg: Extract<ClientMsg, { t: 'draw' }>) {
    const g = this.s.game;
    const c = g ? MODES[g.gameId].canvas?.(g) : null;
    if (!g || !c || !c.drawers.includes(uid) || msg.k !== c.key) return;
    if (msg.op) {
      if (!c.persist || !this.s.canvas || this.s.canvas.key !== c.key) return;
      if (msg.op === 'clear') this.s.canvas.strokes = [];
      else if (msg.op === 'undo') {
        const last = this.s.canvas.strokes[this.s.canvas.strokes.length - 1];
        if (last) this.s.canvas.strokes = this.s.canvas.strokes.filter((s) => (last.g === undefined ? s !== last : s.g !== last.g));
      }
      this.s.canvas.size = this.s.canvas.strokes.reduce((t, s) => t + s.p.length, 0);
      this.broadcastRaw({ t: 'draw', from: uid, k: c.key, op: msg.op }, uid);
      this.env.persist(this.s);
      return;
    }
    let stroke: Stroke;
    try {
      stroke = parseStroke(msg.s, 200);
    } catch {
      return;
    }
    if (stroke.w >= BRUSH_SIZES.length) return;
    if (c.persist) {
      if (!this.s.canvas || this.s.canvas.key !== c.key) this.s.canvas = { key: c.key, strokes: [], size: 0 };
      if (this.s.canvas.size + stroke.p.length > MAX_CANVAS_NUMBERS) return;
      this.s.canvas.strokes.push(stroke);
      this.s.canvas.size += stroke.p.length;
      this.env.persist(this.s);
    }
    this.broadcastRaw({ t: 'draw', from: uid, k: c.key, s: stroke, live: !c.persist }, uid);
  }

  // ------------------------------------------------------------------ actions

  private action(conn: Conn, id: string, a: string, p: unknown, k?: string) {
    const ack = (err?: { code: string; msg: string }) => conn.send(err ? { t: 'ack', id, ok: false, ...err } : { t: 'ack', id, ok: true });
    if (id && this.s.actionIds.includes(id)) return ack();
    const uid = conn.uid;
    try {
      this.mutate(() => {
        this.apply(uid, a, p, k);
        if (id) {
          this.s.actionIds.push(id);
          if (this.s.actionIds.length > 300) this.s.actionIds.shift();
        }
      });
      ack();
    } catch (e) {
      if (e instanceof GameError || e instanceof RoomError) return ack({ code: e.code, msg: e.message });
      console.error('action failed', a, e);
      ack({ code: 'INTERNAL', msg: 'صار خطأ. جرّب كمان مرة.' });
    }
  }

  private isHost(uid: string) {
    return this.s.hostId === uid;
  }
  private requireHost(uid: string) {
    if (!this.isHost(uid)) throw new RoomError('FORBIDDEN', 'هاي للمضيف بس.');
  }

  private apply(uid: string, a: string, p: unknown, k?: string): void {
    const s = this.s;
    const me = s.members[uid];
    const po = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
    s.lastActive = this.env.now();
    if (a.startsWith('g:')) {
      const g = s.game;
      if (!g || s.stage !== 'playing') throw new RoomError('INVALID', 'ما في لعبة شغالة.');
      const type = a.slice(2);
      if (type.startsWith('host:')) this.requireHost(uid);
      if (k && k !== g.key) throw new GameError('STALE', 'الجولة تغيّرت.');
      const draft = structuredClone(g);
      MODES[g.gameId].act(draft, uid, type, p, this.ctx());
      this.commitGame(draft);
      return;
    }
    switch (a) {
      case 'ready':
        if (s.stage !== 'lobby' && s.stage !== 'results') throw new RoomError('INVALID');
        me.ready = po.on !== false;
        return;
      case 'profile': {
        const name = po.name === undefined ? me.name : validName(po.name);
        if (!name) throw new RoomError('VALIDATION', 'الاسم لازم يكون من 2 لـ 16 حرف.');
        me.name = name;
        if (po.avatar !== undefined) me.avatar = sanitizeAvatar(po.avatar, me.level, me.achievements);
        if (s.game) s.game.names[uid] = name;
        return;
      }
      case 'set-game': {
        this.requireHost(uid);
        if (s.stage === 'playing' || s.stage === 'countdown') throw new RoomError('INVALID', 'خلّصوا اللعبة الأول.');
        const g = po.game;
        if (g !== 'party' && !isGameId(g)) throw new RoomError('VALIDATION');
        s.gameId = g as GameId | 'party';
        for (const m of Object.values(s.members)) m.ready = false;
        return;
      }
      case 'settings': {
        this.requireHost(uid);
        if (s.stage === 'playing') throw new RoomError('INVALID');
        if (po.game === 'party') {
          const pl = Array.isArray(po.playlist) ? po.playlist.filter(isGameId).slice(0, 10) : [];
          s.partyConfig = { playlist: [...new Set(pl)] as GameId[], length: po.length === 'long' ? 'long' : 'short' };
          return;
        }
        if (!isGameId(po.game)) throw new RoomError('VALIDATION');
        s.settings[po.game] = sanitizeSettings(po.game, po.settings, this.allCategorySlugs);
        return;
      }
      case 'start': {
        this.requireHost(uid);
        if (s.stage !== 'lobby' && s.stage !== 'results') throw new RoomError('INVALID');
        const n = this.online().length;
        if (s.gameId === 'party') {
          if (n < 3) throw new RoomError('INVALID', 'حفلة خبصة بدها 3 لاعبين على الأقل.');
          s.party = this.newParty(n);
        } else {
          s.party = null;
          const meta = GAMES[s.gameId];
          if (n < meta.min) throw new RoomError('INVALID', `هاللعبة بدها ${meta.min} لاعبين على الأقل.`);
          if (n > meta.max) throw new RoomError('INVALID', `هاللعبة لحد ${meta.max} لاعبين.`);
        }
        s.stage = 'countdown';
        s.countdownEnd = this.env.now() + COUNTDOWN_MS;
        s.results = null;
        return;
      }
      case 'cancel-start':
        this.requireHost(uid);
        if (s.stage !== 'countdown') throw new RoomError('INVALID');
        s.stage = 'lobby';
        s.countdownEnd = null;
        s.party = null;
        return;
      case 'rematch':
        this.requireHost(uid);
        if (s.stage !== 'results' || s.party) throw new RoomError('INVALID');
        return this.apply(uid, 'start', {}, undefined);
      case 'party-next':
        this.requireHost(uid);
        if (s.stage !== 'results' || !s.party || s.party.finished) throw new RoomError('INVALID');
        return this.partyNext();
      case 'to-lobby':
        this.requireHost(uid);
        if (s.stage === 'playing' || s.stage === 'countdown') this.abortGame();
        s.stage = 'lobby';
        s.results = null;
        s.party = null;
        s.countdownEnd = null;
        for (const m of Object.values(s.members)) m.ready = false;
        return;
      case 'kick': {
        this.requireHost(uid);
        const t = String(po.target ?? '');
        if (!s.members[t] || t === uid) throw new RoomError('VALIDATION');
        s.banned.push(t);
        this.removeMember(t, `${s.members[t].name} انطرد من الغرفة`);
        for (const [cid, m] of this.conns) {
          if (m.conn.uid === t) {
            m.conn.send({ t: 'bye', reason: 'kicked' });
            m.conn.close(4003, 'kicked');
            this.conns.delete(cid);
          }
        }
        return;
      }
      case 'transfer-host': {
        this.requireHost(uid);
        const t = String(po.target ?? '');
        if (!s.members[t] || !this.connected(t)) throw new RoomError('VALIDATION');
        s.hostId = t;
        s.hostOfflineSince = null;
        this.system(`${s.members[t].name} صار المضيف`);
        return;
      }
      case 'lock':
        this.requireHost(uid);
        s.locked = po.on === true;
        return;
      case 'chat-toggle':
        this.requireHost(uid);
        s.chatOn = po.on !== false;
        return;
      case 'leave': {
        this.removeMember(uid, `${me.name} طلع من الغرفة`);
        for (const [cid, m] of this.conns) {
          if (m.conn.uid === uid) {
            m.conn.send({ t: 'bye', reason: 'closed' });
            m.conn.close(1000, 'left');
            this.conns.delete(cid);
          }
        }
        return;
      }
      default:
        throw new RoomError('INVALID', 'حركة مش معروفة.');
    }
  }

  // ------------------------------------------------------------------ game lifecycle

  private ctx(): Ctx {
    return { now: this.env.now(), rng: () => this.env.rng() };
  }

  online() {
    return this.s.order.filter((id) => this.connected(id));
  }

  private startGame(gameId: GameId): void {
    const s = this.s;
    const players = this.online().map((id) => ({ id, name: s.members[id].name }));
    const meta = GAMES[gameId];
    if (players.length < meta.min || players.length > meta.max) {
      // somebody left during the countdown (or the party reached a game that does not fit)
      if (s.party && !s.party.finished) {
        const next = s.party.games.findIndex((g, i) => i > s.party!.index && GAMES[g].min <= players.length && GAMES[g].max >= players.length);
        if (next > 0 && players.length >= 2) {
          this.system(`${meta.name} ما بتزبط بـ ${players.length} لاعبين، رحنا عاللعبة الجاية`);
          s.party.index = next;
          return this.startGame(s.party.games[next]);
        }
      }
      s.stage = 'lobby';
      s.countdownEnd = null;
      s.party = null;
      this.system(players.length < meta.min ? `${meta.name} بدها ${meta.min} لاعبين على الأقل.` : `${meta.name} لحد ${meta.max} لاعبين.`);
      return;
    }
    const settings = s.party ? partySettings(gameId, s.party.config.length) : (s.settings[gameId] ?? sanitizeSettings(gameId, {}, this.allCategorySlugs));
    const content = createSource(this.env.banks, () => this.env.rng(), s.recent);
    s.game = MODES[gameId].init({ players, settings, content, carry: s.carry }, this.ctx());
    s.gameStartedAt = this.env.now();
    s.stage = 'playing';
    s.countdownEnd = null;
    s.canvas = null;
    s.matchSeq += 1;
    for (const m of Object.values(s.members)) m.ready = false;
    this.afterGameChange();
  }

  private commitGame(draft: Base) {
    this.s.game = draft;
    this.afterGameChange();
  }

  /** canvas key changes + finished games */
  private afterGameChange() {
    const s = this.s;
    const g = s.game;
    if (!g) return;
    const c = MODES[g.gameId].canvas?.(g);
    if (s.canvas && (!c || !c.persist || c.key !== s.canvas.key)) s.canvas = null;
    if (g.done) this.gameOver();
  }

  private abortGame() {
    this.s.game = null;
    this.s.canvas = null;
  }

  private gameOver() {
    const s = this.s;
    const g = s.game!;
    const res = g.results as FinalResults;
    s.carry = g.carry;
    const now = this.env.now();
    const minutes = (now - s.gameStartedAt) / 60_000;
    const n = res.ranking.length;
    const xp: Record<string, number> = {};
    for (const r of res.ranking) xp[r.playerId] = matchXp(r.place, n, res.winners.includes(r.playerId), minutes);
    // progression needs a real match: 2+ players and at least a minute of play (no solo/skip farming)
    const counts = n >= 2 && minutes >= 1;
    if (!counts) for (const k of Object.keys(xp)) xp[k] = 0;
    s.results = { ...res, stats: undefined, gameId: g.gameId, xp, names: g.names };
    if (s.party) this.partyScore(g.gameId, res);
    s.game = null;
    s.canvas = null;
    s.stage = 'results';
    const rec: MatchRecord = {
      matchId: `${s.code}-${s.createdAt}-${s.matchSeq}`,
      gameId: g.gameId,
      code: s.code,
      startedAt: s.gameStartedAt,
      endedAt: now,
      players: res.ranking.map((r) => ({ id: r.playerId, guest: s.members[r.playerId]?.guest ?? true, place: r.place, score: r.score, won: res.winners.includes(r.playerId), stats: res.stats?.[r.playerId] ?? {}, xp: xp[r.playerId] })),
      party: s.party?.finished ? { finished: true, winners: this.partyWinners() } : null,
    };
    if (counts) this.env.matchEnded(rec);
  }

  // ------------------------------------------------------------------ party mode

  private newParty(n: number): PartyState {
    const cfg = this.s.partyConfig;
    const fits = (g: GameId) => GAMES[g].min <= n && GAMES[g].max >= n;
    let games = cfg.playlist.filter(fits);
    if (!games.length) {
      const want = cfg.length === 'long' ? 6 : 4;
      // mix families: never two of the same family in a row, prefer quick games
      const pool = [...GAME_IDS].filter(fits).sort(() => this.env.rng() - 0.5);
      games = [];
      for (const g of pool) {
        if (games.length >= want) break;
        if (games.length && GAMES[games[games.length - 1]].family === GAMES[g].family) continue;
        if (games.filter((x) => GAMES[x].family === GAMES[g].family).length >= 2) continue;
        games.push(g);
      }
    }
    return { config: cfg, index: 0, games, scores: {}, history: [], finale: games.length === 1, finished: false, stats: null, agg: {}, autoNextAt: null };
  }

  private partyScore(gameId: GameId, res: FinalResults) {
    const p = this.s.party!;
    const mult = p.index === p.games.length - 1 ? 2 : 1;
    const points: Record<string, number> = {};
    for (const r of res.ranking) {
      const base = r.score > 0 || res.winners.length === 0 ? PARTY_POINTS[Math.min(r.place - 1, PARTY_POINTS.length - 1)] : 1;
      points[r.playerId] = base * mult;
      p.scores[r.playerId] = (p.scores[r.playerId] ?? 0) + points[r.playerId];
    }
    for (const [pid, st] of Object.entries(res.stats ?? {})) {
      const a = (p.agg[pid] ??= {});
      for (const [k, v] of Object.entries(st)) a[k] = (a[k] ?? 0) + v;
    }
    for (const w of res.winners) {
      const a = (p.agg[w] ??= {});
      a.wins = (a.wins ?? 0) + 1;
    }
    p.history.push({ game: gameId, points, winners: res.winners });
    if (p.index >= p.games.length - 1) {
      p.finished = true;
      p.stats = this.partyStats();
      p.autoNextAt = null;
    } else p.autoNextAt = this.env.now() + PARTY_AUTO_NEXT_MS;
  }

  private partyWinners() {
    const p = this.s.party!;
    const top = Math.max(0, ...Object.values(p.scores));
    return Object.keys(p.scores).filter((k) => p.scores[k] === top && top > 0);
  }

  private partyStats(): PartyView['stats'] {
    const p = this.s.party!;
    const top = (key: string) => Object.entries(p.agg).map(([id, a]) => [id, a[key] ?? 0] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
    const out: { title: string; playerId: string; detail: string }[] = [];
    const add = (key: string, title: string, detail: (n: number) => string) => {
      const t = top(key);
      if (t) out.push({ title, playerId: t[0], detail: detail(t[1]) });
    };
    for (const w of this.partyWinners()) out.push({ title: 'ملك الحفلة', playerId: w, detail: `${p.scores[w]} نقطة حفلة` });
    add('outsiderEscaped', 'زي الزيبق', (n) => `كان برا وما انمسك ${n} مرات`);
    add('caughtOutsider', 'شرلوك الشلة', (n) => `كشف اللي برا ${n} مرات`);
    add('fooled', 'كذّاب الحفلة', (n) => `ضحك على ${n} ناس`);
    add('laughVotes', 'المهضوم', (n) => `${n} أصوات على تعليقاته`);
    add('artVotes', 'بيكاسو', (n) => `${n} أصوات على رسماته`);
    add('brainMatches', 'نفس مخ الشلة', (n) => `طابق ${n} مرات`);
    add('wins', 'ما بيشبع فوز', (n) => `ربح ${n} ألعاب`);
    const low = Object.entries(p.scores).sort((a, b) => a[1] - b[1])[0];
    if (low && Object.keys(p.scores).length > 2) out.push({ title: 'بطل المحاولات', playerId: low[0], detail: 'المهم المشاركة... صح؟' });
    return out.slice(0, 7);
  }

  private partyNext() {
    const p = this.s.party!;
    p.index += 1;
    p.finale = p.index === p.games.length - 1;
    p.autoNextAt = null;
    this.s.stage = 'countdown';
    this.s.countdownEnd = this.env.now() + COUNTDOWN_MS;
    this.s.results = null;
  }

  // ------------------------------------------------------------------ members

  private removeMember(uid: string, note: string) {
    const s = this.s;
    if (!s.members[uid]) return;
    if (s.game && s.game.players.includes(uid)) {
      const draft = structuredClone(s.game);
      MODES[draft.gameId].leave(draft, uid, this.ctx());
      this.commitGame(draft);
    }
    delete s.members[uid];
    s.order = s.order.filter((x) => x !== uid);
    this.system(note);
    if (s.hostId === uid) this.pickHost();
    if (s.stage === 'countdown' && this.online().length < 1) {
      s.stage = 'lobby';
      s.countdownEnd = null;
    }
  }

  private pickHost() {
    const s = this.s;
    const next = s.order.find((id) => this.connected(id)) ?? s.order[0] ?? '';
    if (next && next !== s.hostId) {
      s.hostId = next;
      s.hostOfflineSince = this.connected(next) ? null : this.env.now();
      this.system(`${s.members[next].name} صار المضيف`);
    } else if (!next) s.hostId = '';
  }

  // ------------------------------------------------------------------ timers

  /** Called by the alarm (and safe to call any time). */
  wake() {
    const now = this.env.now();
    const s = this.s;
    let changed = false;
    const apply = (fn: () => void) => {
      fn();
      changed = true;
    };
    // countdown → start
    if (s.stage === 'countdown' && s.countdownEnd != null && now >= s.countdownEnd) {
      apply(() => {
        const gid = s.party ? s.party.games[s.party.index] : (s.gameId as GameId);
        try {
          this.startGame(gid);
        } catch (e) {
          s.stage = 'lobby';
          s.countdownEnd = null;
          this.system(e instanceof GameError ? e.message : 'ما زبطت اللعبة. جرّبوا لعبة ثانية.');
        }
      });
    }
    // game deadlines (loop: one tick may lead straight into another expired phase)
    for (let i = 0; i < 20 && s.game && s.stage === 'playing' && s.game.deadline != null && now >= s.game.deadline; i++) {
      apply(() => {
        const draft = structuredClone(s.game!);
        MODES[draft.gameId].tick(draft, this.ctx());
        this.commitGame(draft);
      });
    }
    // engine wake-ups (hint reveals) just need a fresh broadcast
    if (this.engineWake != null && now >= this.engineWake) {
      this.engineWake = null;
      changed = true;
    }
    // party: next game automatically
    if (s.stage === 'results' && s.party && !s.party.finished && s.party.autoNextAt != null && now >= s.party.autoNextAt) apply(() => this.partyNext());
    // host migration
    if (s.hostId && !this.connected(s.hostId) && s.hostOfflineSince != null && now - s.hostOfflineSince >= HOST_GRACE_MS && this.online().length) apply(() => this.pickHost());
    // offline members
    for (const id of [...s.order]) {
      const m = s.members[id];
      if (!m || m.offlineSince == null) continue;
      const off = now - m.offlineSince;
      if (s.game && s.game.players.includes(id) && off >= GAME_DROP_MS) {
        apply(() => {
          const draft = structuredClone(s.game!);
          MODES[draft.gameId].leave(draft, id, this.ctx());
          this.commitGame(draft);
          this.system(`${m.name} انقطع، كمّلوا بدونه`);
        });
      }
      const limit = s.stage === 'lobby' ? LOBBY_DROP_MS : ROOM_DROP_MS;
      if (off >= limit && !(s.game && s.game.players.includes(id))) apply(() => this.removeMember(id, `${m.name} طلع (انقطع)`));
    }
    // nobody here for a long time: the room closes
    if (!this.online().length && now - this.lastSeenAnyone() >= ROOM_IDLE_MS) {
      this.env.destroy();
      return;
    }
    if (changed) this.mutate(() => {});
    else this.reschedule();
  }

  private lastSeenAnyone() {
    const times = Object.values(this.s.members).map((m) => m.offlineSince ?? this.env.now());
    return times.length ? Math.max(...times) : this.s.lastActive;
  }

  nextWake(): number | null {
    const s = this.s;
    const now = this.env.now();
    const t: number[] = [];
    if (s.stage === 'countdown' && s.countdownEnd) t.push(s.countdownEnd);
    if (s.game?.deadline != null) t.push(s.game.deadline);
    const w = s.game ? MODES[s.game.gameId].wake?.(s.game, now) : null;
    this.engineWake = w ?? null;
    if (w != null) t.push(w);
    if (s.party?.autoNextAt && s.stage === 'results') t.push(s.party.autoNextAt);
    // host migration can only happen when somebody is online to take over
    if (s.hostId && s.hostOfflineSince != null && this.online().length) t.push(s.hostOfflineSince + HOST_GRACE_MS);
    for (const m of Object.values(s.members)) {
      if (m.offlineSince == null) continue;
      if (s.game?.players.includes(m.id)) t.push(m.offlineSince + GAME_DROP_MS);
      t.push(m.offlineSince + (s.stage === 'lobby' ? LOBBY_DROP_MS : ROOM_DROP_MS));
    }
    if (!this.online().length) t.push(this.lastSeenAnyone() + ROOM_IDLE_MS);
    return t.length ? Math.max(now + 50, Math.min(...t)) : null;
  }

  private reschedule() {
    this.env.schedule(this.nextWake());
  }

  // ------------------------------------------------------------------ views

  /** Runs a change, bumps the version, persists and broadcasts personalised views. */
  mutate(fn: () => void) {
    fn();
    this.s.version += 1;
    this.env.persist(this.s);
    this.broadcastState();
    this.reschedule();
  }

  private broadcastRaw(msg: ServerMsg, except?: string) {
    const data = msg;
    for (const m of this.conns.values()) if (m.conn.uid !== except) m.conn.send(data);
  }

  broadcastState() {
    for (const m of this.conns.values()) m.conn.send({ t: 'state', v: this.s.version, room: this.view(m.conn.uid) });
  }

  view(uid: string): RoomView {
    const s = this.s;
    const now = this.env.now();
    const members: MemberView[] = s.order
      .map((id) => s.members[id])
      .filter(Boolean)
      .map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, level: m.level, title: m.title, guest: m.guest, connected: this.connected(m.id), ready: m.ready, host: m.id === s.hostId, voice: m.voice, joinedAt: m.joinedAt }));
    const g = s.game;
    let game: Record<string, unknown> | null = null;
    if (g && s.stage === 'playing') {
      game = MODES[g.gameId].view(g, uid, now);
      game.names = g.names;
    }
    const gid = s.gameId;
    return {
      code: s.code,
      me: uid,
      hostId: s.hostId,
      members,
      stage: s.stage,
      countdownEnd: s.countdownEnd,
      gameId: gid,
      settings: gid === 'party' ? { ...s.partyConfig } as unknown as GameSettings : (s.settings[gid] ?? sanitizeSettings(gid, {}, this.allCategorySlugs)),
      party: s.party ? { config: s.party.config, index: s.party.index, games: s.party.games, scores: s.party.scores, history: s.party.history, finale: s.party.index === s.party.games.length - 1, finished: s.party.finished, stats: s.party.stats } : null,
      game,
      results: s.results,
      categories: this.categories,
      serverNow: now,
      chatOn: s.chatOn,
      locked: s.locked,
      match: s.matchSeq,
    };
  }

  /** for tests / adapters */
  recentChat() {
    return this.s.chat;
  }
}

export class RoomError extends Error {
  constructor(
    public code: string,
    message = 'مش مسموح.',
  ) {
    super(message);
  }
}

export type { Mode };
