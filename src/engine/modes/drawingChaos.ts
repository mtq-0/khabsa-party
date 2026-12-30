/**
 * خربط الرسمة — drawing telephone. Every player starts a chain with a sentence; chains rotate:
 * draw the sentence → describe the drawing → draw the description... All steps run simultaneously.
 * Then every chain is revealed from start to end, and players vote for the best drawing and caption.
 * Flow: step0(write) → step1(draw) → step2(write) → ... → show (chain by chain) → vote → finished
 */
import type { Stroke } from '../../shared/protocol.ts';
import { cleanText, matchGuess, maskProfanity, normalize } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, member, need, obj, phase, shuffle, stat, str, type Base, type Ctx, type Mode } from '../kit.ts';
import { parseDrawing } from '../strokes.ts';

interface Entry { by: string; kind: 'text' | 'draw'; text?: string; blob?: string; missing?: boolean }

export interface ChaosState extends Base {
  cfg: { write: number; draw: number };
  order: string[];
  steps: number;
  step: number;
  chains: Entry[][];
  prompts: string[];
  blobs: Record<string, Stroke[]>;
  bseq: number;
  /** chain index currently revealed (show phase) */
  showing: number;
  votesDraw: Record<string, string>;
  votesText: Record<string, string>;
  pts: Record<string, number>;
}

const SHOW_PER_ENTRY = 5;
const VOTE = 40;
const GRACE = 2;

