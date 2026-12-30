/**
 * Illustrated cover for every game: its own colours, background pattern, a sticker prop and a little
 * scene of characters acting out the game (who's confused, who's suspicious, who's laughing).
 */
import { memo } from 'react';
import type { CharacterId, Expression } from '../../shared/characters.ts';
import { GAMES, type GameId } from '../../shared/games.ts';
import { Character } from './Character.tsx';
import { Icon, type IconName } from './Icons.tsx';

type Pat = 'rays' | 'dots' | 'stripes' | 'checker' | 'waves' | 'grid';
interface Actor { c: CharacterId; e: Expression; x: number; s: number; hat?: string; face?: string; flip?: boolean; y?: number }
interface CoverDef { icon: IconName; pat: Pat; actors: Actor[]; word?: string; iconAt?: [number, number, number] }

const COVERS: Record<GameId, CoverDef> = {
  outsider: { icon: 'info', pat: 'rays', word: '؟', actors: [{ c: 'qattous', e: 'suspicious', x: 10, s: 120 }, { c: 'falafel', e: 'confused', x: 110, s: 130, y: 66 }, { c: 'dalleh', e: 'suspicious', x: 200, s: 120, flip: true }] },
  'odd-question': { icon: 'chat', pat: 'dots', word: '؟!', actors: [{ c: 'battikh', e: 'talk', x: 20, s: 118 }, { c: 'kaak', e: 'confused', x: 116, s: 120 }, { c: 'boumeh', e: 'laugh', x: 210, s: 112 }] },
  'outsider-picture': { icon: 'eye', pat: 'checker', actors: [{ c: 'khazzoun', e: 'surprised', x: 30, s: 124 }, { c: 'jammoul', e: 'think', x: 160, s: 140, y: 50 }] },
  'outsider-draw': { icon: 'pencil', pat: 'stripes', actors: [{ c: 'harbouq', e: 'exposed', x: 120, s: 124 }, { c: 'sabbar', e: 'suspicious', x: 10, s: 118 }, { c: 'fanous', e: 'suspicious', x: 222, s: 110 }] },
  'most-likely': { icon: 'users', pat: 'rays', word: 'مين؟', actors: [{ c: 'kaak', e: 'laugh', x: 14, s: 116 }, { c: 'qattous', e: 'exposed', x: 116, s: 128, hat: 'party' }, { c: 'battikh', e: 'laugh', x: 214, s: 112 }] },
  taboo: { icon: 'x', pat: 'stripes', actors: [{ c: 'dalleh', e: 'talk', x: 30, s: 132, hat: 'taqiyeh' }, { c: 'zaytoun', e: 'surprised', x: 170, s: 116 }] },
  'speed-quiz': { icon: 'clock', pat: 'waves', actors: [{ c: 'falafel', e: 'win', x: 24, s: 118, hat: 'headphones' }, { c: 'boumeh', e: 'think', x: 170, s: 124, face: 'glasses' }] },
  'draw-guess': { icon: 'pencil', pat: 'grid', actors: [{ c: 'sabbar', e: 'laugh', x: 26, s: 126, hat: 'chef' }, { c: 'khazzoun', e: 'think', x: 168, s: 122 }] },
  'innocent-suspect': { icon: 'eye', pat: 'checker', actors: [{ c: 'boumeh', e: 'suspicious', x: 20, s: 128, hat: 'detective' }, { c: 'kaak', e: 'exposed', x: 168, s: 120, hat: 'halo' }] },
  'believe-lie': { icon: 'star', pat: 'dots', actors: [{ c: 'harbouq', e: 'win', x: 24, s: 126, face: 'mustache' }, { c: 'jammoul', e: 'surprised', x: 160, s: 140, y: 50 }] },
  'cursed-word': { icon: 'flag', pat: 'waves', word: 'ممنوع', actors: [{ c: 'fanous', e: 'talk', x: 20, s: 116 }, { c: 'qattous', e: 'laugh', x: 120, s: 120 }, { c: 'zaytoun', e: 'exposed', x: 214, s: 112 }] },
  'drawing-chaos': { icon: 'refresh', pat: 'grid', actors: [{ c: 'battikh', e: 'confused', x: 20, s: 118 }, { c: 'falafel', e: 'laugh', x: 120, s: 118, hat: 'party' }, { c: 'sabbar', e: 'surprised', x: 218, s: 110 }] },
  'secret-mission': { icon: 'lock', pat: 'stripes', actors: [{ c: 'qattous', e: 'suspicious', x: 28, s: 124, face: 'sunglasses' }, { c: 'dalleh', e: 'talk', x: 170, s: 120 }] },
  court: { icon: 'gavel', pat: 'checker', actors: [{ c: 'jammoul', e: 'suspicious', x: 10, s: 136, y: 50, face: 'monocle' }, { c: 'falafel', e: 'exposed', x: 128, s: 110 }, { c: 'boumeh', e: 'talk', x: 214, s: 110, hat: 'fez' }] },
  auction: { icon: 'coin', pat: 'rays', actors: [{ c: 'khazzoun', e: 'win', x: 22, s: 124, hat: 'crown' }, { c: 'harbouq', e: 'surprised', x: 168, s: 120, face: 'monocle' }] },
  'same-brain': { icon: 'heart', pat: 'dots', actors: [{ c: 'kaak', e: 'win', x: 24, s: 120 }, { c: 'kaak', e: 'win', x: 170, s: 120, flip: true }] },
  'make-laugh': { icon: 'star', pat: 'rays', actors: [{ c: 'battikh', e: 'laugh', x: 22, s: 122, hat: 'party' }, { c: 'zaytoun', e: 'laugh', x: 166, s: 122 }] },
  'five-seconds': { icon: 'clock', pat: 'waves', word: '5', actors: [{ c: 'falafel', e: 'exposed', x: 110, s: 130 }, { c: 'qattous', e: 'laugh', x: 6, s: 110 }] },
  'my-people': { icon: 'hand', pat: 'grid', actors: [{ c: 'fanous', e: 'think', x: 20, s: 118 }, { c: 'sabbar', e: 'suspicious', x: 118, s: 118 }, { c: 'dalleh', e: 'laugh', x: 214, s: 112 }] },
  eyewitness: { icon: 'eye', pat: 'dots', actors: [{ c: 'boumeh', e: 'surprised', x: 26, s: 126 }, { c: 'qattous', e: 'think', x: 168, s: 118, face: 'glasses' }] },
};

