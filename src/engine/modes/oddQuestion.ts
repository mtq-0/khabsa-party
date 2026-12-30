/**
 * مين الأطرش بالزفة؟ — everyone answers a private question; one player got a related, different one.
 * Round: answer → discuss → vote → verdict(roundEnd). Rules preserved from KHABSA 1.
 */
import { cleanText, maskProfanity } from '../../shared/text.ts';
import { GameError, accused, addScore, base, baseView, finish, member, need, phase, pickSpecial, shuffle, stat, str, tally, target, type Base, type Ctx, type Mode } from '../kit.ts';
import type { QPairItem } from '../content.ts';

export interface OddState extends Base {
  cfg: { answer: number; discuss: number; vote: number };
  items: QPairItem[];
  offset: number;
  pair: QPairItem | null;
  catName: Record<string, string>;
  outsider: string | null;
  answers: Record<string, string>;
  order: string[];
  ready: string[];
  votes: Record<string, string>;
  caught: boolean;
  pts: Record<string, number>;
}

const VERDICT = 12;

export function createOddQuestion(): Mode<OddState> {
  function startRound(s: OddState, ctx: Ctx) {
    s.round += 1;
    s.pair = s.items[(s.round - 1 + s.offset) % s.items.length];
    s.outsider = pickSpecial(s, 1, ctx.rng)[0];
    s.answers = {};
    s.order = shuffle(s.players, ctx.rng);
    s.ready = [];
    s.votes = {};
    s.caught = false;
    s.pts = {};
    phase(s, 'answer', ctx, s.cfg.answer);
  }
  function close(s: OddState, ctx: Ctx) {
    const counts = tally(s.votes, s.players);
    s.caught = !!s.outsider && accused(counts, 1).includes(s.outsider);
    for (const [v, t] of Object.entries(s.votes)) {
      if (v !== s.outsider && t === s.outsider) {
        addScore(s, v, 1, s.pts);
        stat(s, v, 'caughtOutsider');
      }
    }
    if (s.outsider && !s.caught) {
      addScore(s, s.outsider, 2, s.pts);
      stat(s, s.outsider, 'outsiderEscaped');
    }
    phase(s, 'verdict', ctx, VERDICT);
  }
  const advance = (s: OddState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : startRound(s, ctx));

  const mode: Mode<OddState> = {
    id: 'odd-question',
    init(input, ctx) {
      const st = input.settings;
      const items = input.content.take('qpair', Number(st.rounds) + 2, { category: String(st.category), difficulty: String(st.difficulty) });
      if (!items.length) throw new GameError('CONTENT', 'ما في أسئلة كافية.');
      const s: OddState = {
        ...base('odd-question', input, Math.min(Number(st.rounds), items.length)),
        cfg: { answer: Number(st.answerSeconds), discuss: Number(st.discussSeconds), vote: Number(st.voteSeconds) },
        items,
        offset: 0,
        pair: null,
        catName: Object.fromEntries(items.map((i) => [i.c, input.content.categoryName(i.c)])),
        outsider: null,
        answers: {},
        order: [],
        ready: [],
        votes: {},
        caught: false,
        pts: {},
      };
      startRound(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      if (type === 'host:next') {
        need(s, 'verdict');
        return advance(s, ctx);
      }
      member(s, pid);
      switch (type) {
        case 'answer': {
          need(s, 'answer');
          const text = maskProfanity(cleanText(str(p, 'text', 80), 60));
          if (!text) throw new GameError('VALIDATION', 'اكتب جواب.');
          s.answers[pid] = text;
          if (s.players.every((x) => s.answers[x])) phase(s, 'discuss', ctx, s.cfg.discuss);
          return;
        }
        case 'ready':
          need(s, 'discuss');
          if (!s.ready.includes(pid)) s.ready.push(pid);
          if (s.players.every((x) => s.ready.includes(x))) phase(s, 'vote', ctx, s.cfg.vote);
          return;
        case 'vote':
          need(s, 'vote');
          s.votes[pid] = target(s, p, pid);
          if (s.players.every((x) => s.votes[x])) close(s, ctx);
          return;
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'answer') phase(s, 'discuss', ctx, s.cfg.discuss);
      else if (s.phase === 'discuss') phase(s, 'vote', ctx, s.cfg.vote);
      else if (s.phase === 'vote') close(s, ctx);
      else if (s.phase === 'verdict') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      delete s.votes[pid];
      s.ready = s.ready.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 3) return finish(s, ctx);
      if (s.outsider === pid && s.phase !== 'verdict') {
        s.offset += 1;
        s.round -= 1;
        return startRound(s, ctx);
      }
      for (const [v, t] of Object.entries(s.votes)) if (t === pid) delete s.votes[v];
      if (s.phase === 'answer' && s.players.every((x) => s.answers[x])) phase(s, 'discuss', ctx, s.cfg.discuss);
      else if (s.phase === 'discuss' && s.players.every((x) => s.ready.includes(x))) phase(s, 'vote', ctx, s.cfg.vote);
      else if (s.phase === 'vote' && s.players.every((x) => s.votes[x])) close(s, ctx);
    },
    view(s, viewer, now) {
      const isPlayer = s.players.includes(viewer);
      const pair = s.pair!;
      const after = s.phase !== 'answer';
      const verdict = s.phase === 'verdict' || s.done;
      return {
        ...baseView(s, now),
        category: s.catName[pair.c] ?? pair.c,
        me: {
          isPlayer,
          // the outsider gets their own question and is not told it differs
          question: isPlayer && !s.done ? (viewer === s.outsider ? pair.b : pair.a) : null,
          answer: s.answers[viewer] ?? null,
          voted: s.votes[viewer] ?? null,
        },
        answered: Object.keys(s.answers),
        majority: after ? pair.a : null,
        answers: after ? s.order.filter((p) => s.answers[p] != null).map((p) => ({ player: p, text: s.answers[p] })) : null,
        ready: s.ready,
        voted: Object.keys(s.votes),
        reveal: verdict ? { outsider: s.outsider, question: pair.b, caught: s.caught, votes: s.votes, counts: tally(s.votes, s.players), pts: s.pts } : null,
      };
    },
  };
  return mode;
}
