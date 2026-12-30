/** مين غالباً؟ — vote for the friend who fits the prompt. With the majority +1; top vote-getter takes the title. */
import { GameError, addScore, base, baseView, finish, member, need, phase, tally, target, type Base, type Ctx, type Mode } from '../kit.ts';

export interface LikelyState extends Base {
  cfg: { anonymous: boolean; vote: number };
  prompts: string[];
  prompt: string;
  votes: Record<string, string>;
  winners: string[];
  titles: Record<string, string[]>;
  pts: Record<string, number>;
}

const RESULTS = 9;

export function createMostLikely(): Mode<LikelyState> {
  function start(s: LikelyState, ctx: Ctx) {
    s.round += 1;
    s.prompt = s.prompts[s.round - 1];
    s.votes = {};
    s.winners = [];
    s.pts = {};
    phase(s, 'vote', ctx, s.cfg.vote);
  }
  function close(s: LikelyState, ctx: Ctx) {
    const counts = tally(s.votes, s.players);
    const max = Math.max(0, ...Object.values(counts));
    s.winners = max > 0 ? Object.keys(counts).filter((p) => counts[p] === max) : [];
    for (const w of s.winners) (s.titles[w] ??= []).push(s.prompt);
    for (const [v, t] of Object.entries(s.votes)) if (s.winners.includes(t)) addScore(s, v, 1, s.pts);
    phase(s, 'results', ctx, RESULTS);
  }
  function advance(s: LikelyState, ctx: Ctx) {
    if (s.round < s.total) return start(s, ctx);
    const top = Object.entries(s.titles).sort((a, b) => b[1].length - a[1].length).slice(0, 3);
    finish(s, ctx, { awards: top.map(([p, t]) => ({ playerId: p, title: `${t.length} ألقاب، آخرها: ${t[t.length - 1].replace(/^مين غالباً /, '').replace(/[؟?]$/, '')}` })) });
  }
  const mode: Mode<LikelyState> = {
    id: 'most-likely',
    init(input, ctx) {
      const st = input.settings;
      const items = input.content.take('likely', Number(st.rounds), { category: String(st.category) });
      if (!items.length) throw new GameError('CONTENT', 'ما في أسئلة.');
      const s: LikelyState = { ...base('most-likely', input, items.length), cfg: { anonymous: st.anonymous !== false, vote: Number(st.voteSeconds) }, prompts: items.map((i) => i.t), prompt: '', votes: {}, winners: [], titles: {}, pts: {} };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip' || type === 'host:next') return mode.tick(s, ctx);
      member(s, pid);
      if (type !== 'vote') throw new GameError('INVALID');
      need(s, 'vote');
      s.votes[pid] = target(s, p, pid, true);
      if (s.players.every((x) => s.votes[x])) close(s, ctx);
    },
    tick(s, ctx) {
      if (s.phase === 'vote') close(s, ctx);
      else if (s.phase === 'results') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      delete s.votes[pid];
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'vote' && s.players.every((x) => s.votes[x])) close(s, ctx);
    },
    view(s, viewer, now) {
      const res = s.phase === 'results' || s.done;
      return {
        ...baseView(s, now),
        prompt: s.prompt,
        anonymous: s.cfg.anonymous,
        voted: Object.keys(s.votes),
        me: { isPlayer: s.players.includes(viewer), voted: s.votes[viewer] ?? null },
        reveal: res ? { counts: tally(s.votes, s.players), winners: s.winners, votes: s.cfg.anonymous ? null : s.votes, pts: s.pts } : null,
        titles: Object.fromEntries(Object.entries(s.titles).map(([k, v]) => [k, v.length])),
      };
    },
  };
  return mode;
}
