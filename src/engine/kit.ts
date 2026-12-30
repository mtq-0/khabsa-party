/**
 * Game engine kit: the contract every game mode implements, plus shared helpers.
 * Engines are pure: state in, state out (mutating a cloned draft), JSON-serialisable,
 * no I/O, deterministic given ctx.rng/ctx.now. The room runs them server-side only.
 */
import type { FinalResults } from '../shared/protocol.ts';
import type { GameId, GameSettings } from '../shared/games.ts';
import type { ContentSource } from './content.ts';

export class GameError extends Error {
  constructor(
    public code: 'INVALID' | 'FORBIDDEN' | 'STALE' | 'VALIDATION' | 'CONTENT',
    message = 'هالحركة مش مسموحة هلأ.',
  ) {
    super(message);
  }
}

export interface Ctx {
  now: number;
  rng: () => number;
}

export interface PlayerInfo {
  id: string;
  name: string;
}

/** Fairness memory carried from game to game inside a room. */
export interface Carry {
  /** how often each player had the "special" role (outsider, suspect, ...) */
  roleCounts: Record<string, number>;
  lastRole: string[];
}

export interface InitInput {
  players: PlayerInfo[];
  settings: GameSettings;
  content: ContentSource;
  carry: Carry;
}

export interface Base {
  gameId: GameId;
  phase: string;
  /** unique per phase instance; clients echo it so late actions are rejected */
  key: string;
  seq: number;
  deadline: number | null;
  /** length of the timed phase in seconds (for timer rings) */
  secs: number | null;
  /** phase timer paused (e.g. cursed word confirmation) */
  paused?: { left: number } | null;
  round: number;
  total: number;
  players: string[];
  names: Record<string, string>;
  scores: Record<string, number>;
  done: boolean;
  results: FinalResults | null;
  carry: Carry;
  /** per-player counters for progression */
  stats: Record<string, Record<string, number>>;
}

export interface Mode<S extends Base = Base> {
  id: GameId;
  init(input: InitInput, ctx: Ctx): S;
  /** Mutates the cloned draft. Throws GameError on invalid input. Host checks for `host:*` happen in the room. */
  act(s: S, pid: string, type: string, payload: unknown, ctx: Ctx): void;
  /** Called when ctx.now >= s.deadline. */
  tick(s: S, ctx: Ctx): void;
  /** Personalised projection. Must never contain another player's secrets. */
  view(s: S, viewer: string, now: number): Record<string, unknown>;
  /** A player left for good mid-game. */
  leave(s: S, pid: string, ctx: Ctx): void;
  /**
   * Who may stream live strokes right now and the key they must carry. `persist` = the room keeps the
   * strokes for this key (late joiners get them); otherwise they are a live preview only.
   */
  canvas?(s: S): { drawers: string[]; key: string; persist: boolean } | null;
  /** Earliest time (ms) the room must re-broadcast without a phase change (e.g. hint reveals). */
  wake?(s: S, now: number): number | null;
  /** Large immutable payloads (drawings) fetched on demand by id; null when the viewer may not see it. */
  blob?(s: S, viewer: string, id: string): unknown | null;
  /** words masked in the text chat while secret */
  secrets?(s: S): string[];
}

// ---------------------------------------------------------------- helpers

export function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pickN = <T>(arr: readonly T[], n: number, rng: () => number): T[] => shuffle(arr, rng).slice(0, n);
export const pick = <T>(arr: readonly T[], rng: () => number): T => arr[Math.floor(rng() * arr.length)];

export function base(gameId: GameId, input: InitInput, total: number): Base {
  const players = input.players.map((p) => p.id);
  return {
    gameId,
    phase: 'init',
    key: 'init',
    seq: 0,
    deadline: null,
    secs: null,
    paused: null,
    round: 0,
    total,
    players,
    names: Object.fromEntries(input.players.map((p) => [p.id, p.name])),
    scores: Object.fromEntries(players.map((p) => [p, 0])),
    done: false,
    results: null,
    carry: structuredClone(input.carry ?? { roleCounts: {}, lastRole: [] }),
    stats: {},
  };
}

export function phase(s: Base, name: string, ctx: Ctx, seconds: number | null) {
  s.seq += 1;
  s.phase = name;
  s.key = `${s.round}.${name}.${s.seq}`;
  s.deadline = seconds == null ? null : ctx.now + seconds * 1000;
  s.secs = seconds;
  s.paused = null;
}

export function pauseTimer(s: Base, ctx: Ctx) {
  if (s.deadline == null || s.paused) return;
  s.paused = { left: Math.max(0, s.deadline - ctx.now) };
  s.deadline = null;
}
export function resumeTimer(s: Base, ctx: Ctx) {
  if (!s.paused) return;
  s.deadline = ctx.now + s.paused.left;
  s.paused = null;
}

export function need(s: Base, ...phases: string[]) {
  if (!phases.includes(s.phase)) throw new GameError('INVALID', 'هالحركة مش بوقتها.');
}
export function member(s: Base, pid: string) {
  if (!s.players.includes(pid)) throw new GameError('FORBIDDEN', 'إنت بتتفرج هالجولة.');
}

export function addScore(s: Base, pid: string, pts: number, bucket?: Record<string, number>) {
  if (!(pid in s.scores)) return;
  s.scores[pid] = (s.scores[pid] ?? 0) + pts;
  if (bucket) bucket[pid] = (bucket[pid] ?? 0) + pts;
}

