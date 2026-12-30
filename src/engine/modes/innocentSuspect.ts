/**
 * المتهم البريء — a fictional case file is known to the detective and the witnesses; the innocent suspect
 * only knows its headline and must blend in. The detective interrogates players one by one, then accuses.
 * Round: brief → (pick → question)×N → accuse → verdict → guess → roundEnd
 */
import { GameError, addScore, base, baseView, finish, member, need, phase, pick, pickN, pickSpecial, shuffle, stat, str, target, type Base, type Ctx, type Mode } from '../kit.ts';
import type { CaseItem } from '../content.ts';

type Detail = 'where' | 'what' | 'when';
const DETAIL_NAMES: Record<Detail, string> = { where: 'وين صارت', what: 'بشو صارت', when: 'إمتى صارت' };

export interface SuspectState extends Base {
  cfg: { questions: number; secs: number };
  cases: CaseItem[];
  order: string[];
  title: string;
  facts: Record<Detail, string>;
  guessDetail: Detail;
  guessOptions: string[];
  detective: string;
  suspect: string;
  seen: string[];
  asked: number;
  questioned: Record<string, number>;
  current: string | null;
  accused: string | null;
  guess: string | null;
  pts: Record<string, number>;
}

const BRIEF = 15;
const PICK = 20;
const ACCUSE = 40;
const VERDICT = 8;
const GUESS = 20;
const END = 12;

