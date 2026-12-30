/**
 * Rooftop scenes drawn from a spec: used by شاهد عيان (procedural memory scenes) and by
 * اضحكني إذا بتقدر (hand-composed funny situations).
 */
import { memo } from 'react';
import { SCENE_COLORS, type PropKind, type SceneSpec } from '../../shared/scene.ts';
import type { Expression } from '../../shared/characters.ts';
import { Character } from './Character.tsx';

const INK = '#1A1423';

function Prop({ k, x, y, col }: { k: PropKind; x: number; y: number; col?: number }) {
  const X = x * 8;
  const Y = y * 5;
  const S = 1.7;
  switch (k) {
    case 'cat':
      return (
        <g transform={`translate(${X} ${Y}) scale(${S})`}>
          <path d="M-16 20 C-18 4 -12 -4 -10 -12 L-6 -4 L6 -4 L10 -12 C12 -4 18 4 16 20 Z" fill="#333044" stroke={INK} strokeWidth={3} />
          <circle cx={-4} cy={2} r={2.4} fill="#FFD23F" />
          <circle cx={5} cy={2} r={2.4} fill="#FFD23F" />
          <path d="M16 16 C28 14 28 0 22 -2" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        </g>
      );
    case 'balloon':
      return (
        <g transform={`translate(${X} ${Y}) scale(${S})`}>
          <path d="M0 22 q4 14 -2 30" stroke={INK} strokeWidth={2} fill="none" />
          <ellipse cx={0} cy={0} rx={14} ry={18} fill={SCENE_COLORS[col ?? 0].hex} stroke={INK} strokeWidth={3} />
          <path d="M-3 18 h6 l-3 5 z" fill={SCENE_COLORS[col ?? 0].hex} stroke={INK} strokeWidth={2} />
          <ellipse cx={-5} cy={-7} rx={3} ry={5} fill="#fff" opacity={0.5} />
        </g>
      );
    case 'pigeon':
      return (
        <g transform={`translate(${X} ${Y}) scale(${S})`}>
          <path d="M-14 4 C-12 -8 6 -10 12 -2 L20 -4 L14 2 C12 10 -6 12 -14 4 Z" fill="#B8C4D6" stroke={INK} strokeWidth={3} />
          <path d="M-4 -2 C2 -12 10 -10 8 -2" fill="#8E9BB0" stroke={INK} strokeWidth={2} />
          <circle cx={10} cy={-3} r={1.6} fill={INK} />
        </g>
      );
    case 'star':
      return <path transform={`translate(${X} ${Y}) scale(1.4)`} d="M0 -10 L3 -3 L10 -3 L4 2 L6 10 L0 5 L-6 10 L-4 2 L-10 -3 L-3 -3 Z" fill="#FFE97A" stroke={INK} strokeWidth={2} />;
    case 'plant':
      return (
        <g transform={`translate(${X} ${Y}) scale(${S})`}>
          <path d="M-12 8 H12 L8 26 H-8 Z" fill="#D9764A" stroke={INK} strokeWidth={3} />
          <path d="M0 8 C-10 -6 -16 -10 -18 -18 C-6 -16 -2 -6 0 8 C4 -8 10 -16 18 -20 C18 -8 8 0 0 8" fill="#3DDC97" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        </g>
      );
    case 'tank':
      return (
        <g transform={`translate(${X} ${Y}) scale(${S})`}>
          <rect x={-18} y={-14} width={36} height={34} rx={6} fill="#C9CED6" stroke={INK} strokeWidth={3} />
          <ellipse cx={0} cy={-14} rx={18} ry={5} fill="#E6E9EE" stroke={INK} strokeWidth={3} />
          <path d="M-12 20 v8 M12 20 v8" stroke={INK} strokeWidth={4} />
        </g>
      );
  }
}

const SKIES = { day: ['#7FD3F0', '#CDEFF7'], sunset: ['#2C5D6E', '#FF8C42'], night: ['#0B2231', '#1E4C5C'] } as const;

