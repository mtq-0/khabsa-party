import { BANKS } from '../src/engine/banks.ts';
import { createSource } from '../src/engine/content.ts';
import type { Base, Ctx, Mode } from '../src/engine/kit.ts';
import { GAMES, sanitizeSettings, type GameId } from '../src/shared/games.ts';
import { MODES } from '../src/engine/registry.ts';

/** deterministic rng */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Sim<S extends Base = Base> {
  now = 1_000_000;
  r: () => number;
  mode: Mode<S>;
  s: S;
  players: string[];
  constructor(public id: GameId, n: number, settings: Record<string, unknown> = {}, seed = 7) {
    this.r = rng(seed);
    this.mode = MODES[id] as Mode<S>;
    this.players = Array.from({ length: n }, (_, i) => `p${i + 1}`);
    const recent: string[] = [];
    this.s = this.mode.init(
      { players: this.players.map((id) => ({ id, name: id.toUpperCase() })), settings: sanitizeSettings(id, settings, BANKS.categories.map((c) => c.slug)), content: createSource(BANKS, this.r, recent), carry: { roleCounts: {}, lastRole: [] } },
      this.ctx(),
    );
  }
  ctx(): Ctx {
    return { now: this.now, rng: this.r };
  }
  /** apply like the room does: clone, mutate, commit */
  act(pid: string, type: string, payload?: unknown) {
    const draft = structuredClone(this.s);
    this.mode.act(draft, pid, type, payload, this.ctx());
    this.s = draft;
  }
  tryAct(pid: string, type: string, payload?: unknown): boolean {
    try {
      this.act(pid, type, payload);
      return true;
    } catch {
      return false;
    }
  }
  /** jump to the deadline and tick */
  timeout() {
    if (this.s.deadline == null) return false;
    this.now = Math.max(this.now, this.s.deadline);
    const draft = structuredClone(this.s);
    this.mode.tick(draft, this.ctx());
    this.s = draft;
    return true;
  }
  advance(ms: number) {
    this.now += ms;
  }
  view(pid: string) {
    return this.mode.view(this.s, pid, this.now) as Record<string, any>;
  }
  runOut(max = 5000) {
    let i = 0;
    while (!this.s.done && i++ < max) if (!this.timeout()) break;
    return this.s.done;
  }
}

export const ALL = Object.keys(GAMES) as GameId[];
