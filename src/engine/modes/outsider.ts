/**
 * مين برا السالفة؟ (word) and مين برا الصورة؟ (picture) — rules preserved from KHABSA 1.
 * Round: reveal → turns (random asker → random target, until everybody is ready) → discuss → vote → verdict → guess → roundEnd
 */
import { GameError, accused, addScore, base, baseView, finish, need, member, nextTurnHolder, other, phase, pickN, pickSpecial, shuffle, stat, str, tally, target, type Base, type Ctx, type Mode } from '../kit.ts';
import type { Credit, PictureItem, WordItem } from '../content.ts';

interface Secret {
  category: string;
  word?: string;
  /** TMDB poster path, shown only to players who know the word */
  poster?: string | null;
  alt?: string[];
  imgA?: string;
  imgB?: string;
  labelA?: string;
  labelB?: string;
  credits?: { a: Credit; b: Credit };
  options: string[];
  answer: string;
}

export interface OutsiderState extends Base {
  variant: 'word' | 'picture';
  mode: 'easy' | 'normal' | 'hard';
  cfg: { outsiders: number; hint: boolean; turn: number; discuss: number; vote: number };
  items: (WordItem | PictureItem)[];
  offset: number;
  decoys: Record<string, string[]>;
  catNames: Record<string, string>;
  posters: Record<string, string>;
  secret: Secret | null;
  outsiders: string[];
  asker: string | null;
  asked_: string | null;
  turns: number;
  asked: Record<string, number>;
  skipped: Record<string, number>;
  seen: string[];
  ready: string[];
  votes: Record<string, string>;
  caught: string[];
  guesses: Record<string, string>;
  pts: Record<string, number>;
  history: { round: number; outsiders: string[]; caught: string[]; answer: string }[];
}

const REVEAL = 12;
const VERDICT = 7;
const GUESS = 30;
const ROUND_END = 12;
const MAX_TURNS_EACH = 6;
const TIMEOUTS_AS_DONE = 2;
const SPARE = 2;

export const outsiderCount = (requested: number, players: number) => Math.max(1, Math.min(requested, Math.floor((players - 1) / 2)));