export function stat(s: Base, pid: string, key: string, n = 1, mode: 'sum' | 'max' = 'sum') {
  const m = (s.stats[pid] ??= {});
  m[key] = mode === 'max' ? Math.max(m[key] ?? 0, n) : (m[key] ?? 0) + n;
}

export function ranking(s: Base): FinalResults {
  const everyone = Object.keys(s.scores);
  const sorted = everyone.map((p) => ({ playerId: p, score: s.scores[p] ?? 0 })).sort((a, b) => b.score - a.score);
  let place = 0;
  let last = Number.NaN;
  const rank = sorted.map((r, i) => {
    if (r.score !== last) {
      place = i + 1;
      last = r.score;
    }
    return { ...r, place };
  });
  const top = rank[0]?.score ?? 0;
  return { ranking: rank, winners: top > 0 ? rank.filter((r) => r.score === top).map((r) => r.playerId) : [] };
}

export function finish(s: Base, ctx: Ctx, extra?: Partial<FinalResults>) {
  const r = ranking(s);
  s.results = { ...r, ...extra, stats: s.stats };
  s.done = true;
  phase(s, 'finished', ctx, null);
}

export function baseView(s: Base, now: number) {
  return {
    gameId: s.gameId,
    phase: s.phase,
    key: s.key,
    deadline: s.deadline,
    secs: s.secs,
    paused: s.paused ? s.paused.left : null,
    now,
    round: s.round,
    total: s.total,
    players: s.players,
    scores: s.scores,
    done: s.done,
  };
}

export function obj(p: unknown): Record<string, unknown> {
  return p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : {};
}
export function str(p: unknown, key: string, max = 200): string {
  const v = obj(p)[key];
  if (typeof v !== 'string') throw new GameError('VALIDATION', 'قيمة غير صالحة.');
  return v.slice(0, max * 2);
}
export function int(p: unknown, key: string, min: number, max: number): number {
  const v = obj(p)[key];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new GameError('VALIDATION', 'قيمة غير صالحة.');
  return v;
}
export function target(s: Base, p: unknown, voter: string, allowSelf = false, among = s.players): string {
  const t = str(p, 'target', 64);
  if (!among.includes(t)) throw new GameError('VALIDATION', 'اختيار غير صالح.');
  if (!allowSelf && t === voter) throw new GameError('INVALID', 'ما بتقدر تختار حالك.');
  return t;
}

// ---------------------------------------------------------------- voting

export function tally(votes: Record<string, string>, candidates: readonly string[]): Record<string, number> {
  const c: Record<string, number> = Object.fromEntries(candidates.map((x) => [x, 0]));
  for (const t of Object.values(votes)) if (t in c) c[t] += 1;
  return c;
}

/**
 * The top `slots` vote-getters with at least one vote. When a tie straddles the
 * cut-off, all tied players are left out ("ties favour the outsider").
 */
export function accused(counts: Record<string, number>, slots: number): string[] {
  const entries = Object.entries(counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const out: string[] = [];
  let i = 0;
  while (i < entries.length && out.length < slots) {
    const n = entries[i][1];
    const group = entries.filter(([, c]) => c === n).map(([p]) => p);
    if (out.length + group.length > slots) break;
    out.push(...group);
    i += group.length;
  }
  return out;
}

const REPEAT_FACTOR = 0.5;
const LAST_FACTOR = 0.35;
/**
 * Picks special-role players: random but balanced. Fewer past turns → much likelier;
 * last round's holder less likely; never impossible (so nobody can deduce it by counting).
 */
export function pickSpecial(s: Base, n: number, rng: () => number, pool = s.players): string[] {
  const h = s.carry;
  const known = pool.filter((p) => h.roleCounts[p] != null).map((p) => h.roleCounts[p]);
  const floor = known.length ? Math.min(...known) : 0;
  for (const p of pool) h.roleCounts[p] ??= floor;
  const min = Math.min(...pool.map((p) => h.roleCounts[p]));
  const cands = pool.map((p) => ({ p, w: REPEAT_FACTOR ** (h.roleCounts[p] - min) * (h.lastRole.includes(p) ? LAST_FACTOR : 1) }));
  const out: string[] = [];
  while (out.length < Math.min(n, pool.length)) {
    const total = cands.reduce((t, e) => t + e.w, 0);
    let r = rng() * total;
    let i = 0;
    while (i < cands.length - 1 && r >= cands[i].w) r -= cands[i++].w;
    out.push(cands.splice(i, 1)[0].p);
  }
  for (const p of out) h.roleCounts[p] += 1;
  h.lastRole = out;
  return out;
}

/** Next turn holder: among those with the fewest turns, never the same player twice in a row. */
export function nextTurnHolder(players: readonly string[], counts: Readonly<Record<string, number>>, last: string | null, rng: () => number): string {
  const c = last && players.length > 1 ? players.filter((p) => p !== last) : [...players];
  const min = Math.min(...c.map((p) => counts[p] ?? 0));
  return pick(c.filter((p) => (counts[p] ?? 0) === min), rng);
}

export function other(players: readonly string[], not: string, avoid: string | null, rng: () => number): string {
  let pool = players.filter((p) => p !== not);
  const fresh = pool.filter((p) => p !== avoid);
  if (fresh.length) pool = fresh;
  return pool.length ? pick(pool, rng) : not;
}

/** Removes a leaving player from the common per-player maps. */
export function dropPlayer(s: Base, pid: string) {
  s.players = s.players.filter((p) => p !== pid);
}

export const everyone = (s: Base, set: readonly string[] | Record<string, unknown>) =>
  s.players.every((p) => (Array.isArray(set) ? set.includes(p) : p in (set as Record<string, unknown>)));
