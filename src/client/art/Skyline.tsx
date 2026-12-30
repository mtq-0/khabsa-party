/**
 * Amman at night: hills stacked with white-stone cube houses, rooftop water tanks and satellite dishes,
 * lit windows, a big moon and string lights. Generated once from a fixed seed (identical everywhere).
 */
import { memo } from 'react';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface House { x: number; y: number; w: number; h: number; tank: boolean; dish: boolean; wins: { x: number; y: number; lit: boolean }[] }

function hill(seed: number, baseY: number, amp: number, count: number, minW: number, maxW: number, minH: number, maxH: number): { houses: House[]; path: string } {
  const r = seeded(seed);
  const houses: House[] = [];
  let x = -30;
  while (x < 1630) {
    const w = minW + r() * (maxW - minW);
    const t = x / 1600;
    const ground = baseY - Math.sin(t * Math.PI * 1.1 + seed) * amp - Math.sin(t * Math.PI * 3.3 + seed * 2) * amp * 0.3;
    const h = minH + r() * (maxH - minH);
    const wins: House['wins'] = [];
    const cols = Math.max(1, Math.floor(w / 18));
    const rows = Math.max(1, Math.floor(h / 20));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (r() < 0.55) wins.push({ x: x + 6 + i * (w - 12) / cols, y: ground - h + 7 + j * 19, lit: r() < 0.42 });
    houses.push({ x, y: ground - h, w, h: h + 200, tank: r() < 0.45, dish: r() < 0.3, wins });
    x += w + (r() < 0.3 ? 4 + r() * 14 : -2);
    if (houses.length > count) break;
  }
  const pts = Array.from({ length: 33 }, (_, i) => {
    const xx = i * 50;
    const t = xx / 1600;
    return `${xx} ${(baseY - Math.sin(t * Math.PI * 1.1 + seed) * amp - Math.sin(t * Math.PI * 3.3 + seed * 2) * amp * 0.3 + 6).toFixed(1)}`;
  });
  return { houses, path: `M0 900 L${pts.join(' L')} L1600 900 Z` };
}

const FAR = hill(3, 600, 140, 120, 22, 46, 14, 34);
const MID = hill(7, 700, 100, 90, 34, 70, 24, 52);
const NEAR = hill(11, 800, 60, 60, 60, 120, 40, 80);
const STARS = (() => {
  const r = seeded(21);
  return Array.from({ length: 46 }, () => ({ x: r() * 1600, y: r() * 380, s: 0.8 + r() * 2, d: r() * 4 }));
})();

function Layer({ h, wall, roof, win, glow, tankC }: { h: typeof FAR; wall: string; roof: string; win: string; glow: string; tankC: string }) {
  return (
    <g>
      <path d={h.path} fill={wall} />
      {h.houses.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={wall} stroke={roof} strokeWidth={2} />
          <rect x={b.x - 2} y={b.y - 3} width={b.w + 4} height={5} fill={roof} />
          {b.tank && (
            <g>
              <rect x={b.x + b.w * 0.2} y={b.y - 16} width={Math.min(18, b.w * 0.35)} height={13} rx={3} fill={tankC} />
              <rect x={b.x + b.w * 0.2 + 2} y={b.y - 19} width={Math.min(14, b.w * 0.25)} height={4} rx={2} fill={tankC} />
            </g>
          )}
          {b.dish && <path d={`M${b.x + b.w * 0.7} ${b.y - 3} l0 -6 m-7 -6 a8 8 0 0 0 14 6 z`} fill={tankC} stroke={tankC} strokeWidth={2} />}
          {b.wins.map((w, j) => (
            <rect key={j} x={w.x} y={w.y} width={7} height={9} rx={1} fill={w.lit ? glow : win} className={w.lit && j % 5 === 0 ? 'ambient win-flicker' : undefined} />
          ))}
        </g>
      ))}
    </g>
  );
}

