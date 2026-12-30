/** Regression tests for bugs found in the independent review (Dec 2026). */
import { describe, expect, it } from 'vitest';
import { BANKS } from '../src/engine/banks.ts';
import { RoomCore, type Conn, type MatchRecord, type RoomEnv } from '../src/room/core.ts';
import { DEFAULT_AVATAR } from '../src/shared/characters.ts';
import { Sim, rng } from './helpers.ts';

function room() {
  let now = 9_000_000;
  const wakes: (number | null)[] = [];
  const matches: MatchRecord[] = [];
  let destroyed = false;
  const env: RoomEnv = { now: () => now, rng: rng(3), banks: BANKS, persist: () => {}, schedule: (t) => wakes.push(t), matchEnded: (m) => matches.push(m), destroy: () => (destroyed = true) };
  const core = new RoomCore(env, RoomCore.fresh('QWERT', now));
  let n = 0;
  const msgs: Record<string, unknown[]> = {};
  const join = (id: string) => {
    const c: Conn = { id: `c${++n}`, uid: id, send: (m) => (msgs[id] ??= []).push(JSON.parse(JSON.stringify(m))), close: () => {} };
    core.connect(c, { id, name: `n${id}`, avatar: DEFAULT_AVATAR, level: 1, title: null, guest: true, achievements: [] });
    return c;
  };
  let a = 0;
  const act = (c: Conn, type: string, p?: unknown) => core.message(c.id, JSON.stringify({ t: 'act', id: `a${++a}`, a: type, p }));
  const state = (id: string) => (msgs[id].filter((m: any) => m.t === 'state').pop() as any).room;
  return { core, env, join, act, state, wakes, matches, msgs, tick: (ms: number) => ((now += ms), core.wake()), get now() { return now; }, get destroyed() { return destroyed; } };
}

describe('room timers and lifecycle', () => {
  it('no 50 ms alarm loop when the host is gone and nobody is online', () => {
    const t = room();
    const a = t.join('a');
    const b = t.join('b');
    t.core.disconnect(a.id);
    t.core.disconnect(b.id);
    t.tick(25_000);
    const next = t.core.nextWake()!;
    expect(next - t.now).toBeGreaterThan(1000);
  });
  it('after a restart, members without sockets become offline so the room can expire', () => {
    const t = room();
    t.join('a');
    t.join('b');
    const env2 = { ...t.env };
    const revived = new RoomCore(env2, JSON.parse(JSON.stringify(t.core.s)));
    revived.markOrphans();
    expect(Object.values(revived.s.members).every((m) => m.offlineSince != null)).toBe(true);
    expect(revived.s.hostOfflineSince).not.toBeNull();
  });
  it('a game does not start with fewer players than it needs (someone left in the countdown)', () => {
    const t = room();
    const a = t.join('a');
    const b = t.join('b');
    const c = t.join('c');
    t.act(a, 'start');
    t.core.disconnect(b.id);
    t.core.disconnect(c.id);
    t.tick(4000);
    expect(t.state('a').stage).toBe('lobby');
    expect(t.matches.length).toBe(0);
  });
  it('solo / skipped-through games give no XP and are not recorded', () => {
    const t = room();
    const a = t.join('a');
    t.act(a, 'set-game', { game: 'speed-quiz' });
    t.act(a, 'settings', { game: 'speed-quiz', settings: { rounds: 5 } });
    t.act(a, 'start');
    t.tick(4000);
    for (let i = 0; i < 40 && t.state('a').stage === 'playing'; i++) t.act(a, 'g:host:skip', {});
    expect(t.state('a').stage).toBe('results');
    expect(Object.values(t.state('a').results.xp as Record<string, number>).every((x) => x === 0)).toBe(true);
    expect(t.matches.length).toBe(0);
  });
  it('draw & guess hints are broadcast even when the alarm fires late', () => {
    const t = room();
    const a = t.join('a');
    t.join('b');
    t.act(a, 'set-game', { game: 'draw-guess' });
    t.act(a, 'start');
    t.tick(4000);
    t.act(a, 'g:host:skip', {}); // choose → draw
    const g = t.core.s.game as any;
    const first = g.hintAt[0];
    const before = t.msgs.b.length;
    t.tick(first - t.now + 7); // 7 ms late
    expect(t.msgs.b.length).toBeGreaterThan(before);
    expect(t.state('b').game.mask).not.toMatch(/^_+$/);
  });
  it('chat history is sent to a reconnecting player', () => {
    const t = room();
    const a = t.join('a');
    t.core.message(a.id, JSON.stringify({ t: 'chat', text: 'مرحبا' }));
    t.join('b');
    expect(t.msgs.b.some((m: any) => m.t === 'history' && m.lines.some((l: any) => l.text === 'مرحبا'))).toBe(true);
  });
  it('a host action with an old phase key is ignored (double-tapped skip)', () => {
    const t = room();
    const a = t.join('a');
    t.join('b');
    t.join('c');
    t.act(a, 'set-game', { game: 'most-likely' });
    t.act(a, 'start');
    t.tick(4000);
    const key = t.state('a').game.key;
    t.core.message(a.id, JSON.stringify({ t: 'act', id: 'x1', a: 'g:host:skip', p: {}, k: key }));
    const after = t.state('a').game.key;
    t.core.message(a.id, JSON.stringify({ t: 'act', id: 'x2', a: 'g:host:skip', p: {}, k: key }));
    expect(t.state('a').game.key).toBe(after);
  });
});

