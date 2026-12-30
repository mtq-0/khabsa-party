import { beforeEach, describe, expect, it } from 'vitest';
import { BANKS } from '../src/engine/banks.ts';
import { RoomCore, HOST_GRACE_MS, type Conn, type MatchRecord, type Profile, type RoomEnv, type RoomState } from '../src/room/core.ts';
import { DEFAULT_AVATAR } from '../src/shared/characters.ts';
import type { RoomView, ServerMsg } from '../src/shared/protocol.ts';
import { rng } from './helpers.ts';

class FakeConn implements Conn {
  msgs: ServerMsg[] = [];
  closed = false;
  constructor(
    public id: string,
    public uid: string,
  ) {}
  send(m: ServerMsg) {
    this.msgs.push(JSON.parse(JSON.stringify(m)));
  }
  close() {
    this.closed = true;
  }
  get state(): RoomView {
    const s = [...this.msgs].reverse().find((m) => m.t === 'state') as Extract<ServerMsg, { t: 'state' }>;
    return s.room;
  }
  acks(id: string) {
    return this.msgs.filter((m) => m.t === 'ack' && m.id === id);
  }
}

function setup() {
  let now = 5_000_000;
  const r = rng(42);
  const matches: MatchRecord[] = [];
  let persisted: RoomState | null = null;
  let destroyed = false;
  const env: RoomEnv = {
    now: () => now,
    rng: r,
    banks: BANKS,
    persist: (s) => (persisted = JSON.parse(JSON.stringify(s))),
    schedule: () => {},
    matchEnded: (m) => matches.push(m),
    destroy: () => (destroyed = true),
  };
  const room = new RoomCore(env, RoomCore.fresh('ABCDE', now));
  let cid = 0;
  const profile = (id: string): Profile => ({ id, name: `لاعب${id}`, avatar: DEFAULT_AVATAR, level: 1, title: null, guest: true, achievements: [] });
  const join = (id: string) => {
    const c = new FakeConn(`c${++cid}`, id);
    const err = room.connect(c, profile(id));
    return { c, err };
  };
  let aid = 0;
  const act = (c: FakeConn, a: string, p?: unknown, k?: string) => {
    const id = `a${++aid}`;
    room.message(c.id, JSON.stringify({ t: 'act', id, a, p, k }));
    const ack = c.acks(id)[0] as { ok: boolean; code?: string; msg?: string };
    return ack;
  };
  return {
    room,
    env,
    join,
    act,
    matches,
    advance: (ms: number) => {
      now += ms;
      room.wake();
    },
    get now() {
      return now;
    },
    get persisted() {
      return persisted;
    },
    get destroyed() {
      return destroyed;
    },
  };
}

