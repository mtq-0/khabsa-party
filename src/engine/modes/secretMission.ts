/**
 * المهمة السرية — every player gets a private social mission to pull off while talking about a topic.
 * During the talk you may expose someone by picking their mission out of 4 (correct +2 and their mission
 * burns, wrong -1). Players who claim "done" are verified by the others at the end (+3 when approved).
 * Round: brief → talk → verify → roundEnd
 */
import { GameError, addScore, base, baseView, finish, member, need, obj, phase, pickN, shuffle, str, target, type Base, type Ctx, type Mode } from '../kit.ts';
import type { MissionItem } from '../content.ts';

export interface MissionState extends Base {
  cfg: { secs: number };
  pool: MissionItem[];
  pi: number;
  topics: string[];
  topic: string;
  missions: Record<string, string>;
  options: Record<string, string[]>;
  claimed: Record<string, number>;
  burned: Record<string, string>;
  exposes: { by: string; target: string; ok: boolean; at: number }[];
  used: Record<string, string[]>;
  verdicts: Record<string, Record<string, boolean>>;
  pts: Record<string, number>;
}

const BRIEF = 12;
const VERIFY = 35;
const END = 14;
const MAX_EXPOSES = 2;

export function createSecretMission(): Mode<MissionState> {
  function start(s: MissionState, ctx: Ctx) {
    s.round += 1;
    s.topic = s.topics[(s.round - 1) % s.topics.length];
    s.missions = {};
    for (const p of s.players) s.missions[p] = s.pool[s.pi++ % s.pool.length].m;
    const all = s.pool.map((m) => m.m);
    s.options = Object.fromEntries(s.players.map((p) => [p, shuffle([s.missions[p], ...pickN(all.filter((m) => !Object.values(s.missions).includes(m)), 3, ctx.rng)], ctx.rng)]));
    s.claimed = {};
    s.burned = {};
    s.exposes = [];
    s.used = {};
    s.verdicts = {};
    s.pts = {};
    phase(s, 'brief', ctx, BRIEF);
  }
  const claimants = (s: MissionState) => s.players.filter((p) => s.claimed[p] && !s.burned[p]);
  const doneVerifying = (s: MissionState) => claimants(s).every((c) => s.players.filter((p) => p !== c).every((p) => p in (s.verdicts[c] ?? {})));
  function toVerify(s: MissionState, ctx: Ctx) {
    if (!claimants(s).length) return closeVerify(s, ctx);
    phase(s, 'verify', ctx, VERIFY);
  }
  function closeVerify(s: MissionState, ctx: Ctx) {
    for (const c of claimants(s)) {
      const v = Object.values(s.verdicts[c] ?? {});
      const yes = v.filter(Boolean).length;
      if (yes > v.length - yes) addScore(s, c, 3, s.pts);
    }
    phase(s, 'roundEnd', ctx, END);
  }
  const advance = (s: MissionState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : start(s, ctx));

  const mode: Mode<MissionState> = {
    id: 'secret-mission',
    init(input, ctx) {
      const st = input.settings;
      const pool = input.content.take('missions', 120);
      const topics = input.content.take('topics', Number(st.rounds));
      if (pool.length < input.players.length + 4) throw new GameError('CONTENT');
      const s: MissionState = { ...base('secret-mission', input, Number(st.rounds)), cfg: { secs: Number(st.roundSeconds) }, pool, pi: 0, topics, topic: '', missions: {}, options: {}, claimed: {}, burned: {}, exposes: [], used: {}, verdicts: {}, pts: {} };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      if (type === 'host:next') {
        need(s, 'roundEnd');
        return advance(s, ctx);
      }
      member(s, pid);
      switch (type) {
        case 'claim':
          need(s, 'talk');
          if (s.burned[pid]) throw new GameError('INVALID', 'مهمتك انحرقت.');
          s.claimed[pid] ??= ctx.now;
          return;
        case 'expose': {
          need(s, 'talk');
          const t = target(s, p, pid);
          const used = (s.used[pid] ??= []);
          if (used.length >= MAX_EXPOSES) throw new GameError('INVALID', 'خلصت محاولات الكشف.');
          if (used.includes(t)) throw new GameError('INVALID', 'جرّبت عليه قبل.');
          if (s.burned[t]) throw new GameError('INVALID', 'مهمته انحرقت خلص.');
          const choice = str(p, 'choice', 200);
          if (!s.options[t]?.includes(choice)) throw new GameError('VALIDATION');
          used.push(t);
          const ok = choice === s.missions[t];
          if (ok) {
            addScore(s, pid, 2, s.pts);
            s.burned[t] = pid;
          } else addScore(s, pid, -1, s.pts);
          s.exposes.push({ by: pid, target: t, ok, at: ctx.now });
          return;
        }
        case 'verdict': {
          need(s, 'verify');
          const c = str(p, 'target', 64);
          if (!claimants(s).includes(c) || c === pid) throw new GameError('VALIDATION');
          const yes = obj(p).yes;
          if (typeof yes !== 'boolean') throw new GameError('VALIDATION');
          (s.verdicts[c] ??= {})[pid] = yes;
          if (doneVerifying(s)) closeVerify(s, ctx);
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'brief') phase(s, 'talk', ctx, s.cfg.secs);
      else if (s.phase === 'talk') toVerify(s, ctx);
      else if (s.phase === 'verify') closeVerify(s, ctx);
      else if (s.phase === 'roundEnd') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'verify' && doneVerifying(s)) closeVerify(s, ctx);
    },
    view(s, viewer, now) {
      const end = s.phase === 'roundEnd' || s.done;
      const verify = s.phase === 'verify';
      return {
        ...baseView(s, now),
        topic: s.topic,
        claimed: Object.keys(s.claimed),
        burned: s.burned,
        exposes: s.exposes,
        options: s.phase === 'talk' ? s.options : null,
        claims: verify || end ? claimants(s).map((c) => ({ player: c, mission: s.missions[c], voted: Object.keys(s.verdicts[c] ?? {}), result: end ? s.verdicts[c] ?? {} : null })) : null,
        missions: end ? s.missions : null,
        me: {
          isPlayer: s.players.includes(viewer),
          mission: s.missions[viewer] ?? null,
          claimed: !!s.claimed[viewer],
          burned: s.burned[viewer] ?? null,
          used: s.used[viewer] ?? [],
          verdicts: Object.fromEntries(Object.entries(s.verdicts).map(([c, v]) => [c, v[viewer] ?? null])),
        },
        maxExposes: MAX_EXPOSES,
        pts: s.pts,
      };
    },
  };
  return mode;
}