function Pattern({ id, pat, c }: { id: string; pat: Pat; c: string }) {
  switch (pat) {
    case 'rays':
      return (
        <g opacity={0.35}>
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M160 220 L${160 + Math.cos((i / 14) * Math.PI * 2) * 600} ${220 + Math.sin((i / 14) * Math.PI * 2) * 600} L${160 + Math.cos(((i + 0.5) / 14) * Math.PI * 2) * 600} ${220 + Math.sin(((i + 0.5) / 14) * Math.PI * 2) * 600} Z`} fill={c} />
          ))}
        </g>
      );
    case 'dots':
      return (
        <>
          <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="8" cy="8" r="3" fill={c} opacity="0.4" />
          </pattern>
          <rect width="320" height="200" fill={`url(#${id})`} />
        </>
      );
    case 'stripes':
      return (
        <>
          <pattern id={id} width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
            <rect width="13" height="26" fill={c} opacity="0.28" />
          </pattern>
          <rect width="320" height="200" fill={`url(#${id})`} />
        </>
      );
    case 'checker':
      return (
        <>
          <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(8)">
            <rect width="14" height="14" fill={c} opacity="0.25" />
            <rect x="14" y="14" width="14" height="14" fill={c} opacity="0.25" />
          </pattern>
          <rect width="320" height="200" fill={`url(#${id})`} />
        </>
      );
    case 'waves':
      return (
        <g fill="none" stroke={c} strokeWidth={7} opacity={0.3}>
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M-10 ${i * 26} q20 -14 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0`} />
          ))}
        </g>
      );
    case 'grid':
      return (
        <>
          <pattern id={id} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke={c} strokeWidth="2" opacity="0.35" />
          </pattern>
          <rect width="320" height="200" fill={`url(#${id})`} />
        </>
      );
  }
}

export const Cover = memo(function Cover({ id, className = '', still = true }: { id: GameId; className?: string; still?: boolean }) {
  const d = COVERS[id];
  const [c1, c2, c3] = GAMES[id].colors;
  return (
    <svg viewBox="0 0 320 200" className={`cover ${className}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={GAMES[id].name}>
      <rect width="320" height="200" fill={c1} />
      <Pattern id={`p-${id}`} pat={d.pat} c={c2} />
      <circle cx="270" cy="40" r="70" fill={c2} opacity="0.5" />
      {/* sticker prop */}
      <g transform="translate(232 18) rotate(12)">
        <circle cx="34" cy="34" r="36" fill="#F4E9D8" stroke="#1A1423" strokeWidth="5" />
        <g transform="translate(10 10) scale(2)" color={c3}>
          <Icon name={d.icon} size={24} strokeWidth={3} />
        </g>
      </g>
      {d.word && (
        <text x="62" y="64" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="800" fontSize="54" fill="#F4E9D8" stroke="#1A1423" strokeWidth="5" paintOrder="stroke" transform="rotate(-8 60 50)">
          {d.word}
        </text>
      )}
      <path d="M0 176 Q160 160 320 176 V200 H0 Z" fill={c3} opacity="0.55" />
      {d.actors.map((a, i) => (
        <Character key={i} avatar={{ c: a.c, col: -1, hat: a.hat ?? null, face: a.face ?? null, neck: null }} expr={a.e} size={a.s} x={a.x} y={a.y ?? 200 - a.s * 1.14 + 6} still={still} flip={a.flip} />
      ))}
    </svg>
  );
});
