/**
 * ممنوع تحكي! — team taboo, rules preserved from KHABSA 1.
 * Turn: ready → turn → turnEnd. Typed team guesses are matched automatically; the explainer may also
 * press "correct" for spoken guesses. The other team may buzz once per card (-1).
 */
import { cleanText, matchGuess, maskProfanity } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, int, member, need, phase, shuffle, str, type Base, type Ctx, type Mode } from '../kit.ts';
import type { TabooItem } from '../content.ts';

interface Played { w: string; f: string[]; r: 'correct' | 'skip' | 'buzz'; by?: string }

export interface TabooState extends Base {
  cfg: { turn: number; skips: number };
  teams: Record<string, number>;
  teamScores: [number, number];
  deck: TabooItem[];
  di: number;
  rotation: [string[], string[]];
  ri: [number, number];
  turnNo: number;
  explainer: string | null;
  team: number;
  card: TabooItem | null;
  cardNo: number;
  skipsLeft: number;
  buzzed: number;
  played: Played[];
  feed: { id: number; pid: string; text: string; ok: boolean }[];
  fseq: number;
}

const READY = 15;
const TURN_END = 8;

export function assignTeams(ids: string[], rng: () => number): Record<string, number> {
  return Object.fromEntries(shuffle(ids, rng).map((p, i) => [p, i % 2]));
}

