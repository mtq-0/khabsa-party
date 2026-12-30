/** Tiny colour helpers for generated shading. */
function parse(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** amount < 0 darkens towards a warm ink, > 0 lightens towards cream */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = parse(hex);
  if (amount < 0) {
    const t = -amount;
    return toHex(r + (26 - r) * t, g + (20 - g) * t, b + (45 - b) * t);
  }
  return toHex(r + (255 - r) * amount, g + (248 - g) * amount, b + (230 - b) * amount);
}

export function mix(a: string, b: string, t: number): string {
  const x = parse(a);
  const y = parse(b);
  return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

/** perceived luminance 0..1 */
export function luma(hex: string): number {
  const [r, g, b] = parse(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
