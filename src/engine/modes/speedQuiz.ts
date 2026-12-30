/**
 * تحدي السرعة — simultaneous multiple choice. Timing and scoring on the server; the answer is never
 * sent before reveal. Flow: countdown → (question → reveal) × N. Scoring preserved from KHABSA 1.
 */
import { GameError, addScore, base, baseView, finish, int, member, need, phase, shuffle, stat, type Base, type Ctx, type Mode } from '../kit.ts';

interface Q { q: string; o: string[]; a: number; c: string }

export interface QuizState extends Base {
  cfg: { secs: number };
  qs: Q[];
  started: number;
  answers: Record<string, { choice: number; ms: number }>;
  first: string | null;
  streak: Record<string, number>;
  best: Record<string, number>;
  right: Record<string, number>;
  pts: Record<string, number>;
}

const COUNTDOWN = 4;
const REVEAL = 5;

export function scoreAnswer(ms: number, totalMs: number, first: boolean, streak: number): number {
  const left = Math.max(0, Math.min(1, 1 - ms / totalMs));
  return 100 + Math.round(50 * left) + (first ? 25 : 0) + Math.min(50, 10 * Math.max(0, streak - 1));
}

export function createSpeedQuiz(): Mode<QuizState> {
  function ask(s: QuizState, ctx: Ctx) {
    s.round += 1;
    s.answers = {};
    s.first = null;
    s.pts = {};
    s.started = ctx.now;
    phase(s, 'question', ctx, s.cfg.secs);
  }
  function reveal(s: QuizState, ctx: Ctx) {
    const q = s.qs[s.round - 1];
    const total = s.cfg.secs * 1000;
    for (const p of s.players) if (!s.answers[p]) s.streak[p] = 0;
    for (const [pid, a] of Object.entries(s.answers).sort((x, y) => x[1].ms - y[1].ms)) {
      if (a.choice === q.a) {
        const first = !s.first;
        if (first) s.first = pid;
        s.streak[pid] = (s.streak[pid] ?? 0) + 1;
        s.best[pid] = Math.max(s.best[pid] ?? 0, s.streak[pid]);
        s.right[pid] = (s.right[pid] ?? 0) + 1;
        addScore(s, pid, scoreAnswer(a.ms, total, first, s.streak[pid]), s.pts);
      } else {
        s.streak[pid] = 0;
        s.pts[pid] = 0;
      }
    }
    phase(s, 'reveal', ctx, REVEAL);
  }
  function advance(s: QuizState, ctx: Ctx) {
    if (s.round < s.total) return ask(s, ctx);
    for (const [p, n] of Object.entries(s.best)) stat(s, p, 'bestStreak', n, 'max');
    const king = Object.entries(s.best).sort((a, b) => b[1] - a[1])[0];
    finish(s, ctx, { awards: king && king[1] >= 3 ? [{ playerId: king[0], title: `أطول سلسلة: ${king[1]}` }] : [] });
  }
  const mode: Mode<QuizState> = {
    id: 'speed-quiz',
    init(input, ctx) {
      const st = input.settings;
      const items = input.content.take('trivia', Number(st.rounds), { category: String(st.category), difficulty: String(st.difficulty) });
      if (!items.length) throw new GameError('CONTENT', 'ما في أسئلة.');
      const qs = items.map((it) => {
        const idx = shuffle(it.o.map((_, i) => i), ctx.rng);
        return { q: it.q, o: idx.map((i) => it.o[i]), a: idx.indexOf(0), c: input.content.categoryName(it.c) };
      });
      const s: QuizState = { ...base('speed-quiz', input, qs.length), cfg: { secs: Number(st.questionSeconds) }, qs, started: 0, answers: {}, first: null, streak: {}, best: {}, right: {}, pts: {} };
      phase(s, 'countdown', ctx, COUNTDOWN);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      if (type !== 'answer') throw new GameError('INVALID');
      need(s, 'question');
      if (s.answers[pid]) throw new GameError('INVALID', 'جاوبت قبل.');
      s.answers[pid] = { choice: int(p, 'choice', 0, 3), ms: ctx.now - s.started };
      if (s.players.every((x) => s.answers[x])) reveal(s, ctx);
    },
    tick(s, ctx) {
      if (s.phase === 'countdown') ask(s, ctx);
      else if (s.phase === 'question') reveal(s, ctx);
      else if (s.phase === 'reveal') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (!s.players.length) return finish(s, ctx);
      if (s.phase === 'question' && s.players.every((x) => s.answers[x])) reveal(s, ctx);
    },
    view(s, viewer, now) {
      const q = s.round > 0 ? s.qs[s.round - 1] : null;
      const shown = s.phase === 'question' || s.phase === 'reveal';
      const rev = s.phase === 'reveal';
      return {
        ...baseView(s, now),
        question: shown && q ? { q: q.q, o: q.o, c: q.c } : null,
        answered: Object.keys(s.answers),
        streak: s.streak,
        me: { isPlayer: s.players.includes(viewer), choice: s.answers[viewer]?.choice ?? null },
        reveal: rev && q ? { correct: q.a, choices: Object.fromEntries(Object.entries(s.answers).map(([k, v]) => [k, v.choice])), first: s.first, pts: s.pts } : null,
      };
    },
  };
  return mode;
}