export function createDrawingChaos(): Mode<ChaosState> {
  const kindOf = (step: number) => (step % 2 === 0 ? 'text' : 'draw');
  /** chain handled by player index i at step k */
  const chainFor = (s: ChaosState, i: number, k: number) => (i - k + s.order.length * 10) % s.order.length;
  const myChain = (s: ChaosState, pid: string) => {
    const i = s.order.indexOf(pid);
    return i < 0 ? -1 : chainFor(s, i, s.step);
  };
  function startStep(s: ChaosState, ctx: Ctx) {
    s.round = s.step + 1;
    phase(s, `step`, ctx, (kindOf(s.step) === 'text' ? s.cfg.write : s.cfg.draw) + GRACE);
  }
  function fillMissing(s: ChaosState) {
    for (let i = 0; i < s.order.length; i++) {
      const c = chainFor(s, i, s.step);
      const chain = s.chains[c];
      if (chain.length > s.step) continue;
      const by = s.order[i];
      if (kindOf(s.step) === 'text') {
        const prev = chain[s.step - 1];
        // nothing written: for the first step use a ready prompt, later keep the chain going with "؟؟؟"
        chain.push({ by, kind: 'text', text: s.step === 0 ? s.prompts[c % s.prompts.length] : prev?.kind === 'text' ? prev.text : '؟؟؟', missing: true });
      } else {
        const id = `b${s.round}x${++s.bseq}`;
        s.blobs[id] = [];
        chain.push({ by, kind: 'draw', blob: id, missing: true });
      }
    }
  }
  function endStep(s: ChaosState, ctx: Ctx) {
    fillMissing(s);
    s.step += 1;
    if (s.step < s.steps) return startStep(s, ctx);
    s.showing = 0;
    phase(s, 'show', ctx, s.steps * SHOW_PER_ENTRY);
  }
  const allIn = (s: ChaosState) => s.order.every((p, i) => !s.players.includes(p) || s.chains[chainFor(s, i, s.step)].length > s.step);
  function score(s: ChaosState, ctx: Ctx) {
    for (const [v, key] of Object.entries(s.votesDraw)) {
      const [c, k] = key.split('.').map(Number);
      const e = s.chains[c]?.[k];
      if (e && e.by !== v) {
        addScore(s, e.by, 1, s.pts);
        stat(s, e.by, 'artVotes');
      }
    }
    for (const [v, key] of Object.entries(s.votesText)) {
      const [c, k] = key.split('.').map(Number);
      const e = s.chains[c]?.[k];
      if (e && e.by !== v) addScore(s, e.by, 1, s.pts);
    }
    // a chain that survived the telephone: +2 for everyone in it
    const intact: number[] = [];
    s.chains.forEach((chain, c) => {
      const first = chain[0]?.text ?? '';
      const lastText = [...chain].reverse().find((e) => e.kind === 'text' && !e.missing);
      if (chain.length > 2 && lastText && lastText !== chain[0] && survived(first, lastText.text ?? '')) {
        intact.push(c);
        for (const by of new Set(chain.map((e) => e.by))) addScore(s, by, 2, s.pts);
      }
    });
    const art = Object.entries(s.pts).sort((a, b) => b[1] - a[1])[0];
    finish(s, ctx, { awards: art ? [{ playerId: art[0], title: 'فنان الخبصة' }] : [] });
  }
  const mode: Mode<ChaosState> = {
    id: 'drawing-chaos',
    init(input, ctx) {
      const st = input.settings;
      const order = shuffle(input.players.map((p) => p.id), ctx.rng);
      const prompts = input.content.take('chaos', order.length * 2);
      if (!prompts.length) throw new GameError('CONTENT');
      const steps = Math.max(2, Math.min(Number(st.steps), order.length));
      const s: ChaosState = {
        ...base('drawing-chaos', input, steps),
        cfg: { write: Number(st.writeSeconds), draw: Number(st.drawSeconds) },
        order,
        steps,
        step: 0,
        chains: order.map(() => []),
        prompts,
        blobs: {},
        bseq: 0,
        showing: 0,
        votesDraw: {},
        votesText: {},
        pts: {},
      };
      startStep(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      switch (type) {
        case 'text': {
          need(s, 'step');
          if (kindOf(s.step) !== 'text') throw new GameError('INVALID', 'هلأ دور الرسم.');
          const c = myChain(s, pid);
          if (s.chains[c].length > s.step) throw new GameError('INVALID', 'سلّمت خلص.');
          const text = maskProfanity(cleanText(str(p, 'text', 90), 70));
          if (!text) throw new GameError('VALIDATION', 'اكتب إشي.');
          s.chains[c].push({ by: pid, kind: 'text', text });
          if (allIn(s)) endStep(s, ctx);
          return;
        }
        case 'drawing': {
          need(s, 'step');
          if (kindOf(s.step) !== 'draw') throw new GameError('INVALID', 'هلأ دور الكتابة.');
          const c = myChain(s, pid);
          if (s.chains[c].length > s.step) throw new GameError('INVALID', 'سلّمت خلص.');
          const strokes = parseDrawing(obj(p).strokes, 300, 12000);
          const id = `b${s.round}x${++s.bseq}`;
          s.blobs[id] = strokes;
          s.chains[c].push({ by: pid, kind: 'draw', blob: id, ...(strokes.length ? {} : { missing: true }) });
          if (allIn(s)) endStep(s, ctx);
          return;
        }
        case 'next':
          need(s, 'show');
          if (pid !== s.order[s.showing]) throw new GameError('FORBIDDEN', 'صاحب السلسلة بس بيقلب.');
          return mode.tick(s, ctx);
        case 'vote': {
          need(s, 'vote');
          const key = str(p, 'entry', 12);
          const kind = obj(p).kind === 'draw' ? 'draw' : 'text';
          const [c, k] = key.split('.').map(Number);
          const e = s.chains[c]?.[k];
          if (!e || e.kind !== kind || e.missing || (kind === 'text' && k === 0)) throw new GameError('VALIDATION');
          if (e.by === pid) throw new GameError('INVALID', 'ما بتقدر تصوّت لحالك.');
          (kind === 'draw' ? s.votesDraw : s.votesText)[pid] = key;
          if (s.players.every((x) => s.votesDraw[x] && s.votesText[x])) score(s, ctx);
          return;
        }
        default:
          throw new GameError('INVALID');
      }
    },
    tick(s, ctx) {
      if (s.phase === 'step') endStep(s, ctx);
      else if (s.phase === 'show') {
        s.showing += 1;
        if (s.showing < s.chains.length) phase(s, 'show', ctx, s.steps * SHOW_PER_ENTRY);
        else phase(s, 'vote', ctx, VOTE);
      } else if (s.phase === 'vote') score(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'step' && allIn(s)) endStep(s, ctx);
      else if (s.phase === 'vote' && s.players.every((x) => s.votesDraw[x] && s.votesText[x])) score(s, ctx);
    },
    blob(s, viewer, id) {
      const data = s.blobs[id];
      if (!data) return null;
      if (s.phase === 'step') {
        // during the steps you may only fetch the drawing you are describing right now
        const c = myChain(s, viewer);
        const prev = c >= 0 ? s.chains[c][s.step - 1] : null;
        return prev?.blob === id ? data : null;
      }
      return data;
    },
    view(s, viewer, now) {
      const c = myChain(s, viewer);
      const steps = s.phase === 'step';
      const prev = steps && c >= 0 && s.step > 0 ? s.chains[c][s.step - 1] : null;
      const visibleChains = s.phase === 'show' ? s.chains.slice(0, s.showing + 1) : s.phase === 'vote' || s.done ? s.chains : [];
      return {
        ...baseView(s, now),
        order: s.order,
        step: s.step,
        steps: s.steps,
        kind: steps ? kindOf(s.step) : null,
        submitted: steps ? s.order.filter((p, i) => s.chains[chainFor(s, i, s.step)].length > s.step) : [],
        showing: s.showing,
        chains: visibleChains.map((ch, i) => ({ owner: s.order[i], entries: ch.map((e) => ({ by: e.by, kind: e.kind, text: e.text ?? null, blob: e.blob ?? null, missing: !!e.missing })) })),
        me: {
          isPlayer: s.players.includes(viewer),
          done: steps && c >= 0 ? s.chains[c].length > s.step : false,
          prev: prev ? { kind: prev.kind, text: prev.text ?? null, blob: prev.blob ?? null } : null,
          suggestion: steps && s.step === 0 && c >= 0 ? s.prompts[c % s.prompts.length] : null,
          voteDraw: s.votesDraw[viewer] ?? null,
          voteText: s.votesText[viewer] ?? null,
        },
        pts: s.pts,
      };
    },
  };
  return mode;
}

/** The last description still says (more or less) what the first sentence said. */
export function survived(first: string, last: string): boolean {
  if (matchGuess(last, [first]) !== 'miss') return true;
  const a = new Set(normalize(first).split(' ').filter((w) => w.length > 2));
  const b = normalize(last).split(' ').filter((w) => w.length > 2);
  if (!a.size || !b.length) return false;
  const common = b.filter((w) => a.has(w)).length;
  return common / a.size >= 0.6;
}

