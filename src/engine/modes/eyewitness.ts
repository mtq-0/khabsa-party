/**
 * شاهد عيان (KHABSA original) — a busy procedurally generated rooftop scene is shown for a few seconds.
 * Then memory questions about it (speed bonus), and finally the scene comes back with ONE thing changed:
 * spot what changed. Scenes are generated per round from the server rng, so no two games are alike.
 * Round: look → (q)×N → change → reveal
 */
import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '../../shared/characters.ts';
import { SCENE_COLORS, SCENE_PROPS, type PropKind, type SceneSpec } from '../../shared/scene.ts';
import { GameError, addScore, base, baseView, finish, int, member, need, phase, pick, pickN, shuffle, stat, type Base, type Ctx, type Mode } from '../kit.ts';

interface Question { q: string; o: string[]; a: number }

export interface EyeState extends Base {
  cfg: { look: number; qn: number };
  scene: SceneSpec | null;
  changed: SceneSpec | null;
  questions: Question[];
  qi: number;
  started: number;
  answers: Record<string, { c: number; ms: number }>;
  log: Record<string, number>;
  pts: Record<string, number>;
}

const Q_SECS = 12;
const CHANGE_SECS = 15;
const REVEAL = 8;
const HATS = [
  ['shmagh', 'شماغ'],
  ['party', 'طرطور حفلة'],
  ['cap', 'كاب'],
  ['chef', 'طاقية شيف'],
  ['fez', 'طربوش'],
  ['crown', 'تاج'],
] as const;
const FACES = [
  ['sunglasses', 'نظارة شمس'],
  ['mustache', 'شوارب'],
  ['glasses', 'نظارة'],
] as const;
const PROP_KINDS: PropKind[] = ['cat', 'balloon', 'pigeon', 'plant', 'tank'];
const SKY_NAMES = { day: 'الظهر', sunset: 'وقت المغرب', night: 'بالليل' } as const;

export function makeScene(rng: () => number): SceneSpec {
  const sky = pick(['day', 'sunset', 'night'] as const, rng);
  const n = 3 + Math.floor(rng() * 3);
  const chars = pickN(CHARACTER_IDS, n, rng);
  const slots = shuffle([10, 26, 42, 58, 74, 90], rng).slice(0, n).sort((a, b) => a - b);
  const people = chars.map((c, i) => ({ c, col: Math.floor(rng() * SCENE_COLORS.length), hat: rng() < 0.6 ? pick(HATS, rng)[0] : null, face: rng() < 0.4 ? pick(FACES, rng)[0] : null, x: slots[i] }));
  const props: SceneSpec['props'] = [];
  for (const k of pickN(PROP_KINDS, 3, rng)) {
    const count = 1 + Math.floor(rng() * 4);
    for (let i = 0; i < count; i++) props.push({ k, x: 6 + rng() * 88, y: k === 'balloon' || k === 'pigeon' ? 8 + rng() * 25 : 40 + rng() * 12, ...(k === 'balloon' ? { col: Math.floor(rng() * SCENE_COLORS.length) } : {}) });
  }
  if (sky === 'night') for (let i = 0; i < 2 + Math.floor(rng() * 4); i++) props.push({ k: 'star', x: 5 + rng() * 90, y: 3 + rng() * 18 });
  return { sky, people, props, dishes: Math.floor(rng() * 4) };
}

const name = (c: CharacterId) => CHARACTERS[c].name;
const count = (s: SceneSpec, k: PropKind) => s.props.filter((p) => p.k === k).length;

function numberOptions(v: number, rng: () => number): { o: string[]; a: number } {
  const set = new Set([v]);
  while (set.size < 4) set.add(Math.max(0, v + Math.floor(rng() * 7) - 3));
  const o = shuffle([...set], rng);
  return { o: o.map(String), a: o.indexOf(v) };
}

