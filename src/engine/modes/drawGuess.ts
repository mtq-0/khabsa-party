/**
 * ارسم وخمّن — one player draws, the rest guess. Flow per turn: choose → draw → turnEnd.
 * Each round every player draws once. Strokes travel on the room's canvas channel; this engine
 * decides who draws and scores guesses. Scoring preserved from KHABSA 1.
 */
import { cleanText, matchGuess, maskProfanity } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, int, member, need, phase, pickN, shuffle, str, type Base, type Ctx, type Mode } from '../kit.ts';
import type { WordItem } from '../content.ts';

interface Feed { id: number; pid: string; kind: 'guess' | 'correct' | 'close' | 'sys'; text: string; only?: string }

export interface DGState extends Base {
  cfg: { draw: number };
  words: WordItem[];
  wi: number;
  order: string[];
  /** upcoming drawers, in order */
  queue: string[];
  ti: number;
  turnNo: number;
  turns: number;
  drawer: string | null;
  choices: WordItem[];
  word: WordItem | null;
  started: number;
  guessed: string[];
  hints: number[];
  hintAt: number[];
  feed: Feed[];
  fseq: number;
  tpts: Record<string, number>;
}

const CHOOSE = 15;
const TURN_END = 7;

export function guessPoints(elapsed: number, total: number, order: number): number {
  return 50 + Math.round(100 * Math.max(0, 1 - elapsed / total)) + (order === 0 ? 20 : 0);
}
export function hintMask(word: string, shown: number[]): string {
  return [...word].map((ch, i) => (!ch.trim() ? ' ' : shown.includes(i) ? ch : '_')).join('');
}