export const SceneView = memo(function SceneView({ spec, className = '' }: { spec: SceneSpec; className?: string }) {
  const [a, b] = SKIES[spec.sky];
  return (
    <svg viewBox="0 0 800 500" className={`scene ${className}`} role="img" aria-label="رسمة السطح">
      <defs>
        <linearGradient id={`sk-${spec.sky}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <rect width="800" height="500" fill={`url(#sk-${spec.sky})`} />
      {spec.sky === 'night' ? <circle cx={680} cy={70} r={34} fill="#FFF0C2" /> : spec.sky === 'day' ? <circle cx={680} cy={70} r={38} fill="#FFE066" stroke={INK} strokeWidth={3} /> : <circle cx={620} cy={240} r={50} fill="#FFB627" opacity={0.85} />}
      {/* skyline */}
      <path d="M0 260 h60 v-40 h50 v30 h70 v-60 h40 v50 h80 v-30 h60 v50 h70 v-70 h50 v60 h90 v-40 h60 v30 h70 v-20 h50 V300 H0 Z" fill={spec.sky === 'day' ? '#BFD8DD' : '#244E5B'} />
      {Array.from({ length: spec.dishes }, (_, i) => (
        <g key={i} transform={`translate(${120 + i * 190} 196)`}>
          <path d="M0 0 l0 -8 m-10 -8 a12 12 0 0 0 20 8 z" fill="#E6E9EE" stroke={INK} strokeWidth={2.5} />
        </g>
      ))}
      {/* roof floor */}
      <rect y={290} width={800} height={210} fill="#E3CFA8" />
      <rect y={286} width={800} height={14} fill="#F2E4C8" stroke={INK} strokeWidth={3} />
      <path d="M0 420 H800" stroke="#C9B48C" strokeWidth={3} />
      {spec.props.map((pr, i) => (
        <Prop key={i} {...pr} />
      ))}
      {spec.people.map((pp, i) => (
        <Character key={i} avatar={{ c: pp.c, col: -1, hat: pp.hat, face: pp.face, neck: null }} colorOverride={SCENE_COLORS[pp.col].hex} size={170} x={pp.x * 8 - 85} y={262} still />
      ))}
    </svg>
  );
});

/** Hand-made funny situations for اضحكني إذا بتقدر (by id in content/laugh.json). */
interface Cast { c: Parameters<typeof Character>[0]['avatar']['c']; e: Expression; x: number; s: number; hat?: string; face?: string; neck?: string; y?: number; flip?: boolean }
const LAUGH: Record<string, { sky: SceneSpec['sky']; props: SceneSpec['props']; cast: Cast[] }> = {
  'tank-party': { sky: 'night', props: [{ k: 'balloon', x: 20, y: 10, col: 0 }, { k: 'balloon', x: 80, y: 14, col: 2 }], cast: [{ c: 'khazzoun', e: 'surprised', x: 50, s: 200, face: 'sunglasses' }] },
  'cat-meeting': { sky: 'night', props: [{ k: 'cat', x: 20, y: 72 }, { k: 'cat', x: 30, y: 74 }, { k: 'cat', x: 75, y: 72 }, { k: 'cat', x: 85, y: 74 }], cast: [{ c: 'qattous', e: 'talk', x: 52, s: 190, neck: 'tie' }] },
  'dalleh-rain': { sky: 'day', props: [{ k: 'plant', x: 14, y: 70 }], cast: [{ c: 'dalleh', e: 'confused', x: 50, s: 200 }] },
  'camel-elevator': { sky: 'sunset', props: [], cast: [{ c: 'jammoul', e: 'exposed', x: 50, s: 240, y: 230 }] },
  'falafel-race': { sky: 'day', props: [{ k: 'pigeon', x: 70, y: 20 }], cast: [{ c: 'falafel', e: 'exposed', x: 30, s: 160 }, { c: 'kaak', e: 'laugh', x: 72, s: 150 }] },
  'owl-exam': { sky: 'day', props: [], cast: [{ c: 'boumeh', e: 'suspicious', x: 50, s: 210, face: 'glasses' }] },
  'kaak-yoga': { sky: 'sunset', props: [{ k: 'plant', x: 85, y: 70 }], cast: [{ c: 'kaak', e: 'think', x: 45, s: 190 }] },
  'cactus-hug': { sky: 'day', props: [{ k: 'balloon', x: 70, y: 12, col: 5 }], cast: [{ c: 'sabbar', e: 'laugh', x: 40, s: 190 }] },
  'lantern-dark': { sky: 'night', props: [{ k: 'star', x: 20, y: 8 }, { k: 'star', x: 80, y: 6 }], cast: [{ c: 'fanous', e: 'lose', x: 50, s: 200 }] },
  'olive-angry': { sky: 'sunset', props: [], cast: [{ c: 'zaytoun', e: 'suspicious', x: 50, s: 200 }] },
  'melon-beach': { sky: 'day', props: [{ k: 'tank', x: 80, y: 74 }], cast: [{ c: 'battikh', e: 'surprised', x: 40, s: 190, face: 'sunglasses' }] },
  'chameleon-hide': { sky: 'day', props: [{ k: 'pigeon', x: 20, y: 18 }], cast: [{ c: 'harbouq', e: 'suspicious', x: 60, s: 180 }] },
};

export function LaughScene({ id }: { id: string }) {
  const d = LAUGH[id];
  if (!d) return null;
  return (
    <svg viewBox="0 0 800 500" className="scene" role="img" aria-label="الموقف">
      <rect width="800" height="500" fill={SKIES[d.sky][0]} />
      <rect y={290} width={800} height={210} fill="#E3CFA8" />
      <rect y={286} width={800} height={14} fill="#F2E4C8" stroke={INK} strokeWidth={3} />
      {d.props.map((pr, i) => (
        <Prop key={i} {...pr} />
      ))}
      {d.cast.map((c, i) => (
        <Character key={i} avatar={{ c: c.c, col: -1, hat: c.hat ?? null, face: c.face ?? null, neck: c.neck ?? null }} expr={c.e} size={c.s} x={c.x * 8 - c.s / 2} y={c.y ?? 470 - c.s * 1.14} flip={c.flip} />
      ))}
    </svg>
  );
}