export function makeQuestions(s: SceneSpec, n: number, rng: () => number): Question[] {
  const gens: (() => Question | null)[] = [
    () => {
      const k = pick([...new Set(s.props.filter((p) => p.k !== 'star').map((p) => p.k))], rng);
      if (!k) return null;
      const { o, a } = numberOptions(count(s, k), rng);
      return { q: `كم ${SCENE_PROPS[k].many} كان في؟`, o, a };
    },
    () => {
      const p = pick(s.people, rng);
      const opts = shuffle([...new Set([p.col, ...shuffle(SCENE_COLORS.map((_, i) => i), rng)])].slice(0, 4), rng);
      return { q: `شو كان لون ${name(p.c)}؟`, o: opts.map((i) => SCENE_COLORS[i].name), a: opts.indexOf(p.col) };
    },
    () => {
      const absent = pick(CHARACTER_IDS.filter((c) => !s.people.some((p) => p.c === c)), rng);
      const present = pickN(s.people.map((p) => p.c), 3, rng);
      const o = shuffle([absent, ...present], rng);
      return { q: 'مين اللي ما كان موجود بالرسمة؟', o: o.map(name), a: o.indexOf(absent) };
    },
    () => {
      const withHat = s.people.filter((p) => p.hat);
      if (!withHat.length) return null;
      const p = pick(withHat, rng);
      const hat = HATS.find((h) => h[0] === p.hat)!;
      const o = shuffle([hat, ...pickN(HATS.filter((h) => h[0] !== p.hat), 3, rng)], rng);
      return { q: `شو كان لابس ${name(p.c)} على راسه؟`, o: o.map((h) => h[1]), a: o.indexOf(hat) };
    },
    () => {
      const o = shuffle(['day', 'sunset', 'night'] as const, rng);
      return { q: 'إمتى كانت الرسمة؟', o: o.map((k) => SKY_NAMES[k]), a: o.indexOf(s.sky) };
    },
    () => {
      const withFace = s.people.filter((p) => p.face);
      if (!withFace.length) return null;
      const p = pick(withFace, rng);
      const others = pickN(s.people.filter((x) => !x.face), 3, rng);
      if (others.length < 2) return null;
      const o = shuffle([p, ...others], rng);
      return { q: `مين كان لابس ${FACES.find((f) => f[0] === p.face)![1]}؟`, o: o.map((x) => name(x.c)), a: o.indexOf(p) };
    },
    () => {
      const { o, a } = numberOptions(s.people.length, rng);
      return { q: 'كم شخصية كانت بالرسمة؟', o, a };
    },
  ];
  const out: Question[] = [];
  const order = shuffle(gens, rng);
  for (const g of order) {
    if (out.length >= n) break;
    const q = g();
    if (q && q.o.length === 4 && new Set(q.o).size === 4) out.push(q);
  }
  return out;
}

/** The same scene with exactly one thing changed, plus the question "what changed?" */
export function makeChange(s: SceneSpec, rng: () => number): { scene: SceneSpec; q: Question } {
  const c: SceneSpec = structuredClone(s);
  const kinds = shuffle(['recolor', 'hat', 'swap', 'prop'] as const, rng);
  const descr: string[] = [];
  let truth = '';
  for (const k of kinds) {
    if (k === 'recolor') {
      const p = pick(c.people, rng);
      p.col = (p.col + 1 + Math.floor(rng() * (SCENE_COLORS.length - 1))) % SCENE_COLORS.length;
      truth = `${name(p.c)} غيّر لونه`;
    } else if (k === 'hat') {
      const p = pick(c.people, rng);
      p.hat = p.hat ? null : pick(HATS, rng)[0];
      truth = p.hat ? `${name(p.c)} لبس إشي على راسه` : `${name(p.c)} شال اللي على راسه`;
    } else if (k === 'swap') {
      const i = Math.floor(rng() * c.people.length);
      const was = c.people[i].c;
      const nw = pick(CHARACTER_IDS.filter((x) => !c.people.some((p) => p.c === x)), rng);
      c.people[i] = { ...c.people[i], c: nw };
      truth = `${name(nw)} أخذ مكان ${name(was)}`;
    } else {
      const k2 = pick([...new Set(c.props.filter((p) => p.k !== 'star').map((p) => p.k))], rng);
      if (!k2) continue;
      if (rng() < 0.5 || count(c, k2) === 1) {
        c.props.push({ ...c.props.find((p) => p.k === k2)!, x: 6 + rng() * 88 });
        truth = `صار في ${SCENE_PROPS[k2].one} زيادة`;
      } else {
        c.props.splice(c.props.findIndex((p) => p.k === k2), 1);
        truth = `اختفى ${SCENE_PROPS[k2].one}`;
      }
    }
    break;
  }
  // decoys describe plausible changes that did NOT happen
  const p0 = pick(s.people, rng);
  const pool = [
    `${name(p0.c)} غيّر لونه`,
    `صار في ${SCENE_PROPS[pick(PROP_KINDS, rng)].one} زيادة`,
    `اختفى ${SCENE_PROPS[pick(PROP_KINDS, rng)].one}`,
    `${name(pick(s.people, rng).c)} لبس إشي على راسه`,
    'السما غيّرت لونها',
    `${name(pick(s.people, rng).c)} غيّر مكانه`,
  ].filter((d) => d !== truth);
  for (const d of shuffle([...new Set(pool)], rng)) if (descr.length < 3) descr.push(d);
  const o = shuffle([truth, ...descr], rng);
  return { scene: c, q: { q: 'شو اللي تغيّر؟', o, a: o.indexOf(truth) } };
}

