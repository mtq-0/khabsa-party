/**
 * محكمة خبصة — a funny fictional case against one player. Prosecutor and defence lawyer each hold
 * evidence cards to slam on the table during their timed speeches; the defendant gets a last word;
 * the jury votes. Guilty: prosecutor +3. Innocent (ties included): lawyer +3, defendant +2.
 * Jurors voting with the majority +1. Round: case → prosecution → defense → statement → deliberate → verdict
 */
import { GameError, addScore, base, baseView, finish, member, need, obj, phase, pick, pickN, pickSpecial, shuffle, stat, str, type Base, type Ctx, type Mode } from '../kit.ts';

export interface CourtState extends Base {
  cfg: { speech: number; vote: number };
  charges: string[];
  evidence: string[];
  sentences: string[];
  charge: string;
  defendant: string;
  prosecutor: string;
  lawyer: string;
  hands: Record<string, string[]>;
  played: { by: string; card: string; at: number }[];
  votes: Record<string, boolean>;
  guilty: boolean | null;
  sentence: string;
  pts: Record<string, number>;
  lawyerCount: Record<string, number>;
}

const CASE = 12;
const STATEMENT = 20;
const VERDICT = 14;
const HAND = 3;

export function createCourt(): Mode<CourtState> {
  function start(s: CourtState, ctx: Ctx) {
    s.round += 1;
    s.defendant = pickSpecial(s, 1, ctx.rng)[0];
    const rest = shuffle(s.players.filter((p) => p !== s.defendant), ctx.rng);
    // spread the lawyer / prosecutor jobs: whoever had them least goes first
    rest.sort((a, b) => (s.lawyerCount[a] ?? 0) - (s.lawyerCount[b] ?? 0));
    [s.prosecutor, s.lawyer] = [rest[0], rest[1]];
    s.lawyerCount[s.prosecutor] = (s.lawyerCount[s.prosecutor] ?? 0) + 1;
    s.lawyerCount[s.lawyer] = (s.lawyerCount[s.lawyer] ?? 0) + 1;
    s.charge = s.charges[(s.round - 1) % s.charges.length];
    const cards = pickN(s.evidence, HAND * 2, ctx.rng);
    s.hands = { [s.prosecutor]: cards.slice(0, HAND), [s.lawyer]: cards.slice(HAND) };
    s.played = [];
    s.votes = {};
    s.guilty = null;
    s.sentence = pick(s.sentences, ctx.rng);
    s.pts = {};
    phase(s, 'case', ctx, CASE);
  }
  const jury = (s: CourtState) => s.players.filter((p) => p !== s.defendant && p !== s.prosecutor && p !== s.lawyer);
  function verdict(s: CourtState, ctx: Ctx) {
    const j = jury(s);
    const yes = j.filter((p) => s.votes[p] === true).length;
    const no = j.filter((p) => s.votes[p] === false).length;
    s.guilty = yes > no;
    if (s.guilty) addScore(s, s.prosecutor, 3, s.pts);
    else {
      addScore(s, s.lawyer, 3, s.pts);
      addScore(s, s.defendant, 2, s.pts);
      stat(s, s.lawyer, 'casesWon');
    }
    for (const p of j) if (p in s.votes && s.votes[p] === s.guilty) addScore(s, p, 1, s.pts);
    phase(s, 'verdict', ctx, VERDICT);
  }
  const advance = (s: CourtState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : start(s, ctx));
  const next: Record<string, (s: CourtState, ctx: Ctx) => void> = {
    case: (s, ctx) => phase(s, 'prosecution', ctx, s.cfg.speech),
    prosecution: (s, ctx) => phase(s, 'defense', ctx, s.cfg.speech),
    defense: (s, ctx) => phase(s, 'statement', ctx, STATEMENT),
    statement: (s, ctx) => phase(s, 'deliberate', ctx, s.cfg.vote),
    deliberate: verdict,
    verdict: advance,
  };
  const speaker = (s: CourtState) => (s.phase === 'prosecution' ? s.prosecutor : s.phase === 'defense' ? s.lawyer : s.phase === 'statement' ? s.defendant : null);

  const mode: Mode<CourtState> = {
    id: 'court',
    init(input, ctx) {
      const st = input.settings;
      const charges = input.content.take('charges', Number(st.rounds)).map((c) => c.charge);
      const evidence = input.content.take('evidence', 60);
      const sentences = input.content.take('sentences', 30);
      if (!charges.length || evidence.length < HAND * 2 || !sentences.length) throw new GameError('CONTENT');
      const s: CourtState = {
        ...base('court', input, charges.length),
        cfg: { speech: Number(st.speechSeconds), vote: Number(st.voteSeconds) },
        charges,
        evidence,
        sentences,
        charge: '',
        defendant: '',
        prosecutor: '',
        lawyer: '',
        hands: {},
        played: [],
        votes: {},
        guilty: null,
        sentence: '',
        pts: {},
        lawyerCount: {},
      };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      switch (type) {
        case 'done':
          if (speaker(s) !== pid) throw new GameError('FORBIDDEN', 'مش دورك تحكي.');
          return mode.tick(s, ctx);
        case 'play': {
          need(s, 'prosecution', 'defense');
          if (speaker(s) !== pid) throw new GameError('FORBIDDEN', 'مش دورك.');
          const card = str(p, 'card', 200);
          const hand = s.hands[pid] ?? [];
          if (!hand.includes(card)) throw new GameError('VALIDATION');
          s.hands[pid] = hand.filter((c) => c !== card);
          s.played.push({ by: pid, card, at: ctx.now });
          return;
        }
        case 'vote': {
          need(s, 'deliberate');
          if (!jury(s).includes(pid)) throw new GameError('FORBIDDEN', 'هيئة المحلفين بس بتصوّت.');
          const g = obj(p).guilty;
          if (typeof g !== 'boolean') throw new GameError('VALIDATION');
          s.votes[pid] = g;
          if (jury(s).every((x) => x in s.votes)) verdict(s, ctx);
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      next[s.phase]?.(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      // a court needs a defendant, two lawyers and at least one juror
      if (s.players.length < 4) return finish(s, ctx);
      if ([s.defendant, s.prosecutor, s.lawyer].includes(pid) && s.phase !== 'verdict') {
        s.round -= 1;
        return start(s, ctx);
      }
      if (s.phase === 'deliberate' && jury(s).every((x) => x in s.votes)) verdict(s, ctx);
    },
    view(s, viewer, now) {
      const v = s.phase === 'verdict' || s.done;
      return {
        ...baseView(s, now),
        charge: s.charge.replaceAll('{name}', s.names[s.defendant] ?? '...'),
        defendant: s.defendant,
        prosecutor: s.prosecutor,
        lawyer: s.lawyer,
        jury: jury(s),
        speaker: speaker(s),
        played: s.played,
        voted: Object.keys(s.votes),
        me: { isPlayer: s.players.includes(viewer), hand: s.hands[viewer] ?? [], vote: s.votes[viewer] ?? null },
        reveal: v ? { guilty: s.guilty, votes: s.votes, sentence: s.sentence, pts: s.pts } : null,
      };
    },
  };
  return mode;
}
