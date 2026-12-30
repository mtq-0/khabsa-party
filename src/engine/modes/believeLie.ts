/**
 * كذبة وصدّقوها — players write convincing fake answers to a strange question; all lies are mixed with
 * the truth; everyone picks what they believe. Truth +2, each player fooled by your lie +1.
 * Round: write → pick → reveal
 */
import { answerKey, cleanText, matchGuess, maskProfanity } from '../../shared/text.ts';
import { GameError, addScore, base, baseView, finish, member, need, phase, pickN, shuffle, stat, str, type Base, type Ctx, type Mode } from '../kit.ts';
import type { FactItem } from '../content.ts';

interface Option { id: string; text: string; authors: string[]; truth: boolean }

export interface LieState extends Base {
  cfg: { write: number; pick: number };
  facts: FactItem[];
  fact: FactItem | null;
  lies: Record<string, string>;
  options: Option[];
  picks: Record<string, string>;
  pts: Record<string, number>;
}

const REVEAL = 14;
const HOUSE_LIES = ['ما حدا بيعرف', 'سبعة', 'عشان البرد', 'جدة أبو صطيف', 'الصين', 'كاسة شاي'];

export function createBelieveLie(): Mode<LieState> {
  function start(s: LieState, ctx: Ctx) {
    s.round += 1;
    s.fact = s.facts[s.round - 1];
    s.lies = {};
    s.options = [];
    s.picks = {};
    s.pts = {};
    phase(s, 'write', ctx, s.cfg.write);
  }
  function toPick(s: LieState, ctx: Ctx) {
    const f = s.fact!;
    const groups = new Map<string, Option>();
    let n = 0;
    for (const p of s.players) {
      const lie = s.lies[p];
      if (!lie) continue;
      const k = answerKey(lie);
      const g = groups.get(k);
      if (g) g.authors.push(p);
      else groups.set(k, { id: `o${++n}`, text: lie, authors: [p], truth: false });
    }
    const opts = [...groups.values()];
    // keep the board interesting with few players: top up with house lies
    const houses = HOUSE_LIES.filter((h) => matchGuess(h, [f.a, ...(f.alt ?? [])]) === 'miss' && !groups.has(answerKey(h)));
    for (const h of pickN(houses, Math.max(0, 3 - opts.length), ctx.rng)) opts.push({ id: `o${++n}`, text: h, authors: [], truth: false });
    opts.push({ id: `o${++n}`, text: f.a, authors: [], truth: true });
    s.options = shuffle(opts, ctx.rng).map((o, i) => ({ ...o, id: `o${i + 1}` }));
    phase(s, 'pick', ctx, s.cfg.pick);
  }
  function reveal(s: LieState, ctx: Ctx) {
    for (const [p, oid] of Object.entries(s.picks)) {
      const o = s.options.find((x) => x.id === oid);
      if (!o) continue;
      if (o.truth) addScore(s, p, 2, s.pts);
      for (const a of o.authors) {
        if (a === p) continue;
        addScore(s, a, 1, s.pts);
        stat(s, a, 'fooled');
      }
    }
    phase(s, 'reveal', ctx, REVEAL);
  }
  const advance = (s: LieState, ctx: Ctx) => {
    if (s.round < s.total) return start(s, ctx);
    const fooled = Object.entries(s.stats).map(([p, m]) => [p, m.fooled ?? 0] as const).sort((a, b) => b[1] - a[1])[0];
    finish(s, ctx, { awards: fooled && fooled[1] > 0 ? [{ playerId: fooled[0], title: `ضحك على ${fooled[1]} ناس` }] : [] });
  };

  const mode: Mode<LieState> = {
    id: 'believe-lie',
    init(input, ctx) {
      const st = input.settings;
      const facts = input.content.take('facts', Number(st.rounds));
      if (!facts.length) throw new GameError('CONTENT', 'ما في أسئلة.');
      const s: LieState = { ...base('believe-lie', input, facts.length), cfg: { write: Number(st.writeSeconds), pick: Number(st.pickSeconds) }, facts, fact: null, lies: {}, options: [], picks: {}, pts: {} };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip' || type === 'host:next') return mode.tick(s, ctx);
      member(s, pid);
      if (type === 'lie') {
        need(s, 'write');
        const text = maskProfanity(cleanText(str(p, 'text', 60), 40));
        if (!text) throw new GameError('VALIDATION', 'اكتب إشي.');
        const f = s.fact!;
        if (matchGuess(text, [f.a, ...(f.alt ?? [])]) !== 'miss') throw new GameError('INVALID', 'هاي قريبة كثير من الحقيقة! اكتب كذبة ثانية.');
        s.lies[pid] = text;
        if (s.players.every((x) => s.lies[x])) toPick(s, ctx);
        return;
      }
      if (type === 'pick') {
        need(s, 'pick');
        const id = str(p, 'option', 8);
        const o = s.options.find((x) => x.id === id);
        if (!o) throw new GameError('VALIDATION');
        if (o.authors.includes(pid)) throw new GameError('INVALID', 'هاي كذبتك إنت!');
        s.picks[pid] = id;
        if (s.players.every((x) => s.picks[x])) reveal(s, ctx);
        return;
      }
      throw new GameError('INVALID');
    },
    tick(s, ctx) {
      if (s.phase === 'write') toPick(s, ctx);
      else if (s.phase === 'pick') reveal(s, ctx);
      else if (s.phase === 'reveal') advance(s, ctx);
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (s.players.length < 2) return finish(s, ctx);
      if (s.phase === 'write' && s.players.every((x) => s.lies[x])) toPick(s, ctx);
      else if (s.phase === 'pick' && s.players.every((x) => s.picks[x])) reveal(s, ctx);
    },
    view(s, viewer, now) {
      const rev = s.phase === 'reveal';
      return {
        ...baseView(s, now),
        question: s.fact?.q ?? '',
        written: Object.keys(s.lies),
        picked: Object.keys(s.picks),
        options: s.phase === 'pick' || rev ? s.options.map((o) => ({ id: o.id, text: o.text, mine: o.authors.includes(viewer), ...(rev ? { truth: o.truth, authors: o.authors, pickers: Object.keys(s.picks).filter((k) => s.picks[k] === o.id) } : {}) })) : null,
        me: { isPlayer: s.players.includes(viewer), lie: s.lies[viewer] ?? null, pick: s.picks[viewer] ?? null },
        reveal: rev ? { answer: s.fact!.a, pts: s.pts } : null,
      };
    },
  };
  return mode;
}