describe('room lifecycle', () => {
  let t: ReturnType<typeof setup>;
  let a: FakeConn, b: FakeConn, c: FakeConn, d: FakeConn;
  beforeEach(() => {
    t = setup();
    a = t.join('u1').c;
    b = t.join('u2').c;
    c = t.join('u3').c;
    d = t.join('u4').c;
  });

  it('first member is host; everyone sees the same members', () => {
    expect(a.state.hostId).toBe('u1');
    expect(d.state.members.map((m) => m.id)).toEqual(['u1', 'u2', 'u3', 'u4']);
  });

  it('only the host can start, settings are clamped server-side', () => {
    expect(t.act(b, 'start').ok).toBe(false);
    expect(t.act(a, 'settings', { game: 'outsider', settings: { rounds: 999, turnSeconds: -5 } }).ok).toBe(true);
    expect(a.state.settings.rounds).toBe(10);
    expect(a.state.settings.turnSeconds).toBe(10);
  });

  it('plays a full secret-word game with private roles and records the match once', () => {
    t.act(a, 'settings', { game: 'outsider', settings: { rounds: 1 } });
    expect(t.act(a, 'start').ok).toBe(true);
    expect(a.state.stage).toBe('countdown');
    t.advance(4000);
    expect(a.state.stage).toBe('playing');
    const views = [a, b, c, d].map((x) => x.state.game as any);
    const outsiders = views.filter((v) => v.me.role === 'outsider');
    const insiders = views.filter((v) => v.me.role === 'insider');
    expect(outsiders.length).toBe(1);
    const word = insiders[0].me.word as string;
    expect(insiders.every((v) => v.me.word === word)).toBe(true);
    // the outsider's whole payload never contains the word
    const outConn = [a, b, c, d].find((x) => (x.state.game as any).me.role === 'outsider')!;
    expect(JSON.stringify(outConn.state)).not.toContain(`"${word}"`);
    // everybody saw their card → turns start
    for (const x of [a, b, c, d]) t.act(x, 'g:seen', {}, (x.state.game as any).key);
    expect((a.state.game as any).phase).toBe('turns');
    // a stale phase key is rejected
    expect(t.act(a, 'g:ready', {}, 'old.key').code).toBe('STALE');
    // run the clock out
    for (let i = 0; i < 200 && a.state.stage === 'playing'; i++) t.advance(130_000);
    expect(a.state.stage).toBe('results');
    expect(t.matches.length).toBe(1);
    expect(t.matches[0].players.length).toBe(4);
    expect(a.state.results!.xp!.u1).toBeGreaterThan(0);
  });

  it('duplicate action ids are applied once', () => {
    const msg = JSON.stringify({ t: 'act', id: 'same-id', a: 'ready', p: { on: true } });
    t.room.message(b.id, msg);
    t.room.message(b.id, JSON.stringify({ t: 'act', id: 'x2', a: 'ready', p: { on: false } }));
    t.room.message(b.id, msg);
    expect(b.state.members.find((m) => m.id === 'u2')!.ready).toBe(false);
  });

  it('refresh keeps the member, restores private state and replaces the old socket', () => {
    t.act(a, 'start');
    t.advance(4000);
    const before = (b.state.game as any).me;
    t.room.disconnect(b.id);
    expect(a.state.members.find((m) => m.id === 'u2')!.connected).toBe(false);
    const b2 = t.join('u2').c;
    expect(b2.state.members.length).toBe(4);
    expect((b2.state.game as any).me).toEqual(before);
    // a second tab replaces the first
    const b3 = t.join('u2').c;
    expect(b2.closed).toBe(true);
    expect(b3.state.members.filter((m) => m.id === 'u2').length).toBe(1);
  });

  it('migrates the host after the grace period, not before', () => {
    t.room.disconnect(a.id);
    t.advance(HOST_GRACE_MS - 1000);
    expect(b.state.hostId).toBe('u1');
    t.advance(2000);
    expect(b.state.hostId).toBe('u2');
  });

  it('kicked players are banned from the room', () => {
    expect(t.act(a, 'kick', { target: 'u3' }).ok).toBe(true);
    expect(c.closed).toBe(true);
    expect(a.state.members.map((m) => m.id)).not.toContain('u3');
    expect(t.join('u3').err).toBe('BANNED');
  });

  it('locked rooms refuse new members but let existing ones back in', () => {
    t.act(a, 'lock', { on: true });
    expect(t.join('u9').err).toBe('LOCKED');
    t.room.disconnect(c.id);
    expect(t.join('u3').err).toBeNull();
  });

  it('chat masks profanity and secret words', () => {
    t.act(a, 'start');
    t.advance(4000);
    const insider = [a, b, c, d].find((x) => (x.state.game as any).me.role === 'insider')!;
    const word = (insider.state.game as any).me.word;
    t.room.message(insider.id, JSON.stringify({ t: 'chat', text: `الكلمة هي ${word}` }));
    const line = (a.msgs.filter((m) => m.t === 'chat').pop() as any).m;
    expect(line.text).not.toContain(word);
  });

  it('a player who stays offline is removed from the running game and the game goes on', () => {
    t.act(a, 'set-game', { game: 'most-likely' });
    t.act(a, 'settings', { game: 'most-likely', settings: { rounds: 3 } });
    t.act(a, 'start');
    expect((a.state.game as any)?.gameId ?? 'most-likely').toBe('most-likely');
    t.advance(4000);
    t.room.disconnect(d.id);
    t.advance(2 * 60_000 + 1000);
    expect((a.state.game as any).players).not.toContain('u4');
    for (let i = 0; i < 50 && a.state.stage === 'playing'; i++) t.advance(30_000);
    expect(a.state.stage).toBe('results');
  });

  it('game switching happens inside the same room', () => {
    t.act(a, 'set-game', { game: 'speed-quiz' });
    t.act(a, 'start');
    t.advance(4000);
    expect((a.state.game as any).gameId).toBe('speed-quiz');
    t.act(a, 'to-lobby');
    t.act(a, 'set-game', { game: 'taboo' });
    t.act(a, 'start');
    t.advance(4000);
    expect((a.state.game as any).gameId).toBe('taboo');
    expect(a.state.code).toBe('ABCDE');
  });

  it('KHABSA PARTY rotates games, scores the party and ends with stats', () => {
    t.act(a, 'set-game', { game: 'party' });
    t.act(a, 'settings', { game: 'party', playlist: ['most-likely', 'speed-quiz', 'same-brain'], length: 'short' });
    expect(t.act(a, 'start').ok).toBe(true);
    const played: string[] = [];
    for (let i = 0; i < 2000 && !(a.state.party?.finished && a.state.stage === 'results'); i++) {
      if (a.state.stage === 'playing') {
        const gid = (a.state.game as any).gameId;
        if (played[played.length - 1] !== gid) played.push(gid);
      }
      t.advance(25_000);
    }
    expect(played).toEqual(['most-likely', 'speed-quiz', 'same-brain']);
    expect(a.state.party!.finished).toBe(true);
    expect(a.state.party!.history.length).toBe(3);
    expect(a.state.party!.stats!.length).toBeGreaterThan(0);
    expect(t.matches.length).toBe(3);
  });

  it('persists a JSON snapshot that a new core can resume from', () => {
    t.act(a, 'start');
    t.advance(4000);
    const snap = t.persisted!;
    const env2 = { ...t.env };
    const room2 = new RoomCore(env2, snap);
    const a2 = new FakeConn('z1', 'u1');
    room2.connect(a2, { id: 'u1', name: 'x', avatar: DEFAULT_AVATAR, level: 1, title: null, guest: true, achievements: [] });
    expect((a2.state.game as any).gameId).toBe('outsider');
  });

  it('rejects malformed and oversized messages without crashing', () => {
    t.room.message(a.id, '{not json');
    t.room.message(a.id, JSON.stringify({ t: 'nope' }));
    t.room.message(a.id, 'x'.repeat(200_000));
    t.room.message(a.id, JSON.stringify({ t: 'act', id: 'q', a: 'g:vote', p: { target: { $ne: 1 } } }));
    expect(a.state.code).toBe('ABCDE');
  });

  it('closes after everyone has been gone for a long time', () => {
    for (const x of [a, b, c, d]) t.room.disconnect(x.id);
    t.advance(16 * 60_000);
    expect(t.destroyed).toBe(true);
  });
});