export function createOutsider(variant: 'word' | 'picture'): Mode<OutsiderState> {
  const id = variant === 'word' ? 'outsider' : 'outsider-picture';
  const canVote = (s: OutsiderState) => s.players.every((p) => (s.asked[p] ?? 0) >= 1 || (s.skipped[p] ?? 0) >= TIMEOUTS_AS_DONE);
  const maxTurns = (s: OutsiderState) => s.players.length * MAX_TURNS_EACH;

  function startRound(s: OutsiderState, ctx: Ctx) {
    s.round += 1;
    const item = s.items[(s.round - 1 + s.offset) % s.items.length];
    if (variant === 'word') {
      const w = item as WordItem;
      const same = [...new Set(s.decoys[w.c] ?? [])].filter((x) => x !== w.w);
      const dec = pickN(same, 11, ctx.rng);
      if (dec.length < 11) dec.push(...pickN([...new Set(Object.values(s.decoys).flat())].filter((x) => x !== w.w && !dec.includes(x)), 11 - dec.length, ctx.rng));
      s.secret = { category: s.catNames[w.c] ?? w.c, word: w.w, alt: w.alt, poster: s.posters[w.w] ?? null, answer: w.w, options: shuffle([w.w, ...dec], ctx.rng) };
    } else {
      const p = item as PictureItem;
      const taken = new Set([p.a, p.b]);
      const want = s.mode === 'easy' ? 5 : 4;
      const same = [...new Set(s.decoys[p.c] ?? [])].filter((x) => !taken.has(x));
      const dec = pickN(same, want, ctx.rng);
      if (dec.length < want) dec.push(...pickN([...new Set(Object.values(s.decoys).flat())].filter((x) => !taken.has(x) && !dec.includes(x)), want - dec.length, ctx.rng));
      s.secret = { category: s.catNames[p.c] ?? p.c, imgA: p.ka, imgB: p.kb, labelA: p.a, labelB: p.b, credits: { a: p.ca, b: p.cb }, answer: p.a, options: shuffle([p.a, ...(s.mode === 'easy' ? [] : [p.b]), ...dec], ctx.rng) };
    }
    const n = variant === 'word' ? outsiderCount(s.cfg.outsiders, s.players.length) : 1;
    s.outsiders = pickSpecial(s, n, ctx.rng);
    s.asker = s.asked_ = null;
    s.turns = 0;
    s.asked = {};
    s.skipped = {};
    s.seen = [];
    s.ready = [];
    s.votes = {};
    s.caught = [];
    s.guesses = {};
    s.pts = {};
    phase(s, 'reveal', ctx, REVEAL);
  }

  function beginTurn(s: OutsiderState, ctx: Ctx) {
    const had = Object.fromEntries(s.players.map((p) => [p, (s.asked[p] ?? 0) + (s.skipped[p] ?? 0)]));
    const asker = nextTurnHolder(s.players, had, s.asker, ctx.rng);
    s.asked_ = other(s.players, asker, s.asked_, ctx.rng);
    s.asker = asker;
    phase(s, 'turns', ctx, s.cfg.turn);
  }
  function startTurns(s: OutsiderState, ctx: Ctx) {
    s.turns = 0;
    s.asker = s.asked_ = null;
    s.asked = {};
    s.skipped = {};
    beginTurn(s, ctx);
  }
  function nextTurn(s: OutsiderState, ctx: Ctx, done: boolean) {
    if (s.asker) {
      const m = done ? s.asked : s.skipped;
      m[s.asker] = (m[s.asker] ?? 0) + 1;
    }
    s.turns += 1;
    if (s.turns >= maxTurns(s)) phase(s, 'discuss', ctx, s.cfg.discuss);
    else beginTurn(s, ctx);
  }
  function closeVote(s: OutsiderState, ctx: Ctx) {
    const counts = tally(s.votes, s.players);
    s.caught = accused(counts, s.outsiders.length).filter((p) => s.outsiders.includes(p));
    for (const [v, t] of Object.entries(s.votes)) {
      if (!s.outsiders.includes(v) && s.outsiders.includes(t)) {
        addScore(s, v, 1, s.pts);
        stat(s, v, 'caughtOutsider');
      }
    }
    for (const o of s.outsiders) {
      if (!s.caught.includes(o)) {
        addScore(s, o, 2, s.pts);
        stat(s, o, 'outsiderEscaped');
      }
    }
    phase(s, 'verdict', ctx, VERDICT);
  }
  function closeGuess(s: OutsiderState, ctx: Ctx) {
    for (const o of s.outsiders) if (s.guesses[o] === s.secret!.answer) addScore(s, o, 1, s.pts);
    s.history.push({ round: s.round, outsiders: s.outsiders, caught: s.caught, answer: s.secret!.answer });
    phase(s, 'roundEnd', ctx, ROUND_END);
  }
  const advance = (s: OutsiderState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : startRound(s, ctx));
  const replay = (s: OutsiderState, ctx: Ctx) => {
    s.offset += 1;
    s.round -= 1;
    startRound(s, ctx);
  };

  const mode: Mode<OutsiderState> = {
    id,
    init(input, ctx) {
      const st = input.settings;
      const want = Number(st.rounds) + SPARE;
      let items: (WordItem | PictureItem)[];
      const decoys: Record<string, string[]> = {};
      if (variant === 'word') {
        items = input.content.take('word', want, { category: String(st.category), difficulty: String(st.difficulty) });
        const cats = new Set(items.map((i) => i.c));
        for (const w of input.content.all('word')) if (cats.has(w.c)) (decoys[w.c] ??= []).push(w.w);
        decoys._ = pickN(input.content.all('word').map((w) => w.w), 40, ctx.rng);
      } else {
        const m = String(st.mode);
        items = input.content.take('picture', want, { category: String(st.category), difficulty: m === 'hard' ? 'hard' : 'medium' });
        const cats = new Set(items.map((i) => i.c));
        for (const p of input.content.all('picture')) if (cats.has(p.c)) (decoys[p.c] ??= []).push(p.a, p.b);
        decoys._ = pickN(input.content.all('picture').flatMap((p) => [p.a, p.b]), 30, ctx.rng);
      }
      if (!items.length) throw new GameError('CONTENT', 'ما في محتوى كافي.');
      const s: OutsiderState = {
        ...base(id, input, Math.min(Number(st.rounds), items.length)),
        variant,
        mode: variant === 'picture' ? ((String(st.mode) as OutsiderState['mode']) ?? 'normal') : 'normal',
        cfg: { outsiders: Number(st.outsiders ?? 1), hint: st.categoryHint !== false, turn: Number(st.turnSeconds), discuss: Number(st.discussSeconds), vote: Number(st.voteSeconds) },
        items,
        offset: 0,
        decoys,
        catNames: Object.fromEntries(items.map((i) => [i.c, input.content.categoryName(i.c)])),
        posters: variant === 'word' ? Object.fromEntries(items.flatMap((i) => { const p = input.content.poster((i as WordItem).w); return p ? [[(i as WordItem).w, p]] : []; })) : {},
        secret: null,
        outsiders: [],
        asker: null,
        asked_: null,
        turns: 0,
        asked: {},
        skipped: {},
        seen: [],
        ready: [],
        votes: {},
        caught: [],
        guesses: {},
        pts: {},
        history: [],
      };
      startRound(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') {
        if (s.phase === 'turns' && canVote(s)) return phase(s, 'discuss', ctx, s.cfg.discuss);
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
          if (s.players.every((x) => s.seen.includes(x))) startTurns(s, ctx);
          return;
        case 'turn:done':
          need(s, 'turns');
          if (s.asker !== pid) throw new GameError('INVALID', 'مش دورك.');
          return nextTurn(s, ctx, true);
        case 'ready':
          need(s, 'turns', 'discuss');
          if (s.phase === 'turns' && !canVote(s)) throw new GameError('INVALID', 'لسا بدري! خلّي كل واحد يسأل مرة على الأقل.');
          if (!s.ready.includes(pid)) s.ready.push(pid);
          if (s.players.every((x) => s.ready.includes(x))) phase(s, 'vote', ctx, s.cfg.vote);
          return;
        case 'vote':
          need(s, 'vote');
          s.votes[pid] = target(s, p, pid);
          if (s.players.every((x) => s.votes[x])) closeVote(s, ctx);
          return;
        case 'guess': {
          need(s, 'guess');
          if (!s.outsiders.includes(pid)) throw new GameError('FORBIDDEN', 'التخمين للي برا بس.');
          if (s.guesses[pid]) throw new GameError('INVALID', 'خمّنت قبل.');
          const choice = str(p, 'choice', 80);
          if (!s.secret!.options.includes(choice)) throw new GameError('VALIDATION');
          s.guesses[pid] = choice;
          if (s.outsiders.every((o) => s.guesses[o] || !s.players.includes(o))) closeGuess(s, ctx);
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      switch (s.phase) {
        case 'reveal':
          return startTurns(s, ctx);
        case 'turns':
          return nextTurn(s, ctx, false);
        case 'discuss':
          return phase(s, 'vote', ctx, s.cfg.vote);
        case 'vote':
          return closeVote(s, ctx);
        case 'verdict':
          if (!s.outsiders.some((o) => s.players.includes(o))) return closeGuess(s, ctx);
          return phase(s, 'guess', ctx, GUESS);
        case 'guess':
          return closeGuess(s, ctx);
        case 'roundEnd':
          return advance(s, ctx);
      }
    },
    leave(s, pid, ctx) {
      const wasTurn = s.phase === 'turns' && (s.asker === pid || s.asked_ === pid);
      s.players = s.players.filter((x) => x !== pid);
      delete s.votes[pid];
      for (const [v, t] of Object.entries(s.votes)) if (t === pid && !s.outsiders.includes(pid)) delete s.votes[v];
      s.ready = s.ready.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 3) return finish(s, ctx);
      if (s.outsiders.includes(pid) && ['reveal', 'turns', 'discuss', 'vote'].includes(s.phase)) {
        s.outsiders = s.outsiders.filter((x) => x !== pid);
        if (!s.outsiders.length) return replay(s, ctx);
      }
      if (wasTurn) {
        if (s.asker === pid) s.asker = null;
        if (s.asked_ === pid) s.asked_ = null;
        beginTurn(s, ctx);
      } else if (s.phase === 'reveal' && s.players.every((x) => s.seen.includes(x))) startTurns(s, ctx);
      else if ((s.phase === 'discuss' || (s.phase === 'turns' && canVote(s))) && s.players.every((x) => s.ready.includes(x))) phase(s, 'vote', ctx, s.cfg.vote);
      else if (s.phase === 'vote' && s.players.every((x) => s.votes[x])) closeVote(s, ctx);
      else if (s.phase === 'guess' && s.outsiders.every((o) => s.guesses[o] || !s.players.includes(o))) closeGuess(s, ctx);
    },
    secrets(s) {
      if (!s.secret || s.phase === 'roundEnd' || s.done) return [];
      return variant === 'word' ? [s.secret.word!, ...(s.secret.alt ?? [])] : [s.secret.labelA!, s.secret.labelB!];
    },
    view(s, viewer, now) {
      const sec = s.secret!;
      const isPlayer = s.players.includes(viewer);
      const isOut = s.outsiders.includes(viewer);
      const revealed = ['verdict', 'guess', 'roundEnd', 'finished'].includes(s.phase);
      const hide = s.phase === 'verdict' || s.phase === 'guess';
      const me: Record<string, unknown> = { isPlayer };
      if (isPlayer && sec && !s.done) {
        if (variant === 'word') {
          me.role = isOut ? 'outsider' : 'insider';
          if (!isOut) {
            me.word = sec.word;
            me.poster = sec.poster ?? null;
          }
          me.category = !isOut || s.cfg.hint ? sec.category : null;
        } else if (s.mode === 'easy') {
          me.role = isOut ? 'outsider' : 'insider';
          me.image = isOut ? null : sec.imgA;
          me.category = sec.category;
        } else {
          // the outsider is NOT told that their picture is different
          me.role = revealed ? (isOut ? 'outsider' : 'insider') : 'unknown';
          me.image = isOut ? sec.imgB : sec.imgA;
          me.category = sec.category;
        }
        if (s.phase === 'guess' && isOut) me.options = sec.options;
        me.voted = s.votes[viewer] ?? null;
        me.guess = s.guesses[viewer] ?? null;
      }
      return {
        ...baseView(s, now),
        variant,
        mode: s.mode,
        asker: s.phase === 'turns' ? s.asker : null,
        askee: s.phase === 'turns' ? s.asked_ : null,
        turns: s.turns,
        asked: s.asked,
        canVote: canVote(s),
        seen: s.seen.length,
        ready: s.ready,
        voted: Object.keys(s.votes),
        outsiderCount: s.outsiders.length,
        me,
        reveal: revealed
          ? {
              outsiders: s.outsiders,
              caught: s.caught,
              votes: s.votes,
              counts: tally(s.votes, s.players),
              answer: hide ? null : sec.answer,
              poster: !hide && variant === 'word' ? (sec.poster ?? null) : null,
              imgA: !hide && variant === 'picture' ? sec.imgA : null,
              imgB: !hide && variant === 'picture' && s.mode !== 'easy' ? sec.imgB : null,
              labelB: !hide && variant === 'picture' && s.mode !== 'easy' ? sec.labelB : null,
              credits: !hide && variant === 'picture' ? sec.credits : null,
              guesses: hide ? {} : s.guesses,
              pts: s.pts,
            }
          : null,
        history: s.history,
      };
    },
  };
  return mode;
}
