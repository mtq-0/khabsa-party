/**
 * مين برا الرسمة؟ — everybody except one outsider knows the word. One shared canvas: in a fair random
 * order each player adds ONE line in their own colour per turn until everyone is ready to vote.
 * Round: reveal → turn* → discuss → vote → verdict → guess → roundEnd. Rules preserved from KHABSA 1.
 */
import type { Stroke } from '../../shared/protocol.ts';
import { GameError, accused, addScore, base, baseView, finish, member, need, nextTurnHolder, obj, phase, pickN, pickSpecial, shuffle, stat, str, tally, target, type Base, type Ctx, type Mode } from '../kit.ts';
import type { WordItem } from '../content.ts';
import { parseStroke } from '../strokes.ts';

export const PLAYER_COLORS = [2, 8, 5, 9, 3, 10, 6, 0, 11, 7, 4];
const MAX_LINE_POINTS = 300;

export interface ODrawState extends Base {
  cfg: { hint: boolean; laps: number; turn: number; discuss: number; vote: number };
  items: WordItem[];
  offset: number;
  decoys: Record<string, string[]>;
  catName: Record<string, string>;
  word: WordItem | null;
  options: string[];
  outsider: string | null;
  seen: string[];
  colors: Record<string, number>;
  drawer: string | null;
  turns: number;
  drawn: Record<string, number>;
  skipped: Record<string, number>;
  lines: { pid: string; s: Stroke }[];
  ready: string[];
  votes: Record<string, string>;
  caught: boolean;
  guess: string | null;
  pts: Record<string, number>;
}

const REVEAL = 12;
const VERDICT = 7;
const GUESS = 25;
const ROUND_END = 14;
const MAX_LINES_EACH = 8;

