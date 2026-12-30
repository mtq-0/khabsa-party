/**
 * خمس ثواني — the player in the hot seat must say three valid answers in a few seconds (voice); the
 * others judge. Round r is worth r points and draws harder challenges (easy → medium → hard).
 * Turn: ready → answer → judge → result
 */
import { GameError, addScore, base, baseView, finish, member, need, obj, phase, shuffle, type Base, type Ctx, type Mode } from '../kit.ts';
import type { FiveItem } from '../content.ts';

export interface FiveState extends Base {
  cfg: { secs: number };
  pools: Record<string, FiveItem[]>;
  order: string[];
  ti: number;
  turnNo: number;
  turns: number;
  hot: string | null;
  prompt: string;
  judges: Record<string, boolean>;
  passed: boolean | null;
  history: { pid: string; prompt: string; passed: boolean }[];
}

const READY = 4;
const JUDGE = 12;
const RESULT = 4;

export function createFiveSeconds(): Mode<FiveState> {
  const diffFor = (round: number) => (round <= 1 ? 'easy' : round === 2 ? 'medium' : 'hard');
  const judgesOf = (s: FiveState) => s.players.filter((p) => p !== s.hot);
  function startTurn(s: FiveState, ctx: Ctx) {
    s.turnNo += 1;
    s.round = Math.ceil(s.turnNo / s.order.length);
    s.hot = s.order[(s.turnNo - 1) % s.order.length];
    const pool = s.pools[diffFor(s.round)];
    const item = pool.shift() ?? s.pools.easy.shift() ?? { t: 'اذكر 3 أكلات أردنية', d: 'easy' };
    s.prompt = item.t;
    s.judges = {};
    s.passed = null;
    phase(s, 'ready', ctx, READY);
  }
  function close(s: FiveState, ctx: Ctx) {
    const v = Object.values(s.judges);
    const yes = v.filter(Boolean).length;
    // a tie goes to the player (benefit of the doubt); nobody judging = pass
    s.passed = yes >= v.length - yes;
    if (s.passed && s.hot) addScore(s, s.hot, s.round);
    s.history.push({ pid: s.hot!, prompt: s.prompt, passed: s.passed });
    phase(s, 'result', ctx, RESULT);
  }
  function advance(s: FiveState, ctx: Ctx) {
    // skip players who left
    while (s.turnNo < s.turns && !s.players.includes(s.order[s.turnNo % s.order.length])) s.turnNo += 1;
    if (s.turnNo >= s.turns) return finish(s, ctx);
    startTurn(s, ctx);
  }
  const mode: Mode<FiveState> = {
    id: 'five-seconds',
    init(input, ctx) {
      const n = input.players.length;
      const rounds = Number(input.settings.rounds);
      const pools: Record<string, FiveItem[]> = {
        easy: input.content.take('five', n + 2, { difficulty: 'easy' }),
        medium: input.content.take('five', n + 2, { difficulty: 'medium' }),
        hard: input.content.take('five', n * Math.max(1, rounds - 2) + 2, { difficulty: 'hard' }),
      };
      const s: FiveState = { ...base('five-seconds', input, rounds), cfg: { secs: Number(input.settings.answerSeconds) }, pools, order: shuffle(input.players.map((p) => p.id), ctx.rng), ti: 0, turnNo: 0, turns: n * rounds, hot: null, prompt: '', judges: {}, passed: null, history: [] };
      startTurn(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      if (type === 'done') {
        need(s, 'answer');
        if (pid !== s.hot) throw new GameError('FORBIDDEN');
        if (judgesOf(s).length && judgesOf(s).every((x) => x in s.judges)) return close(s, ctx);
        return phase(s, 'judge', ctx, JUDGE);
      }
      if (type === 'judge') {
        need(s, 'judge', 'answer');
        if (pid === s.hot) throw new GameError('INVALID', 'ما بتحكم على حالك!');
        const ok = obj(p).ok;
        if (typeof ok !== 'boolean') throw new GameError('VALIDATION');
        s.judges[pid] = ok;
        if (s.phase === 'judge' && judgesOf(s).every((x) => x in s.judges)) close(s, ctx);
        return;
      }
      throw new GameError('INVALID');
    },
    tick(s, ctx) {
      if (s.phase === 'ready') phase(s, 'answer', ctx, s.cfg.secs);
      else if (s.phase === 'answer') {
        if (judgesOf(s).length && judgesOf(s).every((x) => x in s.judges)) close(s, ctx);
        else phase(s, 'judge', ctx, JUDGE);
      } else if (s.phase === 'judge') close(s, ctx);
      else if (s.phase === 'result') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (pid === s.hot && s.phase !== 'result') {
        s.passed = false;
        return phase(s, 'result', ctx, RESULT);
      }
      if (s.phase === 'judge' && judgesOf(s).every((x) => x in s.judges)) close(s, ctx);
    },
    view(s, viewer, now) {
      return {
        ...baseView(s, now),
        hot: s.hot,
        prompt: s.phase === 'ready' ? null : s.prompt,
        worth: s.round,
        difficulty: diffFor(s.round),
        judged: Object.keys(s.judges),
        passed: s.phase === 'result' ? s.passed : null,
        verdicts: s.phase === 'result' ? s.judges : null,
        history: s.history.slice(-6),
        me: { isPlayer: s.players.includes(viewer), hot: viewer === s.hot, judge: s.judges[viewer] ?? null },
      };
    },
  };
  return mode;
}
