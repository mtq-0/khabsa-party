/**
 * KHABSA audio identity, fully synthesised with Web Audio (original, no downloads, a few KB):
 * oud-like plucks, darbuka doum/tak, riq jingles, maqam-flavoured loops, and a set of UI/game sounds.
 * Music and effects have separate gains; voice chat never goes through here.
 */
import { prefs } from '../lib/prefs.ts';

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, noiseBuf: AudioBuffer;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.connect(master);
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  return ctx;
}

function applyVolumes() {
  if (!ctx) return;
  const p = prefs.get();
  musicBus.gain.setTargetAtTime(p.music * 0.32, ctx.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(p.sfx * 0.7, ctx.currentTime, 0.02);
}
prefs.subscribe(applyVolumes);

/** Browsers start audio suspended until a user gesture (iOS especially). */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state !== 'running') c.resume().catch(() => {});
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlockAudio, { passive: true });

// ------------------------------------------------------------------ instruments

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function env(g: GainNode, t: number, a: number, peak: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + decay);
}

function pluck(dest: AudioNode, midi: number, t: number, dur = 0.4, vol = 0.3, bright = 2400) {
  const c = ctx!;
  const o1 = c.createOscillator();
  const o2 = c.createOscillator();
  o1.type = 'sawtooth';
  o2.type = 'triangle';
  o1.frequency.value = hz(midi);
  o2.frequency.value = hz(midi) * 1.002;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(bright, t);
  f.frequency.exponentialRampToValueAtTime(400, t + dur);
  f.Q.value = 3;
  const g = c.createGain();
  env(g, t, 0.004, vol, dur);
  o1.connect(f);
  o2.connect(f);
  f.connect(g).connect(dest);
  o1.start(t);
  o2.start(t);
  o1.stop(t + dur + 0.05);
  o2.stop(t + dur + 0.05);
}

