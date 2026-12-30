/**
 * الكلمة الملعونة — every player has a cursed word that everybody sees except its owner.
 * Players talk (voice) about a topic; when someone says their cursed word, another player reports it
 * and the remaining players confirm (the accused may also admit). Confirmed: reporter +2, target
 * loses a life and draws a new word. Rejected: reporter -1. Survivors get +1 per life at round end.
 * Round: brief → talk ⇄ confirm → roundEnd
 */
import { GameError, addScore, base, baseView, finish, member, need, obj, pauseTimer, phase, resumeTimer, shuffle, target, type Base, type Ctx, type Mode } from '../kit.ts';

interface Report { id: number; by: string; target: string; word: string; votes: Record<string, boolean>; deadline: number }

export interface CursedState extends Base {
  cfg: { secs: number; lives: number };
  pool: string[];
  pi: number;
  topics: string[];
  topic: string;
  words: Record<string, string>;
  lives: Record<string, number>;
  report: Report | null;
  rseq: number;
  cooldown: Record<string, number>;
  log: { id: number; by: string; target: string; word: string; ok: boolean }[];
  pts: Record<string, number>;
}

const BRIEF = 10;
const CONFIRM = 12;
const END = 12;
const COOLDOWN_MS = 8000;

export function createCursedWord(): Mode<CursedState> {
  function nextWord(s: CursedState, avoid: string[]): string {
    for (let i = 0; i < s.pool.length; i++) {
      const w = s.pool[s.pi++ % s.pool.length];
      if (!avoid.includes(w)) return w;
    }
    return s.pool[s.pi++ % s.pool.length];
  }
  function start(s: CursedState, ctx: Ctx) {
    s.round += 1;
    s.topic = s.topics[(s.round - 1) % s.topics.length];
    s.words = {};
    for (const p of s.players) s.words[p] = nextWord(s, Object.values(s.words));
    s.lives = Object.fromEntries(s.players.map((p) => [p, s.cfg.lives]));
    s.report = null;
    s.cooldown = {};
    s.log = [];
    s.pts = {};
    phase(s, 'brief', ctx, BRIEF);
  }
  const voters = (s: CursedState, r: Report) => s.players.filter((p) => p !== r.by && p !== r.target);
  function resolve(s: CursedState, ctx: Ctx, admitted = false) {
    const r = s.report!;
    const v = voters(s, r);
    const yes = v.filter((p) => r.votes[p] === true).length;
    const no = v.filter((p) => r.votes[p] === false).length;
    // with nobody to vote (or nobody voting) the report needs the target's admission
    const ok = admitted || (yes > no && yes > 0);
    if (ok) {
      addScore(s, r.by, 2, s.pts);
      s.lives[r.target] = Math.max(0, (s.lives[r.target] ?? 0) - 1);
      s.words[r.target] = s.lives[r.target] > 0 ? nextWord(s, Object.values(s.words)) : s.words[r.target];
    } else {
      addScore(s, r.by, -1, s.pts);
      s.cooldown[`${r.by}>${r.target}`] = ctx.now + COOLDOWN_MS;
    }
    s.log.push({ id: r.id, by: r.by, target: r.target, word: r.word, ok });
    s.report = null;
    // back to talking with the remaining time
    s.phase = 'talk';
    s.seq += 1;
    s.key = `${s.round}.talk.${s.seq}`;
    resumeTimer(s, ctx);
    s.secs = s.cfg.secs;
    const alive = s.players.filter((p) => s.lives[p] > 0);
    if (alive.length <= 1) endRound(s, ctx);
  }
  function endRound(s: CursedState, ctx: Ctx) {
    for (const p of s.players) if (s.lives[p] > 0) addScore(s, p, s.lives[p], s.pts);
    s.report = null;
    phase(s, 'roundEnd', ctx, END);
  }
  const advance = (s: CursedState, ctx: Ctx) => (s.round >= s.total ? finish(s, ctx) : start(s, ctx));

  const mode: Mode<CursedState> = {
    id: 'cursed-word',
    init(input, ctx) {
      const st = input.settings;
      const pool = shuffle(input.content.take('cursed', 200), ctx.rng);
      const topics = input.content.take('topics', Number(st.rounds));
      if (pool.length < input.players.length * 2 || !topics.length) throw new GameError('CONTENT', 'ما في كلمات كافية.');
      const s: CursedState = { ...base('cursed-word', input, Number(st.rounds)), cfg: { secs: Number(st.roundSeconds), lives: Number(st.lives) }, pool, pi: 0, topics, topic: '', words: {}, lives: {}, report: null, rseq: 0, cooldown: {}, log: [], pts: {} };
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
        case 'report': {
          need(s, 'talk');
          const t = target(s, p, pid);
          if ((s.lives[t] ?? 0) <= 0) throw new GameError('INVALID', 'هاد طلع من الجولة.');
          if ((s.cooldown[`${pid}>${t}`] ?? 0) > ctx.now) throw new GameError('INVALID', 'استنى شوي قبل ما تبلّغ عليه مرة ثانية.');
          s.report = { id: ++s.rseq, by: pid, target: t, word: s.words[t], votes: {}, deadline: ctx.now + CONFIRM * 1000 };
          pauseTimer(s, ctx);
          const left = s.paused;
          s.seq += 1;
          s.phase = 'confirm';
          s.key = `${s.round}.confirm.${s.seq}`;
          s.deadline = s.report.deadline;
          s.secs = CONFIRM;
          s.paused = left;
          return;
        }
        case 'confirm': {
          need(s, 'confirm');
          const r = s.report!;
          if (!voters(s, r).includes(pid)) throw new GameError('FORBIDDEN', 'إنت مش من الحكّام بهالبلاغ.');
          const v = obj(p).yes;
          if (typeof v !== 'boolean') throw new GameError('VALIDATION');
          r.votes[pid] = v;
          if (voters(s, r).every((x) => x in r.votes)) resolve(s, ctx);
          return;
        }
        case 'admit': {
          need(s, 'confirm');
          if (pid !== s.report!.target) throw new GameError('FORBIDDEN');
          return resolve(s, ctx, true);
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'brief') phase(s, 'talk', ctx, s.cfg.secs);
      else if (s.phase === 'confirm') resolve(s, ctx);
      else if (s.phase === 'talk') endRound(s, ctx);
      else if (s.phase === 'roundEnd') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'confirm' && s.report && (s.report.by === pid || s.report.target === pid)) {
        // the report is void: nobody gains or loses anything
        s.report = null;
        s.phase = 'talk';
        s.seq += 1;
        s.key = `${s.round}.talk.${s.seq}`;
        resumeTimer(s, ctx);
        s.secs = s.cfg.secs;
      } else if (s.phase === 'confirm' && s.report && voters(s, s.report).every((x) => x in s.report!.votes)) resolve(s, ctx);
    },
    secrets(s) {
      // a cursed word typed in chat would tell its owner
      return s.phase === 'roundEnd' || s.done ? [] : Object.values(s.words);
    },
    view(s, viewer, now) {
      const end = s.phase === 'roundEnd' || s.done;
      const r = s.report;
      return {
        ...baseView(s, now),
        topic: s.topic,
        // everybody sees everybody's word except their own (until the round ends)
        words: Object.fromEntries(s.players.map((p) => [p, p === viewer && !end ? null : s.words[p]])),
        lives: s.lives,
        maxLives: s.cfg.lives,
        report: r ? { by: r.by, target: r.target, word: r.target === viewer ? null : r.word, voters: voters(s, r), votes: Object.keys(r.votes) } : null,
        log: s.log.slice(-8).map((l) => ({ ...l, word: l.target === viewer && !end && l.ok === false ? null : l.word })),
        me: { isPlayer: s.players.includes(viewer), vote: r?.votes[viewer] ?? null },
        pts: s.pts,
        talkLeft: s.phase === 'confirm' ? (s.paused?.left ?? null) : null,
      };
    },
  };
  return mode;
}

