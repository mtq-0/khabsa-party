/** Validation of quantised drawing strokes coming from clients. */
import { BRUSH_SIZES, DRAW_COLORS, type Stroke } from '../shared/protocol.ts';
import { GameError } from './kit.ts';

export const MAX_STROKE_POINTS = 600;

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Throws on anything that is not a well-formed stroke. Returns a clean copy. */
export function parseStroke(raw: unknown, maxPoints = MAX_STROKE_POINTS): Stroke {
  const s = raw as Partial<Stroke> | null;
  if (!s || typeof s !== 'object') throw new GameError('VALIDATION', 'خط غير صالح');
  if (!isInt(s.c, -1, DRAW_COLORS.length - 1) || !isInt(s.w, 0, BRUSH_SIZES.length - 1)) throw new GameError('VALIDATION', 'خط غير صالح');
  const p = s.p;
  if (!Array.isArray(p) || p.length < 2 || p.length > maxPoints * 2 || p.length % 2 || !p.every((v) => isInt(v, 0, 1000))) throw new GameError('VALIDATION', 'خط غير صالح');
  const out: Stroke = { c: s.c, w: s.w, p: p.slice() };
  if (s.g !== undefined) {
    if (!isInt(s.g, 0, 1e6)) throw new GameError('VALIDATION', 'خط غير صالح');
    out.g = s.g;
  }
  return out;
}

/** A whole drawing submitted at once (drawing chaos). Bounded total ink. */
export function parseDrawing(raw: unknown, maxStrokes = 400, maxNumbers = 40000): Stroke[] {
  if (!Array.isArray(raw) || raw.length > maxStrokes) throw new GameError('VALIDATION', 'رسمة غير صالحة');
  let n = 0;
  const out: Stroke[] = [];
  for (const r of raw) {
    const s = parseStroke(r);
    n += s.p.length;
    if (n > maxNumbers) throw new GameError('VALIDATION', 'الرسمة كبيرة كثير');
    out.push(s);
  }
  return out;
}