function tone(dest: AudioNode, freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'sine', slideTo?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = c.createGain();
  env(g, t, 0.005, vol, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dest: AudioNode, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1) {
  const c = ctx!;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  env(g, t, 0.002, vol, dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}

const doum = (d: AudioNode, t: number, v = 0.6) => tone(d, 110, t, 0.28, v, 'sine', 48);
const tak = (d: AudioNode, t: number, v = 0.25) => {
  noise(d, t, 0.06, v, 'bandpass', 3200, 1.4);
  tone(d, 520, t, 0.04, v * 0.4, 'triangle', 300);
};
const riq = (d: AudioNode, t: number, v = 0.08) => noise(d, t, 0.09, v, 'highpass', 7000);

// ------------------------------------------------------------------ sound effects

export type Sfx =
  | 'tap' | 'back' | 'pop' | 'whoosh' | 'tick' | 'tock' | 'beep' | 'go' | 'coin' | 'good' | 'bad' | 'reveal' | 'stamp'
  | 'vote' | 'drumroll' | 'join' | 'leave' | 'achievement' | 'boing' | 'type' | 'win' | 'lose' | 'buzz' | 'flip';

let lastPlay: Record<string, number> = {};

export function sfx(name: Sfx) {
  const c = ensure();
  if (!c || c.state !== 'running' || prefs.get().sfx <= 0) return;
  const now = c.currentTime;
  // the same sound twice within 40ms is one sound
  if (now - (lastPlay[name] ?? 0) < 0.04) return;
  lastPlay[name] = now;
  const d = sfxBus;
  const t = now + 0.005;
  switch (name) {
    case 'tap':
      return pluck(d, 79, t, 0.12, 0.25, 4000);
    case 'back':
      return pluck(d, 72, t, 0.12, 0.22, 2500);
    case 'type':
      return tone(d, 1800, t, 0.02, 0.05, 'square');
    case 'pop':
      return tone(d, 380, t, 0.12, 0.35, 'sine', 900);
    case 'boing':
      return tone(d, 180, t, 0.35, 0.35, 'triangle', 520);
    case 'whoosh':
      noise(d, t, 0.35, 0.18, 'bandpass', 900, 0.8);
      return noise(d, t + 0.05, 0.3, 0.12, 'bandpass', 2200, 0.8);
    case 'flip':
      noise(d, t, 0.08, 0.2, 'bandpass', 2500, 2);
      return tone(d, 600, t, 0.08, 0.12, 'triangle', 1200);
    case 'tick':
      return tone(d, 1500, t, 0.03, 0.12, 'square');
    case 'tock':
      return tone(d, 900, t, 0.04, 0.12, 'square');
    case 'beep':
      return tone(d, 880, t, 0.14, 0.3, 'triangle');
    case 'go':
      tone(d, 1320, t, 0.3, 0.32, 'triangle');
      return tone(d, 660, t, 0.3, 0.22, 'square');
    case 'coin':
      tone(d, 988, t, 0.08, 0.25, 'square');
      return tone(d, 1319, t + 0.07, 0.25, 0.25, 'square');
    case 'good':
      [72, 76, 79, 84].forEach((n, i) => pluck(d, n, t + i * 0.07, 0.35, 0.28, 5000));
      return;
    case 'bad':
      tone(d, 330, t, 0.25, 0.3, 'sawtooth', 220);
      return tone(d, 247, t + 0.18, 0.35, 0.3, 'sawtooth', 160);
    case 'buzz':
      return tone(d, 140, t, 0.45, 0.35, 'sawtooth', 120);
    case 'stamp':
      doum(d, t, 0.9);
      return noise(d, t, 0.12, 0.3, 'lowpass', 900);
    case 'vote':
      return pluck(d, 84, t, 0.15, 0.25, 6000);
    case 'drumroll':
      for (let i = 0; i < 22; i++) tak(d, t + i * 0.055, 0.08 + i * 0.008);
      return doum(d, t + 22 * 0.055, 0.9);
    case 'reveal':
      doum(d, t, 0.9);
      noise(d, t, 1.2, 0.18, 'highpass', 5000);
      [62, 66, 69, 74].forEach((n) => pluck(d, n, t, 1.1, 0.16, 3000));
      return;
    case 'join':
      pluck(d, 76, t, 0.2, 0.22);
      return pluck(d, 83, t + 0.09, 0.3, 0.22);
    case 'leave':
      pluck(d, 76, t, 0.2, 0.2);
      return pluck(d, 69, t + 0.09, 0.3, 0.2);
    case 'achievement':
      [79, 83, 86, 91, 95].forEach((n, i) => tone(d, hz(n), t + i * 0.06, 0.5, 0.16, 'triangle'));
      return noise(d, t + 0.3, 0.8, 0.06, 'highpass', 8000);
    case 'win': {
      // little zaffeh fanfare
      const mel = [67, 71, 74, 79, 78, 79, 83];
      mel.forEach((n, i) => pluck(d, n, t + i * 0.11, 0.4, 0.3, 4500));
      [0, 0.22, 0.44, 0.55, 0.66].forEach((x, i) => (i % 2 ? tak(d, t + x) : doum(d, t + x)));
      return noise(d, t + 0.77, 1.2, 0.1, 'highpass', 6000);
    }
    case 'lose':
      [67, 66, 65, 64].forEach((n, i) => pluck(d, n, t + i * 0.22, 0.4, 0.25, 1500));
      return tone(d, hz(52), t + 0.9, 0.8, 0.25, 'triangle');
  }
}

// ------------------------------------------------------------------ music (look-ahead sequencer)

export type Track = 'menu' | 'lobby' | 'suspense' | 'think' | 'party' | null;

interface Song {
  bpm: number;
  /** 16th-note steps per bar */
  bars: number;
  root: number;
  /** scale semitones */
  scale: number[];
  /** melody: [step, degree, length in steps] per bar index (cycled) */
  melody: [number, number, number][][];
  bass: [number, number][];
  /** D = doum, T = tak, r = riq, . = rest (16 chars) */
  drums: string;
  pad?: number[];
  pluckBright?: number;
}

// maqams without quarter tones so they sit with western instruments: ajam (major), hijaz, nahawand
const AJAM = [0, 2, 4, 5, 7, 9, 11];
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const NAHAWAND = [0, 2, 3, 5, 7, 8, 11];

const SONGS: Record<Exclude<Track, null>, Song> = {
  menu: {
    bpm: 112,
    bars: 4,
    root: 62,
    scale: AJAM,
    melody: [
      [[0, 4, 2], [2, 5, 2], [4, 4, 1], [5, 3, 1], [6, 2, 2], [10, 0, 2], [12, 2, 4]],
      [[0, 4, 2], [2, 5, 2], [4, 7, 2], [8, 6, 1], [9, 5, 1], [10, 4, 2], [12, 5, 4]],
      [[0, 7, 2], [2, 6, 1], [3, 5, 1], [4, 4, 2], [6, 3, 2], [8, 2, 2], [10, 3, 1], [11, 2, 1], [12, 1, 4]],
      [[0, 2, 2], [2, 4, 2], [4, 3, 1], [5, 2, 1], [6, 1, 2], [8, 0, 6]],
    ],
    bass: [[0, 0], [6, 0], [8, 4], [12, 3]],
    drums: 'D.rT..TrD.T.T.rr',
  },
  lobby: {
    bpm: 96,
    bars: 4,
    root: 60,
    scale: AJAM,
    melody: [
      [[0, 2, 3], [4, 4, 3], [8, 5, 2], [12, 4, 4]],
      [[0, 2, 3], [4, 1, 3], [8, 0, 6]],
      [[0, 4, 2], [3, 5, 1], [4, 6, 3], [8, 7, 4], [12, 6, 2], [14, 5, 2]],
      [[0, 4, 4], [8, 2, 6]],
    ],
    bass: [[0, 0], [8, 4]],
    drums: 'D...T...D.r.T...',
    pad: [0, 4],
    pluckBright: 1800,
  },
  suspense: {
    bpm: 84,
    bars: 2,
    root: 57,
    scale: HIJAZ,
    melody: [
      [[0, 0, 2], [4, 1, 2], [8, 2, 2], [12, 1, 2]],
      [[0, 0, 2], [4, 1, 2], [8, 4, 4], [14, 2, 2]],
    ],
    bass: [[0, 0], [8, 0]],
    drums: 'D.....r.....T...',
    pad: [0, 3],
    pluckBright: 1100,
  },
  think: {
    bpm: 100,
    bars: 2,
    root: 64,
    scale: NAHAWAND,
    melody: [
      [[0, 4, 1], [2, 2, 1], [4, 4, 1], [6, 2, 1], [8, 5, 2], [12, 4, 2]],
      [[0, 3, 1], [2, 1, 1], [4, 3, 1], [6, 1, 1], [8, 2, 4]],
    ],
    bass: [[0, 0], [4, 4], [8, 0], [12, 4]],
    drums: 'r.r.T.r.r.r.T.r.',
    pluckBright: 1600,
  },
  party: {
    bpm: 124,
    bars: 2,
    root: 62,
    scale: HIJAZ,
    melody: [
      [[0, 0, 1], [1, 1, 1], [2, 2, 2], [4, 3, 1], [5, 2, 1], [6, 1, 2], [8, 4, 2], [10, 3, 1], [11, 2, 1], [12, 1, 2], [14, 0, 2]],
      [[0, 4, 1], [1, 5, 1], [2, 4, 2], [4, 3, 2], [6, 2, 2], [8, 1, 1], [9, 2, 1], [10, 1, 2], [12, 0, 4]],
    ],
    bass: [[0, 0], [3, 0], [6, 4], [8, 0], [11, 0], [14, 4]],
    drums: 'D.TTD.T.D.TTD.TT',
  },
};

let current: Track = null;
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;
let nextTime = 0;

const note = (s: Song, degree: number) => s.root + s.scale[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);

function scheduleStep(s: Song, st: number, t: number) {
  const bar = Math.floor(st / 16) % s.bars;
  const i = st % 16;
  const stepDur = 60 / s.bpm / 4;
  const d = musicBus;
  const ch = s.drums[i];
  if (ch === 'D') doum(d, t, 0.5);
  else if (ch === 'T') tak(d, t, 0.2);
  else if (ch === 'r') riq(d, t, 0.05);
  for (const [at, deg, len] of s.melody[bar % s.melody.length]) if (at === i) pluck(d, note(s, deg) + 12, t, len * stepDur * 1.4, 0.18, s.pluckBright ?? 2600);
  for (const [at, deg] of s.bass) if (at === i) tone(d, hz(note(s, deg) - 12), t, stepDur * 3, 0.22, 'triangle');
  if (s.pad && i === 0) for (const deg of s.pad) tone(d, hz(note(s, deg)), t, stepDur * 15, 0.04, 'triangle');
}

export function music(track: Track) {
  if (track === current) return;
  current = track;
  if (timer) clearInterval(timer);
  timer = null;
  if (!track) return;
  const c = ensure();
  if (!c) return;
  const s = SONGS[track];
  step = 0;
  nextTime = c.currentTime + 0.1;
  timer = setInterval(() => {
    if (c.state !== 'running' || prefs.get().music <= 0 || document.hidden) {
      nextTime = c.currentTime + 0.1;
      return;
    }
    const stepDur = 60 / s.bpm / 4;
    while (nextTime < c.currentTime + 0.18) {
      scheduleStep(s, step, nextTime);
      nextTime += stepDur;
      step += 1;
    }
  }, 50);
}
