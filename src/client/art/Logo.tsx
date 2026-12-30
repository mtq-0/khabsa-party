/**
 * The KHABSA logo: Arabic lettering shaped from Marhey (HarfBuzz outlines, see scripts/logo-glyphs.mjs),
 * restyled: chunky ink outline, stacked offset shadow, and the dot of the خ turned into the
 * brand's watching eye ("someone is outside the topic...").
 */
import glyphs from './logoGlyphs.json';

interface Contour { d: string; box: [number, number, number, number] }
interface Part { d: string; x: number; y: number; cluster: number; contours: Contour[] }
const parts = (glyphs as unknown as { ar: { parts: Part[]; width: number } }).ar.parts;

/** dots are small contours high above / below the baseline */
const isDot = (c: Contour) => c.box[1] > 440 || c.box[3] < -20;

const body = parts.map((p) => ({ x: p.x, d: p.contours.filter((c) => !isDot(c)).map((c) => c.d).join(' '), cluster: p.cluster }));
const dots = parts.flatMap((p) => p.contours.filter(isDot).map((c) => ({ cluster: p.cluster, cx: p.x + (c.box[0] + c.box[2]) / 2, cy: (c.box[1] + c.box[3]) / 2, r: (c.box[2] - c.box[0]) / 2 })));

const LETTER_COLORS = ['#FF5A36', '#FFD23F', '#3DDC97', '#FFB627'];

export function Logo({ width = 320, animated = false, english = true, className = '' }: { width?: number | string; animated?: boolean; english?: boolean; className?: string }) {
  return (
    <svg viewBox="-160 -880 2720 1440" width={width} className={`logo ${animated ? 'logo-anim' : ''} ${className}`} role="img" aria-label="خبصة KHABSA">
      <g transform="scale(1 -1)">
        {/* stacked shadow */}
        {body.map((b, i) => (
          <g key={`s${i}`} className="logo-l" style={{ ['--i' as string]: 3 - b.cluster }}>
            <path d={b.d} transform={`translate(${b.x + 26} -70)`} fill="#1A1423" stroke="#1A1423" strokeWidth={110} strokeLinejoin="round" />
          </g>
        ))}
        {body.map((b, i) => (
          <g key={`b${i}`} className="logo-l" style={{ ['--i' as string]: 3 - b.cluster }}>
            <path d={b.d} transform={`translate(${b.x} 0)`} fill={LETTER_COLORS[b.cluster]} stroke="#1A1423" strokeWidth={70} strokeLinejoin="round" paintOrder="stroke" />
          </g>
        ))}
        {dots.map((d, i) =>
          d.cluster === 0 ? (
            // the eye
            <g key={i} className="logo-eye" transform={`translate(${d.cx} ${d.cy + 40})`}>
              <circle r={150} fill="#1A1423" transform="translate(20 -60)" />
              <circle r={135} fill="#FFFDF4" stroke="#1A1423" strokeWidth={46} />
              <g className="logo-pupil">
                <circle r={62} cx={-24} cy={-30} fill="#1A1423" />
                <circle r={20} cx={-6} cy={-12} fill="#fff" />
              </g>
              <path className="logo-lid" d="M-150 0 A150 150 0 0 0 150 0 Z" fill="#FFD23F" stroke="#1A1423" strokeWidth={40} />
            </g>
          ) : (
            <g key={i}>
              <circle cx={d.cx + 20} cy={d.cy - 55} r={d.r + 50} fill="#1A1423" />
              <circle cx={d.cx} cy={d.cy} r={d.r + 20} fill={d.cluster === 1 ? '#3DDC97' : '#FF7AA2'} stroke="#1A1423" strokeWidth={44} />
            </g>
          ),
        )}
      </g>
      {english && (
        <g className="logo-en" transform="translate(1200 420)">
          <rect x={-560} y={-110} width={1120} height={200} rx={44} fill="#1A1423" transform="rotate(-2)" />
          <text x={0} y={46} textAnchor="middle" fontFamily="'Baloo Bhaijaan 2 Variable', system-ui" fontWeight={800} fontSize={170} letterSpacing={70} fill="#F4E9D8" transform="rotate(-2)">
            KHABSA
          </text>
        </g>
      )}
    </svg>
  );
}

/** Square brand mark (app icon, favicon, loading): the watching eye on a tank-lid badge. */
export function Mark({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} role="img" aria-label="خبصة">
      <rect x={4} y={4} width={92} height={92} rx={26} fill="#FFB627" stroke="#1A1423" strokeWidth={6} />
      <path d="M10 64 Q50 82 90 64 L90 70 Q90 92 64 92 L36 92 Q10 92 10 70 Z" fill="#FF5A36" />
      <circle cx={50} cy={46} r={28} fill="#FFFDF4" stroke="#1A1423" strokeWidth={6} />
      <circle cx={44} cy={50} r={12} fill="#1A1423" />
      <circle cx={48} cy={46} r={4} fill="#fff" />
      <path d="M20 46 A30 30 0 0 1 80 46 Z" fill="#FFD23F" stroke="#1A1423" strokeWidth={6} strokeLinejoin="round" />
    </svg>
  );
}