describe('engine edge cases', () => {
  it('make me laugh: bonus when every other voter chose you', () => {
    const sim = new Sim('make-laugh', 4);
    for (const p of sim.players) sim.act(p, 'caption', { text: `نكتة ${p}` });
    const s = sim.s as any;
    const id = (pid: string) => s.order.find((o: any) => o.pid === pid).id;
    sim.act('p2', 'vote', { caption: id('p1') });
    sim.act('p3', 'vote', { caption: id('p1') });
    sim.timeout(); // p4 never votes
    expect(sim.s.scores.p1).toBe(2 + 3);
  });
  it('who is with me: clues continue for players who still owe one after someone leaves', () => {
    const sim = new Sim('my-people', 5, { clueLaps: 2 });
    for (const p of sim.players) sim.act(p, 'seen');
    for (let i = 0; i < 3; i++) sim.act((sim.s as any).turn, 'clue', { text: `كلمة${i}` });
    sim.mode.leave(sim.s, (sim.s as any).turn === 'p1' ? 'p2' : 'p1', sim.ctx());
    expect(sim.s.phase).toBe('clue');
  });
  it('draw & guess: nobody draws twice in a round when a player leaves', () => {
    const sim = new Sim('draw-guess', 4, { rounds: 1 });
    const drawers = [(sim.s as any).drawer];
    const leaver = (sim.s as any).queue[0];
    sim.mode.leave(sim.s, leaver, sim.ctx());
    while (!sim.s.done) {
      sim.timeout();
      const d = (sim.s as any).drawer;
      if (sim.s.phase === 'choose' && d !== drawers[drawers.length - 1]) drawers.push(d);
    }
    expect(new Set(drawers).size).toBe(drawers.length);
    expect(drawers).not.toContain(leaver);
  });
  it('court ends instead of running a jury-less trial', () => {
    const sim = new Sim('court', 4);
    const s = sim.s as any;
    const juror = sim.players.find((p) => ![s.defendant, s.prosecutor, s.lawyer].includes(p))!;
    sim.mode.leave(sim.s, juror, sim.ctx());
    expect(sim.s.done).toBe(true);
  });
  it('five seconds: early judges + "done" closes the turn immediately', () => {
    const sim = new Sim('five-seconds', 3);
    sim.timeout();
    const hot = (sim.s as any).hot;
    for (const p of sim.players) if (p !== hot) sim.act(p, 'judge', { ok: true });
    sim.act(hot, 'done');
    expect(sim.s.phase).toBe('result');
  });
  it('same brain: chained merges both apply', () => {
    const sim = new Sim('same-brain', 4);
    sim.act('p1', 'answer', { text: 'قطة' });
    sim.act('p2', 'answer', { text: 'بسة' });
    sim.act('p3', 'answer', { text: 'هرة' });
    sim.act('p4', 'answer', { text: 'سنور' });
    const gs = (sim.s as any).groups.map((g: any) => g.id);
    sim.act('p1', 'merge', { a: gs[0], b: gs[1] });
    sim.act('p1', 'merge', { a: gs[1], b: gs[2] });
    for (const p of ['p2', 'p3', 'p4']) for (const id of [1, 2]) sim.act(p, 'merge-vote', { id, yes: true });
    for (const p of sim.players) sim.act(p, 'done-review');
    expect(Math.max(...(sim.s as any).groups.map((g: any) => g.members.length))).toBe(3);
  });
  it('cursed word: secret words are masked in chat; a void report costs nobody', () => {
    const sim = new Sim('cursed-word', 4);
    expect(sim.mode.secrets!(sim.s).length).toBe(4);
    sim.timeout();
    sim.act('p1', 'report', { target: 'p2' });
    sim.mode.leave(sim.s, 'p2', sim.ctx());
    expect(sim.s.scores.p1).toBe(0);
    expect(sim.s.phase).toBe('talk');
  });
});