export function createDrawGuess(): Mode<DGState> {
  function take(s: DGState, n: number) {
    const out: WordItem[] = [];
    for (let i = 0; i < n; i++) {
      if (s.wi >= s.words.length) s.wi = 0;
      out.push(s.words[s.wi++]);
    }
    return out;
  }
  const push = (s: DGState, e: Omit<Feed, 'id'>) => {
    s.feed.push({ id: ++s.fseq, ...e });
    if (s.feed.length > 60) s.feed.shift();
  };
  function startTurn(s: DGState, ctx: Ctx) {
    s.turnNo += 1;
    s.round = Math.ceil(s.turnNo / Math.max(1, s.order.length));
    s.drawer = s.queue.shift() ?? s.order[0];
    s.ti += 1;
    s.choices = take(s, 3);
    s.word = null;
    s.guessed = [];
    s.feed = [];
    s.tpts = {};
    phase(s, 'choose', ctx, CHOOSE);
  }
  function begin(s: DGState, i: number, ctx: Ctx) {
    s.word = s.choices[i] ?? s.choices[0];
    s.started = ctx.now;
    const letters = [...s.word.w].map((ch, k) => (ch.trim() ? k : -1)).filter((k) => k >= 0);
    const n = letters.length >= 4 ? 2 : letters.length >= 3 ? 1 : 0;
    s.hints = pickN(letters, n, ctx.rng);
    const total = s.cfg.draw * 1000;
    s.hintAt = n === 2 ? [ctx.now + total * 0.5, ctx.now + total * 0.75] : n === 1 ? [ctx.now + total * 0.6] : [];
    push(s, { pid: s.drawer!, kind: 'sys', text: 'بلّش الرسم!' });
    phase(s, 'draw', ctx, s.cfg.draw);
  }
  const endTurn = (s: DGState, ctx: Ctx) => phase(s, 'turnEnd', ctx, TURN_END);
  const advance = (s: DGState, ctx: Ctx) => (s.turnNo >= s.turns || s.players.length < 2 ? finish(s, ctx) : startTurn(s, ctx));
  const shownHints = (s: DGState, now: number) => s.hints.filter((_, i) => s.hintAt[i] <= now);

  const mode: Mode<DGState> = {
    id: 'draw-guess',
    init(input, ctx) {
      const st = input.settings;
      const n = input.players.length;
      const words = input.content.take('draw', Math.min(300, Number(st.rounds) * n * 3 + 6), { category: String(st.category), difficulty: String(st.difficulty) });
      if (words.length < 3) throw new GameError('CONTENT', 'ما في كلمات كافية.');
      const order = shuffle(input.players.map((p) => p.id), ctx.rng);
      const s: DGState = {
        ...base('draw-guess', input, Number(st.rounds)),
        cfg: { draw: Number(st.drawSeconds) },
        words,
        wi: 0,
        order,
        queue: Array.from({ length: Number(st.rounds) }, () => order).flat(),
        ti: 0,
        turnNo: 0,
        turns: order.length * Number(st.rounds),
        drawer: null,
        choices: [],
        word: null,
        started: 0,
        guessed: [],
        hints: [],
        hintAt: [],
        feed: [],
        fseq: 0,
        tpts: {},
      };
      startTurn(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      switch (type) {
        case 'choose':
          need(s, 'choose');
          if (pid !== s.drawer) throw new GameError('FORBIDDEN', 'الرسّام بس بيختار.');
          return begin(s, int(p, 'index', 0, 2), ctx);
        case 'guess': {
          need(s, 'draw');
          if (pid === s.drawer) throw new GameError('INVALID', 'إنت الرسّام!');
          if (s.guessed.includes(pid)) throw new GameError('INVALID', 'خمّنتها خلص.');
          const text = maskProfanity(cleanText(str(p, 'text', 60), 40));
          if (!text) return;
          const m = matchGuess(text, [s.word!.w, ...(s.word!.alt ?? [])]);
          if (m === 'exact') {
            const pts = guessPoints(ctx.now - s.started, s.cfg.draw * 1000, s.guessed.length);
            s.guessed.push(pid);
            addScore(s, pid, pts, s.tpts);
            addScore(s, s.drawer!, 25, s.tpts);
            push(s, { pid, kind: 'correct', text: 'عرفها!' });
            if (s.players.filter((x) => x !== s.drawer).every((x) => s.guessed.includes(x))) endTurn(s, ctx);
          } else if (m === 'close') {
            push(s, { pid, kind: 'guess', text });
            push(s, { pid, kind: 'close', text: 'قرّبت كثير!', only: pid });
          } else push(s, { pid, kind: 'guess', text });
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'choose') begin(s, 0, ctx);
      else if (s.phase === 'draw') endTurn(s, ctx);
      else if (s.phase === 'turnEnd') advance(s, ctx);
    },
    wake(s, now) {
      if (s.phase !== 'draw') return null;
      const next = s.hintAt.filter((t) => t > now);
      return next.length ? Math.min(...next) : null;
    },
    canvas(s) {
      return s.phase === 'draw' && s.drawer ? { drawers: [s.drawer], key: s.key, persist: true } : null;
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      const wasDrawer = s.drawer === pid;
      // the turns this player still had are dropped from the schedule
      s.queue = s.queue.filter((x) => x !== pid);
      s.order = s.order.filter((x) => x !== pid);
      s.turns = s.turnNo + s.queue.length;
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (wasDrawer && (s.phase === 'choose' || s.phase === 'draw')) endTurn(s, ctx);
      else if (s.phase === 'draw' && s.players.filter((x) => x !== s.drawer).every((x) => s.guessed.includes(x))) endTurn(s, ctx);
    },
    secrets(s) {
      return s.word && s.phase === 'draw' ? [s.word.w, ...(s.word.alt ?? [])] : [];
    },
    view(s, viewer, now) {
      const isDrawer = viewer === s.drawer;
      const knows = isDrawer || s.guessed.includes(viewer) || s.phase === 'turnEnd' || s.done;
      return {
        ...baseView(s, now),
        drawer: s.drawer,
        turnNo: s.turnNo,
        turns: s.turns,
        choices: s.phase === 'choose' && isDrawer ? s.choices.map((c) => c.w) : null,
        word: s.word && knows ? s.word.w : null,
        mask: s.word && s.phase === 'draw' ? hintMask(s.word.w, shownHints(s, now)) : null,
        guessed: s.guessed,
        feed: s.feed.filter((f) => !f.only || f.only === viewer).map(({ only: _o, ...f }) => f),
        tpts: s.tpts,
        me: { isPlayer: s.players.includes(viewer), drawer: isDrawer, guessed: s.guessed.includes(viewer) },
      };
    },
  };
  return mode;
}