export function createInnocentSuspect(): Mode<SuspectState> {
  function start(s: SuspectState, ctx: Ctx) {
    s.round += 1;
    const c = s.cases[(s.round - 1) % s.cases.length];
    s.title = c.title;
    s.facts = { where: pick(c.detail.where, ctx.rng), what: pick(c.detail.what, ctx.rng), when: pick(c.detail.when, ctx.rng) };
    s.guessDetail = pick(['where', 'what', 'when'] as Detail[], ctx.rng);
    const all = c.detail[s.guessDetail];
    s.guessOptions = shuffle([s.facts[s.guessDetail], ...pickN(all.filter((x) => x !== s.facts[s.guessDetail]), 3, ctx.rng)], ctx.rng);
    // detective rotates through a shuffled order; the suspect is a fair random pick among the rest
    s.detective = s.order[(s.round - 1) % s.order.length];
    if (!s.players.includes(s.detective)) s.detective = pick(s.players, ctx.rng);
    s.suspect = pickSpecial(s, 1, ctx.rng, s.players.filter((p) => p !== s.detective))[0];
    s.seen = [];
    s.asked = 0;
    s.questioned = {};
    s.current = null;
    s.accused = null;
    s.guess = null;
    s.pts = {};
    phase(s, 'brief', ctx, BRIEF);
  }
  const toPick = (s: SuspectState, ctx: Ctx) => (s.asked >= s.cfg.questions ? phase(s, 'accuse', ctx, ACCUSE) : phase(s, 'pick', ctx, PICK));
  function question(s: SuspectState, who: string, ctx: Ctx) {
    s.current = who;
    s.questioned[who] = (s.questioned[who] ?? 0) + 1;
    s.asked += 1;
    phase(s, 'question', ctx, s.cfg.secs);
  }
  function verdict(s: SuspectState, ctx: Ctx) {
    const caught = s.accused === s.suspect;
    if (caught) {
      addScore(s, s.detective, 3, s.pts);
      stat(s, s.detective, 'caughtOutsider');
      for (const p of s.players) if (p !== s.detective && p !== s.suspect) addScore(s, p, 1, s.pts);
    } else {
      addScore(s, s.suspect, 3, s.pts);
      stat(s, s.suspect, 'suspectEscaped');
    }
    phase(s, 'verdict', ctx, VERDICT);
  }
  function endGuess(s: SuspectState, ctx: Ctx) {
    if (s.guess && s.guess === s.facts[s.guessDetail]) addScore(s, s.suspect, 1, s.pts);
    phase(s, 'roundEnd', ctx, END);
  }
  const advance = (s: SuspectState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : start(s, ctx));
  const leastAsked = (s: SuspectState, ctx: Ctx) => {
    const c = s.players.filter((p) => p !== s.detective);
    const min = Math.min(...c.map((p) => s.questioned[p] ?? 0));
    return pick(c.filter((p) => (s.questioned[p] ?? 0) === min), ctx.rng);
  };

  const mode: Mode<SuspectState> = {
    id: 'innocent-suspect',
    init(input, ctx) {
      const st = input.settings;
      const cases = input.content.take('cases', Number(st.rounds));
      if (!cases.length) throw new GameError('CONTENT', 'ما في قضايا.');
      const s: SuspectState = {
        ...base('innocent-suspect', input, cases.length),
        cfg: { questions: Number(st.questions), secs: Number(st.questionSeconds) },
        cases,
        order: shuffle(input.players.map((p) => p.id), ctx.rng),
        title: '',
        facts: { where: '', what: '', when: '' },
        guessDetail: 'where',
        guessOptions: [],
        detective: '',
        suspect: '',
        seen: [],
        asked: 0,
        questioned: {},
        current: null,
        accused: null,
        guess: null,
        pts: {},
      };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      if (type === 'host:next') {
        need(s, 'roundEnd');
        return advance(s, ctx);
      }
      member(s, pid);
      switch (type) {
        case 'seen':
          need(s, 'brief');
          if (!s.seen.includes(pid)) s.seen.push(pid);
          if (s.players.every((x) => s.seen.includes(x))) toPick(s, ctx);
          return;
        case 'question': {
          need(s, 'pick');
          if (pid !== s.detective) throw new GameError('FORBIDDEN', 'المحقق بس.');
          return question(s, target(s, p, pid), ctx);
        }
        case 'next':
          need(s, 'question');
          if (pid !== s.detective && pid !== s.current) throw new GameError('FORBIDDEN');
          return toPick(s, ctx);
        case 'to-accuse':
          need(s, 'pick', 'question');
          if (pid !== s.detective) throw new GameError('FORBIDDEN', 'المحقق بس.');
          if (s.asked < Math.min(3, s.cfg.questions)) throw new GameError('INVALID', 'استجوب 3 على الأقل قبل.');
          return phase(s, 'accuse', ctx, ACCUSE);
        case 'accuse':
          need(s, 'accuse');
          if (pid !== s.detective) throw new GameError('FORBIDDEN', 'المحقق بس.');
          s.accused = target(s, p, pid);
          return verdict(s, ctx);
        case 'guess': {
          need(s, 'guess');
          if (pid !== s.suspect) throw new GameError('FORBIDDEN');
          const c = str(p, 'choice', 100);
          if (!s.guessOptions.includes(c)) throw new GameError('VALIDATION');
          s.guess = c;
          return endGuess(s, ctx);
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'brief':
          return toPick(s, ctx);
        case 'pick':
          return question(s, leastAsked(s, ctx), ctx);
        case 'question':
          return toPick(s, ctx);
        case 'accuse':
          // the detective ran out of time: no accusation, the suspect walks free
          return verdict(s, ctx);
        case 'verdict':
          return s.players.includes(s.suspect) ? phase(s, 'guess', ctx, GUESS) : endGuess(s, ctx);
        case 'guess':
          return endGuess(s, ctx);
        case 'roundEnd':
          return advance(s, ctx);
      }
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      s.order = s.order.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 3) return finish(s, ctx);
      if ((pid === s.detective || pid === s.suspect) && !['verdict', 'guess', 'roundEnd'].includes(s.phase)) {
        // the round makes no sense without them: replay with new roles
        s.round -= 1;
        return start(s, ctx);
      }
      if (s.phase === 'question' && s.current === pid) toPick(s, ctx);
      else if (s.phase === 'brief' && s.players.every((x) => s.seen.includes(x))) toPick(s, ctx);
    },
    view(s, viewer, now) {
      const role = viewer === s.detective ? 'detective' : viewer === s.suspect ? 'suspect' : s.players.includes(viewer) ? 'witness' : 'spectator';
      const open = ['verdict', 'guess', 'roundEnd', 'finished'].includes(s.phase);
      const knows = role === 'detective' || role === 'witness' || open;
      return {
        ...baseView(s, now),
        title: s.title,
        details: (['where', 'what', 'when'] as Detail[]).map((d) => ({ key: d, label: DETAIL_NAMES[d], value: knows && !(s.phase === 'guess' && d === s.guessDetail) ? s.facts[d] : null })),
        detective: s.detective,
        current: s.phase === 'question' ? s.current : null,
        asked: s.asked,
        maxQuestions: s.cfg.questions,
        questioned: s.questioned,
        seen: s.seen.length,
        me: { role, options: s.phase === 'guess' && role === 'suspect' ? s.guessOptions : null, guessLabel: DETAIL_NAMES[s.guessDetail] },
        reveal: open ? { suspect: s.suspect, accused: s.accused, caught: s.accused === s.suspect, guess: s.phase === 'guess' ? null : s.guess, guessDetail: s.guessDetail, pts: s.pts } : null,
      };
    },
  };
  return mode;
}