export function createOutsiderDraw(): Mode<ODrawState> {
  const canVote = (s: ODrawState) => s.players.every((p) => (s.drawn[p] ?? 0) >= s.cfg.laps || (s.skipped[p] ?? 0) >= 2);
  const maxTurns = (s: ODrawState) => s.players.length * Math.max(MAX_LINES_EACH, s.cfg.laps);

  function startRound(s: ODrawState, ctx: Ctx) {
    s.round += 1;
    const w = s.items[(s.round - 1 + s.offset) % s.items.length];
    s.word = w;
    const same = [...new Set(s.decoys[w.c] ?? [])].filter((x) => x !== w.w);
    const dec = pickN(same, 5, ctx.rng);
    if (dec.length < 5) dec.push(...pickN([...new Set(Object.values(s.decoys).flat())].filter((x) => x !== w.w && !dec.includes(x)), 5 - dec.length, ctx.rng));
    s.options = shuffle([w.w, ...dec], ctx.rng);
    s.outsider = pickSpecial(s, 1, ctx.rng)[0];
    s.colors = Object.fromEntries(shuffle(s.players, ctx.rng).map((p, i) => [p, PLAYER_COLORS[i % PLAYER_COLORS.length]]));
    s.drawer = null;
    s.turns = 0;
    s.drawn = {};
    s.skipped = {};
    s.lines = [];
    s.seen = [];
    s.ready = [];
    s.votes = {};
    s.caught = false;
    s.guess = null;
    s.pts = {};
    phase(s, 'reveal', ctx, REVEAL);
  }
  function beginTurn(s: ODrawState, ctx: Ctx) {
    const had = Object.fromEntries(s.players.map((p) => [p, (s.drawn[p] ?? 0) + (s.skipped[p] ?? 0)]));
    s.drawer = nextTurnHolder(s.players, had, s.drawer, ctx.rng);
    phase(s, 'turn', ctx, s.cfg.turn);
  }
  function nextTurn(s: ODrawState, ctx: Ctx, counted: boolean) {
    if (s.drawer) {
      const m = counted ? s.drawn : s.skipped;
      m[s.drawer] = (m[s.drawer] ?? 0) + 1;
    }
    s.turns += 1;
    if (s.turns >= maxTurns(s)) phase(s, 'discuss', ctx, s.cfg.discuss);
    else beginTurn(s, ctx);
  }
  function close(s: ODrawState, ctx: Ctx) {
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
  function closeGuess(s: ODrawState, ctx: Ctx) {
    if (s.outsider && s.guess === s.word!.w) addScore(s, s.outsider, 1, s.pts);
    phase(s, 'roundEnd', ctx, ROUND_END);
  }
  const advance = (s: ODrawState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : startRound(s, ctx));

  const mode: Mode<ODrawState> = {
    id: 'outsider-draw',
    init(input, ctx) {
      const st = input.settings;
      const items = input.content.take('draw', Number(st.rounds) + 2, { category: String(st.category), difficulty: String(st.difficulty) });
      if (!items.length) throw new GameError('CONTENT', 'ما في كلمات كافية.');
      const decoys: Record<string, string[]> = {};
      const cats = new Set(items.map((i) => i.c));
      for (const w of input.content.all('draw')) if (cats.has(w.c)) (decoys[w.c] ??= []).push(w.w);
      decoys._ = pickN(input.content.all('draw').map((w) => w.w), 30, ctx.rng);
      const s: ODrawState = {
        ...base('outsider-draw', input, Math.min(Number(st.rounds), items.length)),
        cfg: { hint: st.categoryHint !== false, laps: Number(st.laps), turn: Number(st.turnSeconds), discuss: Number(st.discussSeconds), vote: Number(st.voteSeconds) },
        items,
        offset: 0,
        decoys,
        catName: Object.fromEntries(items.map((i) => [i.c, input.content.categoryName(i.c)])),
        word: null,
        options: [],
        outsider: null,
        seen: [],
        colors: {},
        drawer: null,
        turns: 0,
        drawn: {},
        skipped: {},
        lines: [],
        ready: [],
        votes: {},
        caught: false,
        guess: null,
        pts: {},
      };
      startRound(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') {
        if (s.phase === 'turn' && canVote(s)) return phase(s, 'discuss', ctx, s.cfg.discuss);
        return mode.tick(s, ctx);
      }
      if (type === 'host:next') {
        need(s, 'roundEnd');
        return advance(s, ctx);
      }
      member(s, pid);
      switch (type) {
        case 'seen':
          need(s, 'reveal');
          if (!s.seen.includes(pid)) s.seen.push(pid);
          if (s.players.every((x) => s.seen.includes(x))) beginTurn(s, ctx);
          return;
        case 'line': {
          need(s, 'turn');
          if (s.drawer !== pid) throw new GameError('INVALID', 'مش دورك.');
          const st = parseStroke(obj(p).stroke, MAX_LINE_POINTS);
          // the server decides the colour: your colour, no eraser
          s.lines.push({ pid, s: { ...st, c: s.colors[pid] ?? 0 } });
          return nextTurn(s, ctx, true);
        }
        case 'ready':
          need(s, 'turn', 'discuss');
          if (s.phase === 'turn' && !canVote(s)) throw new GameError('INVALID', 'لسا بدري! خلّي كل واحد يرسم كم خط.');
          if (!s.ready.includes(pid)) s.ready.push(pid);
          if (s.players.every((x) => s.ready.includes(x))) phase(s, 'vote', ctx, s.cfg.vote);
          return;
        case 'vote':
          need(s, 'vote');
          s.votes[pid] = target(s, p, pid);
          if (s.players.every((x) => s.votes[x])) close(s, ctx);
          return;
        case 'guess': {
          need(s, 'guess');
          if (pid !== s.outsider) throw new GameError('FORBIDDEN', 'التخمين للي برا بس.');
          if (s.guess) throw new GameError('INVALID', 'خمّنت قبل.');
          const c = str(p, 'choice', 80);
          if (!s.options.includes(c)) throw new GameError('VALIDATION');
          s.guess = c;
          return closeGuess(s, ctx);
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'reveal':
          return beginTurn(s, ctx);
        case 'turn':
          return nextTurn(s, ctx, false);
        case 'discuss':
          return phase(s, 'vote', ctx, s.cfg.vote);
        case 'vote':
          return close(s, ctx);
        case 'verdict':
          if (!s.outsider || !s.players.includes(s.outsider)) return closeGuess(s, ctx);
          return phase(s, 'guess', ctx, GUESS);
        case 'guess':
          return closeGuess(s, ctx);
        case 'roundEnd':
          return advance(s, ctx);
      }
    },
    canvas(s) {
      return s.phase === 'turn' && s.drawer ? { drawers: [s.drawer], key: s.key, persist: false } : null;
    },
    leave(s, pid, ctx) {
      const wasDrawer = s.phase === 'turn' && s.drawer === pid;
      s.players = s.players.filter((x) => x !== pid);
      delete s.votes[pid];
      s.ready = s.ready.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 3) return finish(s, ctx);
      if (s.outsider === pid && ['reveal', 'turn', 'discuss', 'vote'].includes(s.phase)) {
        s.offset += 1;
        s.round -= 1;
        return startRound(s, ctx);
      }
      for (const [v, t] of Object.entries(s.votes)) if (t === pid) delete s.votes[v];
      if (wasDrawer) {
        s.drawer = null;
        beginTurn(s, ctx);
      } else if (s.phase === 'reveal' && s.players.every((x) => s.seen.includes(x))) beginTurn(s, ctx);
      else if ((s.phase === 'discuss' || (s.phase === 'turn' && canVote(s))) && s.players.every((x) => s.ready.includes(x))) phase(s, 'vote', ctx, s.cfg.vote);
      else if (s.phase === 'vote' && s.players.every((x) => s.votes[x])) close(s, ctx);
    },
    secrets(s) {
      return s.word && s.phase !== 'roundEnd' && !s.done ? [s.word.w, ...(s.word.alt ?? [])] : [];
    },
    view(s, viewer, now) {
      const isPlayer = s.players.includes(viewer);
      const isOut = viewer === s.outsider;
      const revealed = ['verdict', 'guess', 'roundEnd', 'finished'].includes(s.phase);
      const hide = s.phase === 'verdict' || s.phase === 'guess';
      const w = s.word!;
      return {
        ...baseView(s, now),
        colors: s.colors,
        drawer: s.phase === 'turn' ? s.drawer : null,
        turns: s.turns,
        drawn: s.drawn,
        laps: s.cfg.laps,
        canVote: canVote(s),
        maxPoints: MAX_LINE_POINTS,
        lines: s.phase === 'reveal' ? [] : s.lines,
        seen: s.seen.length,
        ready: s.ready,
        voted: Object.keys(s.votes),
        me: {
          isPlayer,
          role: isPlayer && !s.done ? (isOut ? 'outsider' : 'insider') : null,
          word: isPlayer && !isOut && !s.done ? w.w : null,
          category: isPlayer && (!isOut || s.cfg.hint) ? (s.catName[w.c] ?? w.c) : null,
          options: s.phase === 'guess' && isOut ? s.options : null,
          voted: s.votes[viewer] ?? null,
          color: s.colors[viewer] ?? null,
        },
        reveal: revealed ? { outsider: s.outsider, caught: s.caught, votes: s.votes, counts: tally(s.votes, s.players), answer: hide ? null : w.w, guess: hide ? null : s.guess, pts: s.pts } : null,
      };
    },
  };
  return mode;
}
