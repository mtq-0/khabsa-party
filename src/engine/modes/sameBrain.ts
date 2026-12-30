/**
 * نفس المخ — everybody answers the same open question; you score one point for every other player who
 * wrote the same thing. Matching is Arabic-normalised and typo tolerant; known synonyms are merged; and
 * players can ask to merge two groups (majority decides).
 * Round: answer → reveal(merge votes) → scored
 */
import { answerKey, cleanText, levenshtein, maskProfanity } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, member, need, obj, phase, stat, str, type Base, type Ctx, type Mode } from '../kit.ts';
import type { BrainItem } from '../content.ts';

interface Group { id: string; label: string; members: string[] }
interface MergeReq { id: number; a: string; b: string; by: string; votes: Record<string, boolean> }

export interface BrainState extends Base {
  cfg: { secs: number };
  items: BrainItem[];
  synonyms: string[][];
  answers: Record<string, string>;
  groups: Group[];
  merges: MergeReq[];
  mseq: number;
  doneReview: string[];
  pts: Record<string, number>;
}

const REVIEW = 25;
const SCORED = 8;
const MAX_MERGES = 3;

/** Groups answers: same normalised key, a known synonym, or a small typo distance. */
export function groupAnswers(answers: Record<string, string>, synonyms: string[][] = []): Group[] {
  const syn = new Map<string, string>();
  synonyms.forEach((g, i) => g.forEach((w) => syn.set(answerKey(w), `syn${i}`)));
  const groups: (Group & { keys: string[] })[] = [];
  for (const [pid, text] of Object.entries(answers)) {
    const k = answerKey(text);
    if (!k) continue;
    const sk = syn.get(k);
    const close = (a: string) => a === k || (sk && syn.get(a) === sk) || ([...a].length >= 4 && [...k].length >= 4 && levenshtein(a, k) <= ([...k].length >= 8 ? 2 : 1));
    const g = groups.find((x) => x.keys.some(close));
    if (g) {
      g.members.push(pid);
      if (!g.keys.includes(k)) g.keys.push(k);
    } else groups.push({ id: `g${groups.length + 1}`, label: text, members: [pid], keys: [k] });
  }
  return groups.sort((a, b) => b.members.length - a.members.length).map(({ keys: _k, ...g }) => g);
}

export function createSameBrain(): Mode<BrainState> {
  function start(s: BrainState, ctx: Ctx) {
    s.round += 1;
    s.answers = {};
    s.groups = [];
    s.merges = [];
    s.doneReview = [];
    s.pts = {};
    phase(s, 'answer', ctx, s.cfg.secs);
  }
  function review(s: BrainState, ctx: Ctx) {
    s.groups = groupAnswers(s.answers, [...(s.items[s.round - 1].alt ?? []), ...s.synonyms]);
    phase(s, 'review', ctx, REVIEW);
  }
  function applyMerge(s: BrainState, m: MergeReq, alias: Record<string, string>) {
    const find = (id: string) => {
      while (alias[id]) id = alias[id];
      return id;
    };
    const a = s.groups.find((g) => g.id === find(m.a));
    const b = s.groups.find((g) => g.id === find(m.b));
    if (!a || !b || a === b) return;
    alias[b.id] = a.id;
    a.members.push(...b.members);
    s.groups = s.groups.filter((g) => g !== b);
  }
  function score(s: BrainState, ctx: Ctx) {
    const alias: Record<string, string> = {};
    for (const m of s.merges) {
      const yes = Object.values(m.votes).filter(Boolean).length;
      if (yes * 2 > s.players.length) applyMerge(s, m, alias);
    }
    for (const g of s.groups) {
      for (const p of g.members) {
        const n = g.members.length - 1;
        if (n > 0) {
          addScore(s, p, n, s.pts);
          stat(s, p, 'brainMatches', n);
        }
      }
    }
    phase(s, 'scored', ctx, SCORED);
  }
  const mode: Mode<BrainState> = {
    id: 'same-brain',
    init(input, ctx) {
      const items = input.content.take('brain', Number(input.settings.rounds));
      if (!items.length) throw new GameError('CONTENT');
      const s: BrainState = { ...base('same-brain', input, items.length), cfg: { secs: Number(input.settings.answerSeconds) }, items, synonyms: input.content.all('synonyms') as string[][], answers: {}, groups: [], merges: [], mseq: 0, doneReview: [], pts: {} };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip' || type === 'host:next') return mode.tick(s, ctx);
      member(s, pid);
      switch (type) {
        case 'answer': {
          need(s, 'answer');
          const text = maskProfanity(cleanText(str(p, 'text', 50), 32));
          if (!text) throw new GameError('VALIDATION', 'اكتب جواب.');
          s.answers[pid] = text;
          if (s.players.every((x) => s.answers[x])) review(s, ctx);
          return;
        }
        case 'merge': {
          need(s, 'review');
          const a = str(p, 'a', 8);
          const b = str(p, 'b', 8);
          if (a === b || !s.groups.some((g) => g.id === a) || !s.groups.some((g) => g.id === b)) throw new GameError('VALIDATION');
          if (s.merges.length >= MAX_MERGES) throw new GameError('INVALID', 'كفاية طلبات دمج هالجولة.');
          if (s.merges.some((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a))) throw new GameError('INVALID', 'في طلب زيه.');
          s.merges.push({ id: ++s.mseq, a, b, by: pid, votes: { [pid]: true } });
          return;
        }
        case 'merge-vote': {
          need(s, 'review');
          const id = obj(p).id;
          const m = s.merges.find((x) => x.id === id);
          const yes = obj(p).yes;
          if (!m || typeof yes !== 'boolean') throw new GameError('VALIDATION');
          m.votes[pid] = yes;
          return;
        }
        case 'done-review':
          need(s, 'review');
          if (!s.doneReview.includes(pid)) s.doneReview.push(pid);
          if (s.players.every((x) => s.doneReview.includes(x))) score(s, ctx);
          return;
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'answer') review(s, ctx);
      else if (s.phase === 'review') score(s, ctx);
      else if (s.phase === 'scored') {
        if (s.round < s.total) start(s, ctx);
        else finish(s, ctx);
      }
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'answer' && s.players.every((x) => s.answers[x])) review(s, ctx);
    },
    view(s, viewer, now) {
      const open = s.phase !== 'answer';
      return {
        ...baseView(s, now),
        question: s.items[s.round - 1]?.q ?? '',
        answered: Object.keys(s.answers),
        groups: open ? s.groups : null,
        answers: open ? s.answers : null,
        merges: open ? s.merges.map((m) => ({ id: m.id, a: m.a, b: m.b, by: m.by, yes: Object.values(m.votes).filter(Boolean).length, no: Object.values(m.votes).filter((x) => !x).length, mine: m.votes[viewer] ?? null })) : [],
        doneReview: s.doneReview,
        me: { isPlayer: s.players.includes(viewer), answer: s.answers[viewer] ?? null },
        pts: s.pts,
      };
    },
  };
  return mode;
}
