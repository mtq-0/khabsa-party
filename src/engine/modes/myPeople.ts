/**
 * مين من جماعتي؟ (KHABSA original) — players are secretly split into two teams with two close words
 * (e.g. شاي / قهوة). Nobody knows who is on their team. Everybody writes one-word clues in turns; then
 * everyone secretly picks a partner and guesses the other team's word.
 * Mutual pick within the same team: +3 each. One-way pick of a teammate: +1. Guessing the other word: +2.
 * Round: reveal → clue* → pick → reveal
 */
import { cleanText, containsWord, maskProfanity, normalize } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, member, need, nextTurnHolder, phase, pickN, shuffle, stat, str, target, type Base, type Ctx, type Mode } from '../kit.ts';
import type { PairItem } from '../content.ts';

export interface PeopleState extends Base {
  cfg: { laps: number; secs: number };
  pairs: PairItem[];
  decoys: string[];
  team: Record<string, 0 | 1>;
  words: [string, string];
  options: string[];
  seen: string[];
  turn: string | null;
  given: Record<string, number>;
  clues: { pid: string; text: string }[];
  picks: Record<string, string>;
  guesses: Record<string, string>;
  pts: Record<string, number>;
}

const REVEAL = 10;
const PICK = 40;
const RESULT = 15;

export function createMyPeople(): Mode<PeopleState> {
  function start(s: PeopleState, ctx: Ctx) {
    s.round += 1;
    const pair = s.pairs[(s.round - 1) % s.pairs.length];
    s.words = ctx.rng() < 0.5 ? [pair.a, pair.b] : [pair.b, pair.a];
    const sh = shuffle(s.players, ctx.rng);
    s.team = Object.fromEntries(sh.map((p, i) => [p, (i % 2) as 0 | 1]));
    s.options = shuffle([pair.a, pair.b, ...pickN(s.decoys.filter((d) => d !== pair.a && d !== pair.b), 4, ctx.rng)], ctx.rng);
    s.seen = [];
    s.turn = null;
    s.given = {};
    s.clues = [];
    s.picks = {};
    s.guesses = {};
    s.pts = {};
    phase(s, 'reveal', ctx, REVEAL);
  }
  const totalClues = (s: PeopleState) => s.players.length * s.cfg.laps;
  function nextClue(s: PeopleState, ctx: Ctx) {
    const given = Object.values(s.given).reduce((a, b) => a + b, 0);
    if (given >= totalClues(s) || s.players.every((p) => (s.given[p] ?? 0) >= s.cfg.laps)) return phase(s, 'pick', ctx, PICK);
    s.turn = nextTurnHolder(s.players.filter((p) => (s.given[p] ?? 0) < s.cfg.laps), s.given, s.turn, ctx.rng);
    phase(s, 'clue', ctx, s.cfg.secs);
  }
  function close(s: PeopleState, ctx: Ctx) {
    for (const p of s.players) {
      const q = s.picks[p];
      if (q && s.team[q] === s.team[p]) {
        if (s.picks[q] === p) {
          addScore(s, p, 3, s.pts);
          stat(s, p, 'handshakes');
        } else addScore(s, p, 1, s.pts);
      }
      const other = s.words[1 - s.team[p]];
      if (s.guesses[p] && s.guesses[p] === other) addScore(s, p, 2, s.pts);
    }
    phase(s, 'result', ctx, RESULT);
  }
  const advance = (s: PeopleState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : start(s, ctx));

  const mode: Mode<PeopleState> = {
    id: 'my-people',
    init(input, ctx) {
      const st = input.settings;
      const pairs = input.content.take('pairs', Number(st.rounds));
      if (!pairs.length) throw new GameError('CONTENT');
      const decoys = [...new Set(input.content.all('pairs').flatMap((p) => [p.a, p.b]))];
      const s: PeopleState = {
        ...base('my-people', input, pairs.length),
        cfg: { laps: Number(st.clueLaps), secs: Number(st.clueSeconds) },
        pairs,
        decoys,
        team: {},
        words: ['', ''],
        options: [],
        seen: [],
        turn: null,
        given: {},
        clues: [],
        picks: {},
        guesses: {},
        pts: {},
      };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      switch (type) {
        case 'seen':
          need(s, 'reveal');
          if (!s.seen.includes(pid)) s.seen.push(pid);
          if (s.players.every((x) => s.seen.includes(x))) nextClue(s, ctx);
          return;
        case 'clue': {
          need(s, 'clue');
          if (pid !== s.turn) throw new GameError('INVALID', 'مش دورك.');
          const text = maskProfanity(cleanText(str(p, 'text', 30), 20));
          if (!text) throw new GameError('VALIDATION', 'اكتب تلميح.');
          if (normalize(text).split(' ').length > 1) throw new GameError('VALIDATION', 'كلمة وحدة بس!');
          if (s.words.some((w) => containsWord(text, w) || normalize(text) === normalize(w))) throw new GameError('INVALID', 'ممنوع تكتب الكلمة نفسها!');
          s.clues.push({ pid, text });
          s.given[pid] = (s.given[pid] ?? 0) + 1;
          return nextClue(s, ctx);
        }
        case 'pick': {
          need(s, 'pick');
          s.picks[pid] = target(s, p, pid);
          if (s.players.every((x) => s.picks[x] && s.guesses[x])) close(s, ctx);
          return;
        }
        case 'guess': {
          need(s, 'pick');
          const g = str(p, 'word', 60);
          if (!s.options.includes(g)) throw new GameError('VALIDATION');
          if (g === s.words[s.team[pid]]) throw new GameError('INVALID', 'هاي كلمتك إنت! خمّن كلمة الفريق الثاني.');
          s.guesses[pid] = g;
          if (s.players.every((x) => s.picks[x] && s.guesses[x])) close(s, ctx);
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'reveal') nextClue(s, ctx);
      else if (s.phase === 'clue') {
        // time out: the turn counts as given (with no clue) so the game moves on
        if (s.turn) s.given[s.turn] = (s.given[s.turn] ?? 0) + 1;
        nextClue(s, ctx);
      } else if (s.phase === 'pick') close(s, ctx);
      else if (s.phase === 'result') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 3) return finish(s, ctx);
      for (const [k, v] of Object.entries(s.picks)) if (v === pid) delete s.picks[k];
      if (s.phase === 'clue' && s.turn === pid) nextClue(s, ctx);
      else if (s.phase === 'reveal' && s.players.every((x) => s.seen.includes(x))) nextClue(s, ctx);
      else if (s.phase === 'pick' && s.players.every((x) => s.picks[x] && s.guesses[x])) close(s, ctx);
    },
    secrets(s) {
      return s.phase === 'result' || s.done ? [] : s.words.filter(Boolean);
    },
    view(s, viewer, now) {
      const res = s.phase === 'result' || s.done;
      const t = s.team[viewer];
      return {
        ...baseView(s, now),
        turn: s.phase === 'clue' ? s.turn : null,
        clues: s.clues,
        given: s.given,
        laps: s.cfg.laps,
        seen: s.seen.length,
        picked: Object.keys(s.picks).filter((p) => s.guesses[p]),
        options: s.phase === 'pick' ? s.options.filter((o) => t == null || o !== s.words[t]) : null,
        me: { isPlayer: s.players.includes(viewer), word: t != null && !s.done ? s.words[t] : null, pick: s.picks[viewer] ?? null, guess: s.guesses[viewer] ?? null },
        reveal: res ? { team: s.team, words: s.words, picks: s.picks, guesses: s.guesses, pts: s.pts } : null,
      };
    },
  };
  return mode;
}
