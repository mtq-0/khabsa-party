// One-off: reads the ORIGINAL khabsa seed modules (read-only) and writes plain JSON content
// banks for KHABSA 2.0. Run: node scripts/extract-reference.mjs <path-to-old-repo>
import { writeFileSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const ref = resolve(process.argv[2] ?? '../_reference/khabsa');
const seed = join(ref, 'src/server/db/seed');
const imp = (p) => import(join(seed, p));
const { CATEGORIES } = await imp('categories.ts');
const { OUTSIDER_WORDS, DRAW_WORDS, parseWord } = await imp('words.ts');
const { QUESTION_PAIRS } = await imp('questionPairs.ts');
const { MORE_QUESTION_PAIRS } = await imp('more/questions.ts');
const { EXTRA_QUESTION_PAIRS } = await imp('more2/questions.ts');
const { MOST_LIKELY, TABOO_ALL } = await imp('party.ts');
const { MORE_MOST_LIKELY } = await imp('more/party.ts');
const { EXTRA_MOST_LIKELY } = await imp('more2/mostLikely.ts');
const { TRIVIA } = await imp('trivia.ts');
const { MORE_TRIVIA } = await imp('more/trivia.ts');
const { EXTRA_TRIVIA } = await imp('more2/trivia.ts');
const { photoPairs, PHOTOS_DIR } = await imp('photoSeed.ts');
const D = { e: 'easy', m: 'medium', h: 'hard' };
const uniq = (arr, key) => { const s = new Set(); return arr.filter((x) => { const k = key(x); if (s.has(k)) return false; s.add(k); return true; }); };
const out = (name, data) => { writeFileSync(join('content', name), JSON.stringify(data, null, 0)); console.log(name, Array.isArray(data) ? data.length : Object.keys(data).length); };

out('categories.json', CATEGORIES.filter((c) => c.slug !== 'custom').map(({ slug, name }) => ({ slug, name })));
const words = [];
for (const [cat, ws] of Object.entries(OUTSIDER_WORDS)) for (const w of ws) { const p = parseWord(w); words.push({ c: cat, d: p.difficulty, w: p.word, alt: p.alternatives.length ? p.alternatives : undefined }); }
out('words.json', uniq(words, (x) => x.w));
const draw = [];
for (const [cat, ws] of Object.entries(DRAW_WORDS)) for (const w of ws) { const p = parseWord(w); draw.push({ c: cat, d: p.difficulty, w: p.word, alt: p.alternatives.length ? p.alternatives : undefined }); }
out('draw-words.json', uniq(draw, (x) => x.w));
out('question-pairs.json', uniq([...QUESTION_PAIRS, ...MORE_QUESTION_PAIRS, ...EXTRA_QUESTION_PAIRS].map(([c, d, a, b]) => ({ c, d: D[d], a, b })), (x) => x.a + '|' + x.b));
out('most-likely.json', uniq([...MOST_LIKELY, ...MORE_MOST_LIKELY, ...EXTRA_MOST_LIKELY].map(([c, t]) => ({ c, t })), (x) => x.t));
out('taboo.json', uniq(TABOO_ALL.map(([c, d, w, f]) => ({ c, d: D[d], w, f })), (x) => x.w));
out('trivia.json', uniq([...TRIVIA, ...MORE_TRIVIA, ...EXTRA_TRIVIA].map(([c, d, q, ...o]) => ({ c, d: D[d], q, o })), (x) => x.q));
const pairs = photoPairs();
for (const p of pairs) for (const k of [p.keyA, p.keyB]) if (!existsSync(join('public/photos', k + '.webp'))) copyFileSync(join(PHOTOS_DIR, k + '.webp'), join('public/photos', k + '.webp'));
const https = (u) => u?.replace(/^http:\/\//, 'https://');
const cred = (c) => ({ a: c.author, l: c.license, u: https(c.page) });
out('picture-pairs.json', pairs.map((p) => ({ c: p.category, a: p.labelA, b: p.labelB, ka: p.keyA, kb: p.keyB, m: p.mode, ca: cred(p.creditA), cb: cred(p.creditB) })));
