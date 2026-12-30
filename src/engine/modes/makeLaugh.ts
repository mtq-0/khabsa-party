/**
 * اضحكني إذا بتقدر — a strange illustrated scene or situation; everybody writes a caption; captions are
 * shown anonymously and everybody votes (not for themselves). +1 per vote; everybody voting for you +3.
 * Round: write → vote → results
 */
import { cleanText, maskProfanity } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, member, need, phase, shuffle, stat, str, type Base, type Ctx, type Mode } from '../kit.ts';
import type { LaughItem } from '../content.ts';

export interface LaughState extends Base {
  cfg: { write: number; vote: number };
  items: LaughItem[];
  captions: Record<string, string>;
  order: { id: string; pid: string }[];
  votes: Record<string, string>;
  pts: Record<string, number>;
  best: { pid: string; text: string; votes: number; prompt: string }[];
}

const RESULTS = 12;

export function createMakeLaugh(): Mode<LaughState> {
  function start(s: LaughState, ctx: Ctx) {
    s.round += 1;
    s.captions = {};
    s.order = [];
    s.votes = {};
    s.pts = {};
    phase(s, 'write', ctx, s.cfg.write);
  }
  function toVote(s: LaughState, ctx: Ctx) {
    s.order = shuffle(Object.keys(s.captions), ctx.rng).map((pid, i) => ({ id: `c${i + 1}`, pid }));
    // nothing to vote on: straight to results
    if (s.order.length < 2) return results(s, ctx);
    phase(s, 'vote', ctx, s.cfg.vote);
  }
  function results(s: LaughState, ctx: Ctx) {
    const count: Record<string, number> = {};
    for (const [, cid] of Object.entries(s.votes)) {
      const c = s.order.find((o) => o.id === cid);
      if (c) count[c.pid] = (count[c.pid] ?? 0) + 1;
    }
    const voters = Object.keys(s.votes).length;
    for (const [pid, n] of Object.entries(count)) {
      addScore(s, pid, n, s.pts);
      stat(s, pid, 'laughVotes', n);
      // everyone else voted for you
      // every other voter chose you
      const otherVoters = Object.keys(s.votes).filter((v) => v !== pid).length;
      if (otherVoters >= 2 && n === otherVoters) addScore(s, pid, 3, s.pts);
    }
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    if (top) s.best.push({ pid: top[0], text: s.captions[top[0]], votes: top[1], prompt: s.items[s.round - 1].t });
    phase(s, 'results', ctx, RESULTS);
  }
  const mode: Mode<LaughState> = {
    id: 'make-laugh',
    init(input, ctx) {
      const items = input.content.take('laugh', Number(input.settings.rounds));
      if (!items.length) throw new GameError('CONTENT');
      const s: LaughState = { ...base('make-laugh', input, items.length), cfg: { write: Number(input.settings.writeSeconds), vote: Number(input.settings.voteSeconds) }, items, captions: {}, order: [], votes: {}, pts: {}, best: [] };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip' || type === 'host:next') return mode.tick(s, ctx);
      member(s, pid);
      if (type === 'caption') {
        need(s, 'write');
        const text = maskProfanity(cleanText(str(p, 'text', 140), 100));
        if (!text) throw new GameError('VALIDATION', 'اكتب إشي.');
        s.captions[pid] = text;
        if (s.players.every((x) => s.captions[x])) toVote(s, ctx);
        return;
      }
      if (type === 'vote') {
        need(s, 'vote');
        const id = str(p, 'caption', 8);
        const c = s.order.find((o) => o.id === id);
        if (!c) throw new GameError('VALIDATION');
        if (c.pid === pid) throw new GameError('INVALID', 'ما بتقدر تصوّت لحالك.');
        s.votes[pid] = id;
        const canVote = s.players.filter((x) => s.order.some((o) => o.pid !== x));
        if (canVote.every((x) => s.votes[x])) results(s, ctx);
        return;
      }
      throw new GameError('INVALID');
    },
    tick(s, ctx) {
      if (s.phase === 'write') toVote(s, ctx);
      else if (s.phase === 'vote') results(s, ctx);
      else if (s.phase === 'results') {
        if (s.round < s.total) start(s, ctx);
        else {
          const best = s.best.sort((a, b) => b.votes - a.votes)[0];
          finish(s, ctx, { awards: best ? [{ playerId: best.pid, title: `أهضم تعليق: "${best.text}"` }] : [] });
        }
      }
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'write' && s.players.every((x) => s.captions[x])) toVote(s, ctx);
    },
    view(s, viewer, now) {
      const item = s.items[s.round - 1];
      const res = s.phase === 'results' || s.done;
      return {
        ...baseView(s, now),
        prompt: item?.t ?? '',
        scene: item?.scene ?? null,
        written: Object.keys(s.captions),
        voted: Object.keys(s.votes),
        captions: s.phase === 'vote' || res ? s.order.map((o) => ({ id: o.id, text: s.captions[o.pid], mine: o.pid === viewer, ...(res ? { by: o.pid, votes: Object.values(s.votes).filter((v) => v === o.id).length } : {}) })) : null,
        me: { isPlayer: s.players.includes(viewer), caption: s.captions[viewer] ?? null, vote: s.votes[viewer] ?? null },
        pts: s.pts,
      };
    },
  };
  return mode;
}