export function createTaboo(): Mode<TabooState> {
  function draw(s: TabooState, rng: () => number) {
    if (s.di >= s.deck.length) {
      const last = s.card?.w;
      s.deck = shuffle(s.deck, rng);
      if (last && s.deck.length > 1 && s.deck[0].w === last) [s.deck[0], s.deck[1]] = [s.deck[1], s.deck[0]];
      s.di = 0;
    }
    s.card = s.deck[s.di++];
    s.cardNo += 1;
  }
  function prepare(s: TabooState, ctx: Ctx) {
    s.turnNo += 1;
    s.round = s.turnNo;
    s.team = (s.turnNo - 1) % 2;
    const rot = s.rotation[s.team];
    s.explainer = rot.length ? rot[s.ri[s.team] % rot.length] : null;
    s.ri[s.team] += 1;
    s.card = null;
    s.played = [];
    s.feed = [];
    s.skipsLeft = s.cfg.skips;
    phase(s, 'ready', ctx, READY);
  }
  function start(s: TabooState, ctx: Ctx) {
    draw(s, ctx.rng);
    phase(s, 'turn', ctx, s.cfg.turn);
  }
  function end(s: TabooState, ctx: Ctx) {
    s.card = null;
    phase(s, 'turnEnd', ctx, TURN_END);
  }
  function advance(s: TabooState, ctx: Ctx) {
    if (s.turnNo < s.total) return prepare(s, ctx);
    const members = (t: number) => Object.keys(s.teams).filter((p) => s.teams[p] === t);
    const teams = [0, 1].map((t) => ({ team: t, score: s.teamScores[t], members: members(t) }));
    const win = s.teamScores[0] === s.teamScores[1] ? null : s.teamScores[0] > s.teamScores[1] ? 0 : 1;
    finish(s, ctx, { teams, winners: win == null ? [] : members(win) });
  }
  function correct(s: TabooState, by: string | undefined, ctx: Ctx) {
    s.teamScores[s.team] += 1;
    if (s.explainer) addScore(s, s.explainer, 1);
    if (by) addScore(s, by, 1);
    s.played.push({ w: s.card!.w, f: s.card!.f, r: 'correct', by });
    draw(s, ctx.rng);
  }
  const checkCard = (s: TabooState, p: unknown) => {
    if (int(p, 'card', 0, 1e6) !== s.cardNo) throw new GameError('STALE', 'البطاقة تغيّرت.');
  };
  const push = (s: TabooState, pid: string, text: string, ok: boolean) => {
    s.feed.push({ id: ++s.fseq, pid, text, ok });
    if (s.feed.length > 40) s.feed.shift();
  };

  const mode: Mode<TabooState> = {
    id: 'taboo',
    init(input, ctx) {
      const st = input.settings;
      const ids = input.players.map((p) => p.id);
      const deck = input.content.take('taboo', Math.min(300, Number(st.turnsPerPlayer) * ids.length * 12), { category: String(st.category), difficulty: String(st.difficulty) });
      if (deck.length < 5) throw new GameError('CONTENT', 'ما في بطاقات كافية.');
      const teams = assignTeams(ids, ctx.rng);
      const rotation: [string[], string[]] = [shuffle(ids.filter((p) => teams[p] === 0), ctx.rng), shuffle(ids.filter((p) => teams[p] === 1), ctx.rng)];
      const total = Math.max(rotation[0].length, rotation[1].length) * 2 * Number(st.turnsPerPlayer);
      const s: TabooState = {
        ...base('taboo', input, total),
        cfg: { turn: Number(st.turnSeconds), skips: Number(st.maxSkips) },
        teams,
        teamScores: [0, 0],
        deck,
        di: 0,
        rotation,
        ri: [0, 0],
        turnNo: 0,
        explainer: null,
        team: 0,
        card: null,
        cardNo: 0,
        skipsLeft: 0,
        buzzed: -1,
        played: [],
        feed: [],
        fseq: 0,
      };
      prepare(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      switch (type) {
        case 'start':
          need(s, 'ready');
          if (pid !== s.explainer) throw new GameError('FORBIDDEN', 'الشارح بس.');
          return start(s, ctx);
        case 'correct':
          need(s, 'turn');
          if (pid !== s.explainer) throw new GameError('FORBIDDEN', 'الشارح بس.');
          checkCard(s, p);
          return correct(s, undefined, ctx);
        case 'skip':
          need(s, 'turn');
          if (pid !== s.explainer) throw new GameError('FORBIDDEN', 'الشارح بس.');
          checkCard(s, p);
          if (s.skipsLeft <= 0) throw new GameError('INVALID', 'خلصت التخطيات.');
          s.skipsLeft -= 1;
          s.played.push({ w: s.card!.w, f: s.card!.f, r: 'skip' });
          return draw(s, ctx.rng);
        case 'buzz':
          need(s, 'turn');
          if (s.teams[pid] === s.team) throw new GameError('FORBIDDEN', 'الفريق الثاني بس بيكبس ممنوع.');
          checkCard(s, p);
          if (s.buzzed === s.cardNo) throw new GameError('INVALID', 'انكبست قبل.');
          s.buzzed = s.cardNo;
          s.teamScores[s.team] -= 1;
          if (s.explainer) addScore(s, s.explainer, -1);
          s.played.push({ w: s.card!.w, f: s.card!.f, r: 'buzz', by: pid });
          return draw(s, ctx.rng);
        case 'guess': {
          need(s, 'turn');
          if (s.teams[pid] !== s.team || pid === s.explainer) throw new GameError('FORBIDDEN', 'فريق الشارح بس بيخمّن.');
          const text = maskProfanity(cleanText(str(p, 'text', 60), 40));
          if (!text) return;
          const ok = matchGuess(text, [s.card!.w]) === 'exact';
          push(s, pid, ok ? s.card!.w : text, ok);
          if (ok) correct(s, pid, ctx);
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'ready') start(s, ctx);
      else if (s.phase === 'turn') end(s, ctx);
      else if (s.phase === 'turnEnd') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      s.rotation = [s.rotation[0].filter((x) => x !== pid), s.rotation[1].filter((x) => x !== pid)];
      if (s.done) return;
      if (!s.rotation[0].length || !s.rotation[1].length) {
        // a whole team is gone: the game cannot go on
        s.turnNo = s.total;
        return advance(s, ctx);
      }
      if (pid === s.explainer && (s.phase === 'ready' || s.phase === 'turn')) end(s, ctx);
    },
    secrets(s) {
      return s.card ? [s.card.w] : [];
    },
    view(s, viewer, now) {
      const myTeam = s.teams[viewer];
      const isExplainer = viewer === s.explainer;
      const inGame = s.players.includes(viewer);
      // spectators (incl. people who left and came back) only see the card if they are not on the guessing team
      const seesCard = s.phase === 'turn' && s.card && (isExplainer || (myTeam != null && myTeam !== s.team) || (!inGame && myTeam == null));
      return {
        ...baseView(s, now),
        teams: s.teams,
        teamScores: s.teamScores,
        explainer: s.explainer,
        team: s.team,
        turnNo: s.turnNo,
        card: seesCard ? s.card : null,
        cardNo: s.cardNo,
        skipsLeft: s.skipsLeft,
        buzzed: s.buzzed === s.cardNo,
        played: s.phase === 'turn' ? s.played.map((x) => ({ r: x.r })) : s.played,
        feed: s.feed,
        me: { isPlayer: s.players.includes(viewer), team: myTeam ?? null, explainer: isExplainer },
      };
    },
  };
  return mode;
}
