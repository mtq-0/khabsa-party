// Shapes the Arabic word with HarfBuzz (correct joining forms) and writes glyph outlines as SVG paths
// (font units, y up). They are styled by hand in src/client/art/Logo.tsx. Font: Marhey (OFL 1.1).
import { readFileSync, writeFileSync } from 'node:fs';
import { Blob, Face, Font, Buffer, Variation, shape } from 'harfbuzzjs';
function run(file, text, wght) {
  const face = new Face(new Blob(readFileSync(file)), 0);
  const font = new Font(face);
  if (wght) font.setVariations([new Variation('wght', wght)]);
  const buf = new Buffer();
  buf.addText(text);
  buf.guessSegmentProperties();
  shape(font, buf);
  let x = 0;
  const parts = [];
  for (const g of buf.getGlyphInfosAndPositions()) {
    parts.push({ d: font.glyphToPath(g.codepoint), x: x + (g.xOffset ?? 0), y: g.yOffset ?? 0, cluster: g.cluster });
    x += g.xAdvance ?? 0;
  }
  return { parts, width: x, upem: face.upem };
}
const ar = run('scripts/fonts/Marhey.ttf', 'خبصة', 700);
// split each glyph into contours with a bbox, so the logo can restyle the dots
for (const p of ar.parts) {
  p.contours = p.d.split(/(?=M)/).filter(Boolean).map((d) => {
    const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
    const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1);
    return { d, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
}
writeFileSync('src/client/art/logoGlyphs.json', JSON.stringify({ ar }));
console.log(JSON.stringify(ar.parts.map((p) => [p.cluster, p.x, p.contours.map((c) => c.box)])), ar.width);