export function createEyewitness(): Mode<EyeState> {
  function start(s: EyeState, ctx: Ctx) {
    s.round += 1;
    s.scene = makeScene(ctx.rng);
    s.questions = makeQuestions(s.scene, s.cfg.qn, ctx.rng);
    const ch = makeChange(s.scene, ctx.rng);
    s.changed = ch.scene;
    s.questions.push(ch.q);
    s.qi = -1;
    s.pts = {};
    phase(s, 'look', ctx, s.cfg.look);
  }
  function ask(s: EyeState, ctx: Ctx) {
    s.qi += 1;
    s.answers = {};
    s.started = ctx.now;
    const last = s.qi === s.questions.length - 1;
    phase(s, last ? 'change' : 'q', ctx, last ? CHANGE_SECS : Q_SECS);
  }
  function close(s: EyeState, ctx: Ctx) {
    const q = s.questions[s.qi];
    const total = (s.phase === 'change' ? CHANGE_SECS : Q_SECS) * 1000;
    for (const [p, a] of Object.entries(s.answers)) {
      if (a.c === q.a) {
        addScore(s, p, 100 + Math.round(50 * Math.max(0, 1 - a.ms / total)), s.pts);
        stat(s, p, 'eyeCorrect');
      }
    }
    s.log = Object.fromEntries(Object.entries(s.answers).map(([k, v]) => [k, v.c]));
    phase(s, 'answer', ctx, 4);
  }
  const mode: Mode<EyeState> = {
    id: 'eyewitness',
    init(input, ctx) {
      const st = input.settings;
      const s: EyeState = { ...base('eyewitness', input, Number(st.rounds)), cfg: { look: Number(st.lookSeconds), qn: Number(st.questions) }, scene: null, changed: null, questions: [], qi: -1, started: 0, answers: {}, log: {}, pts: {} };
      start(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      if (type !== 'answer') throw new GameError('INVALID');
      need(s, 'q', 'change');
      if (s.answers[pid]) throw new GameError('INVALID', 'جاوبت قبل.');
      s.answers[pid] = { c: int(p, 'choice', 0, 3), ms: ctx.now - s.started };
      if (s.players.every((x) => s.answers[x])) close(s, ctx);
    },
    tick(s, ctx) {
      if (s.phase === 'look') ask(s, ctx);
      else if (s.phase === 'q' || s.phase === 'change') close(s, ctx);
      else if (s.phase === 'answer') {
        if (s.qi < s.questions.length - 1) ask(s, ctx);
        else phase(s, 'reveal', ctx, REVEAL);
      } else if (s.phase === 'reveal') (s.round >= s.total ? finish(s, ctx) : start(s, ctx));
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (!s.players.length) return finish(s, ctx);
      if ((s.phase === 'q' || s.phase === 'change') && s.players.every((x) => s.answers[x])) close(s, ctx);
    },
    view(s, viewer, now) {
      const q = s.qi >= 0 ? s.questions[s.qi] : null;
      return {
        ...baseView(s, now),
        // the scene is only on the wire while it may be looked at
        scene: s.phase === 'look' || s.phase === 'reveal' ? s.scene : s.phase === 'change' ? s.changed : null,
        original: s.phase === 'reveal' ? s.scene : null,
        changed: s.phase === 'reveal' ? s.changed : null,
        qi: s.qi,
        qn: s.questions.length,
        question: q && ['q', 'change', 'answer'].includes(s.phase) ? { q: q.q, o: q.o } : null,
        correct: s.phase === 'answer' && q ? q.a : null,
        choices: s.phase === 'answer' ? s.log : null,
        answered: Object.keys(s.answers),
        me: { isPlayer: s.players.includes(viewer), choice: s.answers[viewer]?.c ?? null },
        pts: s.pts,
      };
    },
  };
  return mode;
}
