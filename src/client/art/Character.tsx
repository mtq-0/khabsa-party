/**
 * The KHABSA character universe: 12 original characters drawn as SVG, a shared face/expression system,
 * and accessories. Everything is vector, recoloured at runtime, animated with CSS transforms.
 */
import { memo, type ReactNode } from 'react';
import { CHARACTERS, avatarColor, type Avatar, type CharacterId, type Expression } from '../../shared/characters.ts';
import { shade } from './color.ts';

const INK = '#1A1423';
const W = 5; // outline width in viewBox units

interface Anchor {
  face: { x: number; y: number; gap: number; s: number };
  head: { x: number; y: number; w: number; tilt?: number };
  neck: { x: number; y: number; w: number };
}

type BodyFn = (c: string, dark: string, light: string) => ReactNode;

const ink = { stroke: INK, strokeWidth: W, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

function bumpyCircle(cx: number, cy: number, r: number, bumps: number, depth: number): string {
  const pts: string[] = [];
  for (let i = 0; i < bumps; i++) {
    const a0 = (i / bumps) * Math.PI * 2;
    const a1 = ((i + 0.5) / bumps) * Math.PI * 2;
    const a2 = ((i + 1) / bumps) * Math.PI * 2;
    const p = (a: number, rr: number) => `${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
    if (i === 0) pts.push(`M${p(a0, r)}`);
    pts.push(`Q${p(a1, r + depth)} ${p(a2, r)}`);
  }
  return pts.join(' ') + 'Z';
}
const FALAFEL_PATH = bumpyCircle(100, 138, 70, 16, 9);

const feet = (x1: number, x2: number, y = 206, c = INK) => (
  <g>
    <ellipse cx={x1} cy={y} rx={15} ry={8} fill={c} {...ink} />
    <ellipse cx={x2} cy={y} rx={15} ry={8} fill={c} {...ink} />
  </g>
);

const BODIES: Record<CharacterId, { anchor: Anchor; body: BodyFn; front?: BodyFn }> = {
  khazzoun: {
    anchor: { face: { x: 100, y: 132, gap: 46, s: 1.05 }, head: { x: 100, y: 46, w: 96 }, neck: { x: 100, y: 176, w: 90 } },
    body: (c, d, l) => (
      <g>
        <path d="M62 194 L54 212 M138 194 L146 212 M54 212 h18 M128 212 h18" {...ink} strokeWidth={7} fill="none" />
        <path d="M36 72 Q36 58 100 56 Q164 58 164 72 L164 186 Q164 204 100 206 Q36 204 36 186 Z" fill={c} {...ink} />
        <path d="M142 64 Q164 68 164 74 L164 186 Q164 200 142 203 Q150 140 142 64 Z" fill={d} opacity={0.55} />
        <path d="M37 106 Q100 120 163 106" fill="none" {...ink} strokeWidth={4} />
        <path d="M37 162 Q100 176 163 162" fill="none" {...ink} strokeWidth={4} />
        <ellipse cx={100} cy={66} rx={63} ry={13} fill={l} {...ink} />
        <ellipse cx={100} cy={60} rx={26} ry={8} fill={d} {...ink} />
        <rect x={91} y={44} width={18} height={14} rx={5} fill={c} {...ink} />
        <path d="M52 84 L52 152" stroke="#fff" strokeOpacity={0.45} strokeWidth={9} strokeLinecap="round" />
        <path d="M164 176 h16 v12" fill="none" {...ink} strokeWidth={7} />
        <path d="M164 176 h16 v12" fill="none" stroke="#C9CED6" strokeWidth={3} strokeLinecap="round" />
        <path d="M180 196 q-4 7 0 9 q4 -2 0 -9 Z" fill="#49C6E5" stroke={INK} strokeWidth={2.5} />
      </g>
    ),
  },
  qattous: {
    anchor: { face: { x: 100, y: 104, gap: 38, s: 0.95 }, head: { x: 100, y: 46, w: 92 }, neck: { x: 100, y: 148, w: 70 } },
    body: (c, d, l) => (
      <g>
        <path d="M150 188 C196 184 198 132 172 120 C162 116 154 128 164 134 C178 140 178 170 146 172" fill="none" stroke={INK} strokeWidth={20} strokeLinecap="round" />
        <path d="M150 188 C196 184 198 132 172 120 C162 116 154 128 164 134 C178 140 178 170 146 172" fill="none" stroke={c} strokeWidth={10} strokeLinecap="round" />
        <path d="M50 204 C26 200 28 150 38 124 C42 104 44 84 50 66 L56 26 L84 54 C94 50 106 50 116 54 L144 26 L150 66 C156 84 158 104 162 124 C172 150 174 200 150 204 Z" fill={c} {...ink} />
        <path d="M62 44 L66 60 L76 54 Z M138 44 L134 60 L124 54 Z" fill="#FF9FB4" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <ellipse cx={100} cy={170} rx={40} ry={30} fill={l} />
        <path d="M88 64 L90 76 M100 60 L100 74 M112 64 L110 76" stroke={d} strokeWidth={5} strokeLinecap="round" />
        <path d="M40 150 C52 146 54 160 44 166" stroke={d} strokeWidth={5} fill="none" strokeLinecap="round" />
        <path d="M160 150 C148 146 146 160 156 166" stroke={d} strokeWidth={5} fill="none" strokeLinecap="round" />
        {feet(76, 124, 206, c)}
      </g>
    ),
    front: () => (
      <g stroke={INK} strokeWidth={2.5} strokeLinecap="round" opacity={0.8}>
        <path d="M52 118 L28 112 M52 126 L28 128 M148 118 L172 112 M148 126 L172 128" />
      </g>
    ),
  },
  dalleh: {
    anchor: { face: { x: 96, y: 150, gap: 40, s: 0.95 }, head: { x: 100, y: 30, w: 64 }, neck: { x: 100, y: 100, w: 46 } },
    body: (c, d, l) => (
      <g>
        <path d="M76 74 C40 70 30 130 62 156" fill="none" stroke={INK} strokeWidth={14} strokeLinecap="round" />
        <path d="M76 74 C40 70 30 130 62 156" fill="none" stroke={d} strokeWidth={6} strokeLinecap="round" />
        <path d="M120 72 C148 64 166 50 182 30 L190 38 C180 58 160 84 138 104 Z" fill={c} {...ink} />
        <path d="M78 62 C82 80 86 92 88 102 L112 102 C114 92 118 80 122 62 Z" fill={c} {...ink} />
        <path d="M88 102 C38 112 34 198 98 202 C162 198 158 112 112 102 Z" fill={c} {...ink} />
        <path d="M130 116 C152 134 150 186 112 198 C140 170 140 140 130 116 Z" fill={d} opacity={0.5} />
        <path d="M50 134 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8" fill="none" stroke={d} strokeWidth={3.5} strokeLinejoin="round" />
        <ellipse cx={100} cy={204} rx={42} ry={8} fill={d} {...ink} />
        <ellipse cx={100} cy={62} rx={30} ry={7} fill={l} {...ink} />
        <path d="M80 60 Q100 14 120 60 Z" fill={c} {...ink} />
        <circle cx={100} cy={20} r={7} fill={l} {...ink} />
        <path d="M62 120 C58 140 60 160 68 176" stroke="#fff" strokeOpacity={0.5} strokeWidth={7} fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  falafel: {
    anchor: { face: { x: 100, y: 142, gap: 44, s: 1 }, head: { x: 100, y: 62, w: 100 }, neck: { x: 100, y: 196, w: 70 } },
    body: (c, d, l) => (
      <g>
        {feet(78, 122, 208, d)}
        <path d={FALAFEL_PATH} fill={c} {...ink} />
        <path d="M58 104 C70 84 90 76 108 76" stroke={l} strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.7} />
        <path d="M150 112 C162 140 156 170 136 188 C150 160 152 136 150 112 Z" fill={d} opacity={0.45} />
        {[
          [70, 112, 20],
          [128, 100, -30],
          [146, 150, 60],
          [62, 170, -10],
          [108, 196, 80],
          [84, 92, 50],
        ].map(([x, y, r], i) => (
          <ellipse key={i} cx={x} cy={y} rx={5} ry={2.6} transform={`rotate(${r} ${x} ${y})`} fill="#FFF3D6" stroke={INK} strokeWidth={1.5} />
        ))}
        <path d="M100 70 C96 52 104 42 116 40 C112 50 108 58 100 70 Z M100 70 C92 58 80 56 74 60 C82 66 90 70 100 70 Z" fill="#3DDC97" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      </g>
    ),
  },
  battikh: {
    anchor: { face: { x: 100, y: 128, gap: 40, s: 0.95 }, head: { x: 100, y: 40, w: 62 }, neck: { x: 100, y: 176, w: 80 } },
    body: (c, d) => (
      <g>
        {feet(74, 126, 208, '#2F7A3A')}
        <path d="M100 26 C104 26 180 168 180 176 Q100 222 20 176 C20 168 96 26 100 26 Z" fill="#3A9A44" {...ink} />
        <path d="M100 42 C104 42 166 160 166 166 Q100 202 34 166 C34 160 96 42 100 42 Z" fill="#E9F5D8" />
        <path d="M100 48 C103 48 160 156 160 162 Q100 194 40 162 C40 156 97 48 100 48 Z" fill={c} />
        <path d="M118 80 C140 120 150 150 150 160 Q130 170 110 174 C130 150 128 110 118 80 Z" fill={d} opacity={0.35} />
        {[
          [84, 104],
          [114, 116],
          [72, 150],
          [100, 156],
          [128, 150],
          [92, 80],
        ].map(([x, y], i) => (
          <path key={i} d={`M${x} ${y} q4 6 0 12 q-4 -6 0 -12Z`} fill={INK} />
        ))}
        <path d="M20 176 Q100 222 180 176" fill="none" {...ink} />
      </g>
    ),
  },
  kaak: {
    anchor: { face: { x: 100, y: 92, gap: 40, s: 0.85 }, head: { x: 100, y: 46, w: 96 }, neck: { x: 100, y: 198, w: 70 } },
    body: (c, d, l) => (
      <g>
        {feet(74, 126, 210, d)}
        <path d="M100 46 C144 46 172 88 172 130 C172 178 140 206 100 206 C60 206 28 178 28 130 C28 88 56 46 100 46 Z M100 128 C88 128 80 140 80 156 C80 172 88 182 100 182 C112 182 120 172 120 156 C120 140 112 128 100 128 Z" fill={c} fillRule="evenodd" {...ink} />
        <path d="M152 92 C168 130 162 176 130 196 C150 160 154 124 152 92 Z" fill={d} opacity={0.45} />
        <path d="M52 100 C58 76 76 62 96 58" stroke={l} strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.7} />
        {Array.from({ length: 22 }, (_, i) => {
          const a = (i / 22) * Math.PI * 2 + 0.3;
          const rr = i % 2 ? 56 : 42;
          const x = 100 + Math.cos(a) * rr * 1.05;
          const y = 130 + Math.sin(a) * rr * 1.18;
          if (y < 116 && Math.abs(x - 100) < 40) return null;
          return <ellipse key={i} cx={x} cy={y} rx={4} ry={2.2} transform={`rotate(${(a * 180) / Math.PI + 90} ${x} ${y})`} fill="#FFF3D6" stroke={INK} strokeWidth={1.2} />;
        })}
      </g>
    ),
  },
  jammoul: {
    anchor: { face: { x: 120, y: 48, gap: 30, s: 0.78 }, head: { x: 118, y: 20, w: 58, tilt: 4 }, neck: { x: 132, y: 102, w: 34 } },
    body: (c, d, l) => (
      <g>
        <path d="M52 186 v22 M80 190 v20 M124 190 v20 M150 186 v22" {...ink} strokeWidth={11} />
        <path d="M52 186 v22 M80 190 v20 M124 190 v20 M150 186 v22" stroke={c} strokeWidth={4} strokeLinecap="round" />
        <path d="M28 190 C22 158 36 134 58 130 C66 98 100 92 114 124 C134 116 166 132 172 190 Q100 204 28 190 Z" fill={c} {...ink} />
        <path d="M60 132 C66 108 92 102 104 120 C90 112 72 114 60 132 Z" fill={l} opacity={0.6} />
        <path d="M118 130 C122 100 110 74 104 52 L142 44 C148 72 156 108 150 146 Z" fill={c} {...ink} />
        <path d="M140 52 C146 78 152 110 148 140 C142 110 138 82 134 54 Z" fill={d} opacity={0.4} />
        <ellipse cx={120} cy={46} rx={36} ry={27} fill={c} {...ink} />
        <ellipse cx={152} cy={56} rx={20} ry={17} fill={l} {...ink} />
        <path d="M150 52 q3 -3 6 0 M160 56 q3 -3 6 0" stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round" />
        <path d="M92 30 q-8 -10 2 -14 q6 4 6 12 M140 24 q8 -10 14 -2 q-4 6 -10 8" fill={c} {...ink} strokeWidth={4} />
        <path d="M108 20 q6 -10 12 -2 q6 -8 12 0" fill="none" stroke={d} strokeWidth={5} strokeLinecap="round" />
      </g>
    ),
  },
  harbouq: {
    anchor: { face: { x: 100, y: 120, gap: 46, s: 0.95 }, head: { x: 104, y: 50, w: 70, tilt: -6 }, neck: { x: 100, y: 160, w: 70 } },
    body: (c, d, l) => (
      <g>
        <path d="M146 196 C190 198 196 150 172 144 C156 140 150 160 164 166" fill="none" stroke={INK} strokeWidth={18} strokeLinecap="round" />
        <path d="M146 196 C190 198 196 150 172 144 C156 140 150 160 164 166" fill="none" stroke={c} strokeWidth={8} strokeLinecap="round" />
        {feet(76, 122, 208, d)}
        <path d="M58 202 C36 190 38 124 66 98 C74 52 112 34 132 62 C138 74 136 90 136 98 C164 124 166 190 142 202 Z" fill={c} {...ink} />
        <path d="M74 98 C80 66 104 50 124 64" stroke={l} strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.7} />
        <path d="M60 170 Q100 190 140 170 Q100 178 60 170 Z" fill={l} opacity={0.7} />
        {[
          [72, 150, 8],
          [130, 144, 7],
          [104, 176, 6],
          [86, 84, 5],
          [118, 92, 5],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={d} opacity={0.5} />
        ))}
        <path d="M66 98 C56 104 54 112 58 118" stroke={d} strokeWidth={4} fill="none" />
      </g>
    ),
    front: (c) => (
      <g>
        <circle cx={77} cy={120} r={20} fill={c} {...ink} />
        <circle cx={123} cy={120} r={20} fill={c} {...ink} />
      </g>
    ),
  },
  boumeh: {
    anchor: { face: { x: 100, y: 102, gap: 46, s: 1.08 }, head: { x: 100, y: 46, w: 94 }, neck: { x: 100, y: 150, w: 70 } },
    body: (c, d, l) => (
      <g>
        <path d="M84 204 l-6 6 M84 204 l0 8 M84 204 l6 6 M116 204 l-6 6 M116 204 l0 8 M116 204 l6 6" stroke="#FFB627" strokeWidth={6} strokeLinecap="round" />
        <path d="M44 198 C26 150 32 84 54 60 L58 26 L82 50 C94 46 106 46 118 50 L142 26 L146 60 C168 84 174 150 156 198 Q100 212 44 198 Z" fill={c} {...ink} />
        <path d="M40 120 C30 150 36 180 54 196 C50 170 50 140 58 120 Z M160 120 C170 150 164 180 146 196 C150 170 150 140 142 120 Z" fill={d} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
        <ellipse cx={100} cy={166} rx={36} ry={30} fill={l} opacity={0.8} />
        {[
          [88, 156],
          [112, 156],
          [100, 170],
          [88, 184],
          [112, 184],
        ].map(([x, y], i) => (
          <path key={i} d={`M${x - 6} ${y} q6 6 12 0`} stroke={d} strokeWidth={3} fill="none" strokeLinecap="round" />
        ))}
        <circle cx={77} cy={102} r={27} fill={l} {...ink} strokeWidth={4} />
        <circle cx={123} cy={102} r={27} fill={l} {...ink} strokeWidth={4} />
      </g>
    ),
    front: () => <path d="M92 118 L108 118 L100 132 Z" fill="#FFB627" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />,
  },
  sabbar: {
    anchor: { face: { x: 100, y: 128, gap: 42, s: 0.95 }, head: { x: 100, y: 70, w: 80 }, neck: { x: 100, y: 176, w: 70 } },
    body: (c, d, l) => (
      <g>
        <path d="M56 180 L144 180 L134 212 L66 212 Z" fill="#D9764A" {...ink} />
        <rect x={50} y={172} width={100} height={16} rx={5} fill="#E8915F" {...ink} />
        <ellipse cx={58} cy={70} rx={24} ry={32} transform="rotate(-28 58 70)" fill={c} {...ink} />
        <ellipse cx={144} cy={64} rx={22} ry={30} transform="rotate(26 144 64)" fill={c} {...ink} />
        <ellipse cx={46} cy={36} rx={9} ry={12} transform="rotate(-28 46 36)" fill="#FF5A6E" {...ink} strokeWidth={3.5} />
        <ellipse cx={156} cy={30} rx={9} ry={12} transform="rotate(26 156 30)" fill="#FFB627" {...ink} strokeWidth={3.5} />
        <ellipse cx={100} cy={126} rx={58} ry={62} fill={c} {...ink} />
        <path d="M140 92 C160 120 156 160 130 180 C146 150 146 120 140 92 Z" fill={d} opacity={0.4} />
        <path d="M64 100 C70 82 84 70 100 68" stroke={l} strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.7} />
        {[
          [66, 120],
          [134, 112],
          [72, 160],
          [128, 158],
          [100, 82],
          [50, 66],
          [148, 58],
          [100, 176],
        ].map(([x, y], i) => (
          <path key={i} d={`M${x - 4} ${y - 4} l8 8 M${x + 4} ${y - 4} l-8 8`} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
        ))}
      </g>
    ),
  },
  fanous: {
    anchor: { face: { x: 100, y: 116, gap: 38, s: 0.9 }, head: { x: 100, y: 34, w: 60 }, neck: { x: 100, y: 160, w: 70 } },
    body: (c, d, l) => (
      <g>
        <circle cx={100} cy={16} r={9} fill="none" {...ink} strokeWidth={6} />
        <circle cx={100} cy={16} r={9} fill="none" stroke={c} strokeWidth={2} />
        <path d="M66 64 Q100 18 134 64 Z" fill={c} {...ink} />
        <path d="M92 44 l4 6 l6 -2 l-4 6 l4 6 l-6 -2 l-4 6 l0 -7 l-6 -3 l6 -2 Z" fill={l} opacity={0.85} />
        <rect x={60} y={62} width={80} height={12} rx={4} fill={d} {...ink} />
        <path d="M64 74 L136 74 L150 152 L50 152 Z" fill="#FFE9A8" {...ink} />
        <path d="M70 80 L130 80 L142 146 L58 146 Z" fill="#FFD23F" opacity={0.75} />
        <ellipse cx={100} cy={116} rx={34} ry={30} fill="#FFF6D2" opacity={0.85} />
        <path d="M76 74 L64 152 M124 74 L136 152" stroke={d} strokeWidth={4} />
        <path d="M50 152 L150 152 L132 180 L68 180 Z" fill={c} {...ink} />
        <path d="M80 180 L120 180 L112 196 L88 196 Z" fill={d} {...ink} />
        <path d="M86 196 L80 210 M114 196 L120 210" {...ink} strokeWidth={6} />
      </g>
    ),
  },
  zaytoun: {
    anchor: { face: { x: 98, y: 136, gap: 40, s: 0.95 }, head: { x: 104, y: 70, w: 80, tilt: 8 }, neck: { x: 100, y: 184, w: 70 } },
    body: (c, d, l) => (
      <g>
        {feet(78, 124, 208, d)}
        <path d="M110 70 C114 52 122 40 134 30" fill="none" stroke="#6B4A2B" strokeWidth={7} strokeLinecap="round" />
        <path d="M128 36 C142 18 166 16 178 22 C168 38 146 46 128 36 Z" fill="#9DB98A" {...ink} strokeWidth={4} />
        <path d="M124 40 C110 24 88 24 80 30 C92 44 112 48 124 40 Z" fill="#B7CCA6" {...ink} strokeWidth={4} />
        <ellipse cx={100} cy={138} rx={58} ry={70} transform="rotate(10 100 138)" fill={c} {...ink} />
        <path d="M140 100 C162 140 150 186 116 204 C142 170 146 136 140 100 Z" fill={d} opacity={0.45} />
        <ellipse cx={72} cy={100} rx={11} ry={20} transform="rotate(24 72 100)" fill="#fff" opacity={0.5} />
      </g>
    ),
  },
};

// ------------------------------------------------------------------ face

function Eye({ x, y, s, ex }: { x: number; y: number; s: number; ex: Expression }) {
  const px = ex === 'suspicious' ? 4 : ex === 'think' ? -3 : 0;
  const py = ex === 'think' ? -4 : ex === 'lose' ? 3 : 0;
  if (ex === 'laugh' || ex === 'win') {
    return <path d={`M${x - 10 * s} ${y + 3 * s} Q${x} ${y - 11 * s} ${x + 10 * s} ${y + 3 * s}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
  }
  const big = ex === 'surprised' || ex === 'exposed';
  const rx = (big ? 13 : 10.5) * s;
  const ry = (big ? 15 : 12.5) * s;
  const pr = (ex === 'exposed' ? 3.2 : big ? 4.2 : 6) * s;
  return (
    <g className="eye">
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#fff" stroke={INK} strokeWidth={3.5} />
      <circle cx={x + px * s} cy={y + py * s} r={pr} fill={INK} />
      <circle cx={x + px * s + 2 * s} cy={y + py * s - 2.4 * s} r={1.8 * s} fill="#fff" />
      {ex === 'suspicious' && <path d={`M${x - rx - 1} ${y - 1} Q${x} ${y - ry - 6} ${x + rx + 1} ${y - 1} L${x + rx + 1} ${y - ry - 4} L${x - rx - 1} ${y - ry - 4} Z`} fill="var(--lid, #1A1423)" opacity={0.92} />}
      {ex === 'lose' && <path d={`M${x - rx - 1} ${y - 4 * s} L${x + rx + 1} ${y - ry * 0.4} L${x + rx + 1} ${y - ry - 3} L${x - rx - 1} ${y - ry - 3} Z`} fill="var(--lid, #1A1423)" opacity={0.92} />}
    </g>
  );
}

function Face({ a, ex, lid }: { a: Anchor['face']; ex: Expression; lid: string }) {
  const { x, y, gap, s } = a;
  const lx = x - gap / 2;
  const rx = x + gap / 2;
  const my = y + 25 * s;
  const by = y - 19 * s;
  const brow = (bx: number, tilt: number, dy = 0, side = 1) => <path d={`M${bx - 9 * s} ${by + dy + tilt * side} L${bx + 9 * s} ${by + dy - tilt * side}`} stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
  let brows: ReactNode = null;
  if (ex === 'suspicious') brows = (<>{brow(lx, -3, 3, 1)}{brow(rx, -3, 3, -1)}</>);
  else if (ex === 'surprised' || ex === 'exposed') brows = (<>{brow(lx, 0, -7)}{brow(rx, 0, -7)}</>);
  else if (ex === 'confused') brows = (<>{brow(lx, 3, -4, 1)}{brow(rx, -2, 3, 1)}</>);
  else if (ex === 'lose') brows = (<>{brow(lx, 4, 0, -1)}{brow(rx, 4, 0, 1)}</>);
  else if (ex === 'think') brows = (<>{brow(lx, 0, 0)}{brow(rx, 2, -5, -1)}</>);
  else if (ex === 'win') brows = (<>{brow(lx, 2, -3, -1)}{brow(rx, 2, -3, 1)}</>);

  let mouth: ReactNode;
  switch (ex) {
    case 'laugh':
      mouth = (
        <g>
          <path d={`M${x - 15 * s} ${my - 4 * s} Q${x} ${my - 2 * s} ${x + 15 * s} ${my - 4 * s} Q${x + 12 * s} ${my + 18 * s} ${x} ${my + 18 * s} Q${x - 12 * s} ${my + 18 * s} ${x - 15 * s} ${my - 4 * s} Z`} fill="#7A1E2E" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
          <path d={`M${x - 7 * s} ${my + 12 * s} Q${x} ${my + 6 * s} ${x + 7 * s} ${my + 12 * s} Q${x} ${my + 18 * s} ${x - 7 * s} ${my + 12 * s}`} fill="#FF7A8A" />
        </g>
      );
      break;
    case 'talk':
      mouth = <ellipse className="mouth-talk" cx={x} cy={my + 2 * s} rx={9 * s} ry={7 * s} fill="#7A1E2E" stroke={INK} strokeWidth={3.5} />;
      break;
    case 'surprised':
      mouth = <ellipse cx={x} cy={my + 3 * s} rx={7 * s} ry={9 * s} fill="#7A1E2E" stroke={INK} strokeWidth={3.5} />;
      break;
    case 'exposed':
      mouth = (
        <g>
          <rect x={x - 15 * s} y={my - 4 * s} width={30 * s} height={16 * s} rx={7 * s} fill="#fff" stroke={INK} strokeWidth={3.5} />
          <path d={`M${x - 15 * s} ${my + 4 * s} H${x + 15 * s} M${x - 5 * s} ${my - 4 * s} V${my + 12 * s} M${x + 5 * s} ${my - 4 * s} V${my + 12 * s}`} stroke={INK} strokeWidth={2.5} />
        </g>
      );
      break;
    case 'win':
      mouth = (
        <g>
          <path d={`M${x - 16 * s} ${my - 3 * s} Q${x} ${my + 20 * s} ${x + 16 * s} ${my - 3 * s} Z`} fill="#fff" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
          <path d={`M${x - 14 * s} ${my + 1 * s} H${x + 14 * s}`} stroke={INK} strokeWidth={2} />
        </g>
      );
      break;
    case 'lose':
      mouth = <path d={`M${x - 11 * s} ${my + 7 * s} Q${x} ${my - 5 * s} ${x + 11 * s} ${my + 7 * s}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
      break;
    case 'suspicious':
      mouth = <path d={`M${x - 10 * s} ${my + 2 * s} L${x + 10 * s} ${my - 2 * s}`} stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
      break;
    case 'confused':
      mouth = <path d={`M${x - 12 * s} ${my + 2 * s} q4 -6 8 0 t8 0 t8 0`} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />;
      break;
    case 'think':
      mouth = <path d={`M${x - 2 * s} ${my + 2 * s} Q${x + 6 * s} ${my - 2 * s} ${x + 12 * s} ${my + 2 * s}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
      break;
    default:
      mouth = <path d={`M${x - 10 * s} ${my - 1 * s} Q${x} ${my + 10 * s} ${x + 10 * s} ${my - 1 * s}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
  }
  const blush = ex === 'laugh' || ex === 'win' || ex === 'idle' || ex === 'talk';
  return (
    <g className="face" style={{ ['--lid' as string]: lid }}>
      {blush && (
        <g opacity={0.55}>
          <ellipse cx={lx - 8 * s} cy={y + 15 * s} rx={8 * s} ry={5 * s} fill="#FF7AA2" />
          <ellipse cx={rx + 8 * s} cy={y + 15 * s} rx={8 * s} ry={5 * s} fill="#FF7AA2" />
        </g>
      )}
      <g className="eyes">
        <Eye x={lx} y={y} s={ex === 'confused' ? s * 1.15 : s} ex={ex} />
        <Eye x={rx} y={y} s={ex === 'confused' ? s * 0.85 : s} ex={ex} />
      </g>
      {brows}
      {mouth}
      {ex === 'exposed' && <path d={`M${rx + 20 * s} ${y - 22 * s} q6 10 0 14 q-6 -4 0 -14 Z`} fill="#9FE3FF" stroke={INK} strokeWidth={2.5} />}
      {ex === 'lose' && <path d={`M${lx - 4 * s} ${y + 12 * s} q5 9 0 12 q-5 -3 0 -12 Z`} fill="#9FE3FF" stroke={INK} strokeWidth={2.5} />}
      {ex === 'win' && (
        <g fill="#FFD23F" stroke={INK} strokeWidth={2}>
          <path d={`M${lx - 22 * s} ${y - 30 * s} l3 6 l6 1 l-5 4 l1 7 l-5 -4 l-6 3 l2 -6 l-4 -5 l6 -1 Z`} />
          <path d={`M${rx + 20 * s} ${y - 34 * s} l2 5 l5 1 l-4 3 l1 5 l-4 -3 l-5 2 l2 -5 l-3 -4 l5 0 Z`} />
        </g>
      )}
      {ex === 'think' && (
        <g fill="#fff" stroke={INK} strokeWidth={2.5}>
          <circle cx={rx + 24 * s} cy={y - 26 * s} r={4 * s} />
          <circle cx={rx + 32 * s} cy={y - 38 * s} r={6 * s} />
        </g>
      )}
      {ex === 'confused' && (
        <text x={rx + 20 * s} y={y - 22 * s} fontSize={26 * s} fontWeight={800} fill="#FFD23F" stroke={INK} strokeWidth={1.5} fontFamily="var(--font-display)">
          ؟
        </text>
      )}
    </g>
  );
}

// ------------------------------------------------------------------ accessories (local coords: base centre at 0,0, width 80)

const HATS: Record<string, ReactNode> = {
  shmagh: (
    <g>
      <defs>
        <pattern id="hatta" width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="#fff" />
          <path d="M0 5 H10 M5 0 V10" stroke="#D62839" strokeWidth="2.4" />
          <circle cx="5" cy="5" r="1.6" fill="#D62839" />
        </pattern>
      </defs>
      <path d="M-50 16 C-56 -20 -30 -42 0 -42 C30 -42 56 -20 50 16 C40 4 20 -2 0 -2 C-20 -2 -40 4 -50 16 Z" fill="url(#hatta)" {...ink} />
      <path d="M-50 16 C-58 36 -56 60 -46 80 L-36 74 C-42 54 -42 32 -40 18 Z" fill="url(#hatta)" {...ink} strokeWidth={4} />
      <path d="M-44 -6 C-20 -20 20 -20 44 -6" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M-44 4 C-20 -10 20 -10 44 4" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M-44 -6 C-20 -20 20 -20 44 -6 M-44 4 C-20 -10 20 -10 44 4" fill="none" stroke="#3A3046" strokeWidth={3} strokeLinecap="round" />
    </g>
  ),
  taqiyeh: (
    <g>
      <path d="M-34 4 C-36 -24 -18 -34 0 -34 C18 -34 36 -24 34 4 Z" fill="#FFFDF4" {...ink} />
      <path d="M-30 -6 H30 M-28 -16 H28 M-20 -26 H20" stroke="#D8CDB6" strokeWidth={3} strokeDasharray="3 4" />
    </g>
  ),
  cap: (
    <g>
      <path d="M-40 4 C-42 -30 -16 -40 4 -40 C28 -40 42 -26 40 4 Z" fill="#FF5A36" {...ink} />
      <path d="M20 2 C40 -4 66 0 72 8 C60 14 40 12 20 8 Z" fill="#E04A2A" {...ink} />
      <circle cx={0} cy={-40} r={5} fill="#FFD23F" {...ink} strokeWidth={3} />
      <path d="M-10 -24 h20" stroke="#FFD23F" strokeWidth={6} strokeLinecap="round" />
    </g>
  ),
  party: (
    <g>
      <path d="M-26 6 L0 -66 L26 6 Z" fill="#A47DFF" {...ink} />
      <path d="M-18 -16 L18 -16 M-10 -40 L10 -40" stroke="#FFD23F" strokeWidth={7} />
      <circle cx={0} cy={-68} r={9} fill="#FF7AA2" {...ink} strokeWidth={3.5} />
    </g>
  ),
  chef: (
    <g>
      <rect x={-28} y={-18} width={56} height={22} rx={4} fill="#fff" {...ink} />
      <path d="M-30 -16 C-50 -26 -44 -58 -22 -54 C-20 -76 20 -76 22 -54 C44 -58 50 -26 30 -16 Z" fill="#fff" {...ink} />
    </g>
  ),
  detective: (
    <g>
      <path d="M-56 4 C-40 -4 40 -4 56 4 C40 12 -40 12 -56 4 Z" fill="#7B5B3A" {...ink} />
      <path d="M-34 2 C-36 -30 -16 -40 0 -40 C16 -40 36 -30 34 2 Z" fill="#9C7A52" {...ink} />
      <path d="M-34 -6 C-12 -10 12 -10 34 -6" stroke="#4A3420" strokeWidth={8} fill="none" />
      <path d="M-14 -36 L-26 -46 M14 -36 L26 -46" stroke={INK} strokeWidth={4} strokeLinecap="round" />
    </g>
  ),
  fez: (
    <g>
      <path d="M-26 4 L-20 -40 C-10 -46 10 -46 20 -40 L26 4 Z" fill="#C0262D" {...ink} />
      <ellipse cx={0} cy={-41} rx={20} ry={5} fill="#9C1C22" {...ink} strokeWidth={3} />
      <path d="M0 -44 C14 -40 24 -26 24 -8" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
      <circle cx={24} cy={-6} r={5} fill={INK} />
    </g>
  ),
  headphones: (
    <g>
      <path d="M-48 8 C-48 -50 48 -50 48 8" fill="none" stroke={INK} strokeWidth={12} strokeLinecap="round" />
      <path d="M-48 8 C-48 -50 48 -50 48 8" fill="none" stroke="#3DDC97" strokeWidth={6} strokeLinecap="round" />
      <rect x={-60} y={0} width={22} height={34} rx={9} fill="#3DDC97" {...ink} />
      <rect x={38} y={0} width={22} height={34} rx={9} fill="#3DDC97" {...ink} />
    </g>
  ),
  crown: (
    <g>
      <path d="M-34 4 L-38 -34 L-18 -16 L0 -44 L18 -16 L38 -34 L34 4 Z" fill="#FFD23F" {...ink} />
      <circle cx={0} cy={-12} r={6} fill="#FF5A36" {...ink} strokeWidth={3} />
      <circle cx={-22} cy={-6} r={4} fill="#49C6E5" stroke={INK} strokeWidth={2.5} />
      <circle cx={22} cy={-6} r={4} fill="#3DDC97" stroke={INK} strokeWidth={2.5} />
    </g>
  ),
  halo: (
    <g>
      <ellipse cx={0} cy={-26} rx={36} ry={10} fill="none" stroke={INK} strokeWidth={11} />
      <ellipse cx={0} cy={-26} rx={36} ry={10} fill="none" stroke="#FFE97A" strokeWidth={6} />
    </g>
  ),
};

function FaceAcc({ id, a }: { id: string; a: Anchor['face'] }) {
  const { x, y, gap, s } = a;
  const lx = x - gap / 2;
  const rx = x + gap / 2;
  switch (id) {
    case 'sunglasses':
      return (
        <g>
          <path d={`M${lx - 15 * s} ${y - 9 * s} H${rx + 15 * s}`} stroke={INK} strokeWidth={5} />
          <path d={`M${lx - 15 * s} ${y - 9 * s} h30 c0 16 -6 22 -15 22 c-9 0 -15 -6 -15 -22 Z`} fill={INK} transform={`translate(0 0)`} />
          <path d={`M${rx - 15 * s} ${y - 9 * s} h30 c0 16 -6 22 -15 22 c-9 0 -15 -6 -15 -22 Z`} fill={INK} />
          <path d={`M${lx - 9 * s} ${y - 4 * s} l6 0 M${rx - 9 * s} ${y - 4 * s} l6 0`} stroke="#fff" strokeOpacity={0.6} strokeWidth={3} strokeLinecap="round" />
        </g>
      );
    case 'glasses':
      return (
        <g fill="none" stroke={INK} strokeWidth={4}>
          <circle cx={lx} cy={y} r={15 * s} fill="#fff" fillOpacity={0.15} />
          <circle cx={rx} cy={y} r={15 * s} fill="#fff" fillOpacity={0.15} />
          <path d={`M${lx + 15 * s} ${y} Q${x} ${y - 6} ${rx - 15 * s} ${y}`} />
        </g>
      );
    case 'monocle':
      return (
        <g fill="none" stroke={INK} strokeWidth={4}>
          <circle cx={rx} cy={y} r={16 * s} fill="#fff" fillOpacity={0.2} />
          <path d={`M${rx + 12 * s} ${y + 12 * s} q6 30 -4 50`} stroke="#FFD23F" strokeWidth={2.5} />
        </g>
      );
    case 'mustache':
      return <path d={`M${x} ${y + 17 * s} C${x - 8 * s} ${y + 10 * s} ${x - 22 * s} ${y + 12 * s} ${x - 26 * s} ${y + 22 * s} C${x - 16 * s} ${y + 18 * s} ${x - 8 * s} ${y + 24 * s} ${x} ${y + 20 * s} C${x + 8 * s} ${y + 24 * s} ${x + 16 * s} ${y + 18 * s} ${x + 26 * s} ${y + 22 * s} C${x + 22 * s} ${y + 12 * s} ${x + 8 * s} ${y + 10 * s} ${x} ${y + 17 * s} Z`} fill="#3A2A20" stroke={INK} strokeWidth={2.5} />;
    case 'mask':
      return <path d={`M${lx - 20 * s} ${y - 4 * s} C${lx - 20 * s} ${y - 16 * s} ${rx + 20 * s} ${y - 16 * s} ${rx + 20 * s} ${y - 4 * s} C${rx + 20 * s} ${y + 12 * s} ${x + 6} ${y + 10 * s} ${x} ${y + 4 * s} C${x - 6} ${y + 10 * s} ${lx - 20 * s} ${y + 12 * s} ${lx - 20 * s} ${y - 4 * s} Z M${lx - 8 * s} ${y} a8 7 0 1 0 16 0 a8 7 0 1 0 -16 0 M${rx - 8 * s} ${y} a8 7 0 1 0 16 0 a8 7 0 1 0 -16 0`} fill={INK} fillRule="evenodd" />;
    default:
      return null;
  }
}

function NeckAcc({ id, a }: { id: string; a: Anchor['neck'] }) {
  const { x, y } = a;
  switch (id) {
    case 'bowtie':
      return (
        <g>
          <path d={`M${x} ${y} L${x - 22} ${y - 12} L${x - 22} ${y + 12} Z M${x} ${y} L${x + 22} ${y - 12} L${x + 22} ${y + 12} Z`} fill="#FF5A36" {...ink} strokeWidth={3.5} />
          <circle cx={x} cy={y} r={6} fill="#E04A2A" {...ink} strokeWidth={3} />
        </g>
      );
    case 'tie':
      return <path d={`M${x - 8} ${y - 6} L${x + 8} ${y - 6} L${x + 5} ${y + 4} L${x + 12} ${y + 36} L${x} ${y + 46} L${x - 12} ${y + 36} L${x - 5} ${y + 4} Z`} fill="#49C6E5" {...ink} strokeWidth={3.5} />;
    case 'scarf':
      return (
        <g>
          <path d={`M${x - a.w / 2} ${y - 8} Q${x} ${y + 14} ${x + a.w / 2} ${y - 8} L${x + a.w / 2} ${y + 6} Q${x} ${y + 26} ${x - a.w / 2} ${y + 6} Z`} fill="#3DDC97" {...ink} strokeWidth={4} />
          <path d={`M${x + a.w / 4} ${y + 10} l10 34 l14 -6 l-8 -30 Z`} fill="#3DDC97" {...ink} strokeWidth={4} />
        </g>
      );
    case 'chain':
      return (
        <g>
          <path d={`M${x - a.w / 2.4} ${y - 8} Q${x} ${y + 24} ${x + a.w / 2.4} ${y - 8}`} fill="none" stroke={INK} strokeWidth={8} />
          <path d={`M${x - a.w / 2.4} ${y - 8} Q${x} ${y + 24} ${x + a.w / 2.4} ${y - 8}`} fill="none" stroke="#FFD23F" strokeWidth={4} strokeDasharray="5 3" />
          <circle cx={x} cy={y + 16} r={8} fill="#FFD23F" {...ink} strokeWidth={3} />
        </g>
      );
    case 'medal':
      return (
        <g>
          <path d={`M${x - 14} ${y - 10} L${x - 4} ${y + 14} M${x + 14} ${y - 10} L${x + 4} ${y + 14}`} stroke="#FF5A36" strokeWidth={7} />
          <circle cx={x} cy={y + 24} r={12} fill="#FFD23F" {...ink} strokeWidth={3.5} />
          <path d={`M${x} ${y + 17} l2 5 h5 l-4 3 l2 5 l-5 -3 l-5 3 l2 -5 l-4 -3 h5 Z`} fill="#FF9F1C" />
        </g>
      );
    default:
      return null;
  }
}

// ------------------------------------------------------------------ public component

export interface CharacterProps {
  avatar: Avatar;
  expr?: Expression;
  size?: number | string;
  /** no idle animation (lists, thumbnails) */
  still?: boolean;
  className?: string;
  title?: string;
  /** flip horizontally (facing the other way) */
  flip?: boolean;
  /** position when nested inside another SVG */
  x?: number;
  y?: number;
  /** explicit body colour (scenes) */
  colorOverride?: string;
}

export const Character = memo(function Character({ avatar, expr = 'idle', size = 120, still, className = '', title, flip, x, y, colorOverride }: CharacterProps) {
  const def = BODIES[avatar.c] ?? BODIES.khazzoun;
  const c = colorOverride ?? avatarColor(avatar);
  const d = shade(c, -0.32);
  const l = shade(c, 0.35);
  const { head, neck } = def.anchor;
  const face = { ...def.anchor.face, s: def.anchor.face.s * 1.22 };
  const hat = avatar.hat ? HATS[avatar.hat] : null;
  const scale = head.w / 80;
  return (
    <svg
      viewBox="-10 -30 220 250"
      x={x}
      y={y}
      width={size}
      height={typeof size === 'number' ? size * (250 / 220) : undefined}
      className={`chr ${still ? 'still' : `ex-${expr}`} ${className}`}
      role="img"
      aria-label={title ?? CHARACTERS[avatar.c]?.name}
      style={flip ? { transform: 'scaleX(-1)', transformOrigin: 'center', transformBox: 'fill-box' } : undefined}
    >
      <ellipse cx={100} cy={212} rx={70} ry={9} fill="#000" opacity={0.22} />
      <g className="chr-body">
        {def.body(c, d, l)}
        {avatar.neck && <NeckAcc id={avatar.neck} a={neck} />}
        {def.front?.(c, d, l)}
        <Face a={face} ex={expr} lid={d} />
        {avatar.face && <FaceAcc id={avatar.face} a={face} />}
        {hat && <g transform={`translate(${head.x} ${head.y}) rotate(${head.tilt ?? 0}) scale(${scale})`}>{hat}</g>}
      </g>
    </svg>
  );
});

export function characterName(id: CharacterId) {
  return CHARACTERS[id]?.name ?? '';
}