export const Skyline = memo(function Skyline({ mood = 'night', lights = true, className = '' }: { mood?: 'night' | 'dusk'; lights?: boolean; className?: string }) {
  const dusk = mood === 'dusk';
  return (
    <svg className={`skyline ${className}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={dusk ? '#123B4F' : '#0B2231'} />
          <stop offset="0.55" stopColor={dusk ? '#2C5D6E' : '#103446'} />
          <stop offset="0.85" stopColor={dusk ? '#E8915F' : '#1E4C5C'} />
          <stop offset="1" stopColor={dusk ? '#FFB627' : '#3F6E6B'} />
        </linearGradient>
        <radialGradient id="moonglow">
          <stop offset="0" stopColor="#FFF3C4" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFF3C4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)" />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#FFF6DA" className={i % 3 === 0 ? 'ambient star-tw' : undefined} style={{ animationDelay: `${s.d}s` }} opacity={0.75} />
      ))}
      <circle cx={1260} cy={170} r={150} fill="url(#moonglow)" />
      <circle cx={1260} cy={170} r={70} fill="#FFF0C2" />
      <circle cx={1236} cy={150} r={13} fill="#F2DEA4" />
      <circle cx={1284} cy={196} r={9} fill="#F2DEA4" />
      <circle cx={1290} cy={140} r={6} fill="#F2DEA4" />
      <Layer h={FAR} wall="#1B4656" roof="#163B49" win="#163B49" glow="#F7C76B" tankC="#163B49" />
      <Layer h={MID} wall="#2A5A66" roof="#214B56" win="#214B56" glow="#FFD27A" tankC="#1D4450" />
      <Layer h={NEAR} wall="#3E6E73" roof="#2F5A60" win="#2F5A60" glow="#FFDB8A" tankC="#2A5157" />
      {lights && (
        <g className="ambient string-lights">
          <path d="M-20 120 Q400 260 820 140 T1640 150" fill="none" stroke="#1A1423" strokeWidth={3} />
          {Array.from({ length: 22 }, (_, i) => {
            const t = i / 21;
            const x = -20 + t * 1660;
            const y = t < 0.5 ? 120 + Math.sin(t * 2 * Math.PI) * 70 + t * 40 : 140 + Math.sin((t - 0.5) * 2 * Math.PI) * 60 + (t - 0.5) * 20;
            const c = ['#FFB627', '#FF5A36', '#3DDC97', '#49C6E5', '#FF7AA2'][i % 5];
            return (
              <g key={i} className="bulb" style={{ animationDelay: `${(i % 7) * 0.4}s` }}>
                <circle cx={x} cy={y + 12} r={14} fill={c} opacity={0.25} />
                <path d={`M${x - 6} ${y + 2} h12 v4 a7 9 0 1 1 -12 0 z`} fill={c} stroke="#1A1423" strokeWidth={2} />
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
});

/** Rooftop ledge the characters stand on (foreground). */
export function Rooftop({ className = '' }: { className?: string }) {
  return (
    <svg className={`rooftop ${className}`} viewBox="0 0 1600 220" preserveAspectRatio="xMidYMin slice" aria-hidden>
      <rect y={40} width={1600} height={180} fill="#D9C4A0" />
      <rect y={40} width={1600} height={16} fill="#EADBC0" />
      <path d="M0 56 H1600" stroke="#1A1423" strokeWidth={4} />
      <path d="M0 40 H1600" stroke="#1A1423" strokeWidth={4} />
      {Array.from({ length: 40 }, (_, i) => (
        <path key={i} d={`M${i * 40 + (i % 2) * 20} 56 v40 M${i * 40} 96 h40 M${i * 40 + 20} 96 v40 M0 ${136} h1600`} stroke="#B9A07A" strokeWidth={2} />
      ))}
      <rect y={150} width={1600} height={70} fill="#C2A980" />
    </svg>
  );
}
