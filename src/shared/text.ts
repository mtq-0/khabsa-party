/**
 * Arabic-aware text utilities shared by client and server.
 * Normalisation is used for every comparison (guesses, matching answers, cursed words),
 * sanitisation for every piece of user text that enters the server.
 */

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
// control chars + bidi overrides + zero-width chars (used for spoofing names)
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const EASTERN_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** Strips one leading clitic (و ب ل ف ك) + optional article from a single word. */
function stem(word: string): string {
  let w = word;
  if (w.length > 4 && /^[وفبلك]ال/.test(w)) w = w.slice(3);
  else if (w.length > 3 && w.startsWith('ال')) w = w.slice(2);
  else if (w.length > 3 && w.startsWith('لل')) w = w.slice(2);
  return w;
}

/** Canonical form: no diacritics/tatweel, unified letter variants, Western digits, no article, single spaces. */
export function normalize(input: string, { stripArticle = true } = {}): string {
  let s = input.normalize('NFKC').toLowerCase();
  s = s.replace(DIACRITICS, '').replace(TATWEEL, '').replace(CONTROL, '');
  s = s.replace(EASTERN_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));
  s = s.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/گ/g, 'ك').replace(/[ڤ]/g, 'ف').replace(/[پ]/g, 'ب').replace(/چ/g, 'ج');
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  // collapse letters repeated 3+ times ("هههههه" → "هه", "ممممنسف" → "منسف" not possible, keep 1)
  s = s.replace(/(\p{L})\1{2,}/gu, '$1');
  const words = s.split(/\s+/).filter(Boolean);
  return (stripArticle ? words.map(stem) : words).join(' ').trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const A = [...a];
  const B = [...b];
  if (!A.length) return B.length;
  if (!B.length) return A.length;
  let prev = Array.from({ length: B.length + 1 }, (_, i) => i);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[B.length];
}

export type Match = 'exact' | 'close' | 'miss';

/** Tolerance grows with length: 1 typo from 4 letters, 2 typos from 8. */
function closeEnough(a: string, b: string): boolean {
  const len = Math.min([...a].length, [...b].length);
  const d = levenshtein(a, b);
  return (len >= 4 && d <= 1) || (len >= 8 && d <= 2);
}

/** Compares a guess with an answer and its accepted alternatives. */
export function matchGuess(guess: string, answers: readonly string[]): Match {
  const g = normalize(guess);
  if (!g) return 'miss';
  const gs = g.replace(/\s/g, '');
  let close = false;
  for (const a of answers) {
    const n = normalize(a);
    if (!n) continue;
    if (n === g || n.replace(/\s/g, '') === gs) return 'exact';
    if (closeEnough(n.replace(/\s/g, ''), gs)) close = true;
  }
  return close ? 'close' : 'miss';
}

/** Key used to group equal answers in "same brain" style games. */
export function answerKey(s: string): string {
  return normalize(s).replace(/\s/g, '');
}

/** Whether the text contains the word as a whole word (with clitics/article tolerated). */
export function containsWord(text: string, word: string): boolean {
  const w = normalize(word);
  if (!w) return false;
  const t = ` ${normalize(text)} `;
  return t.includes(` ${w} `);
}

/** Single-line user text: control chars removed, whitespace collapsed, length capped (by code points). */
export function cleanText(input: unknown, max: number): string {
  if (typeof input !== 'string') return '';
  const s = input.replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('');
}

// Small, normalised blocklist (Arabic, Arabizi, English). Matching is on normalised word starts,
// so prefixes/suffixes are caught. Kept intentionally short and severe; reporting covers the rest.
const BLOCK = [
  'كس', 'كسم', 'كسمك', 'كسختك', 'شرموط', 'شرموطه', 'عرص', 'منيك', 'منيوك', 'نيك', 'زب', 'طيز', 'قحبه', 'خول', 'متناك', 'لوطي', 'عاهره', 'زاني',
  'sharmoot', 'sharmota', 'kos', 'kuss', 'a7a', 'neek', 'zeb', 'fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'whore', 'slut', 'nigger', 'nigga', 'faggot', 'asshole',
].map((w) => normalize(w));
const BLOCK_EXACT = new Set(['كس', 'زب', 'kos', 'zeb', 'نيك']);

function isBlocked(word: string): boolean {
  for (const b of BLOCK) {
    if (BLOCK_EXACT.has(b)) {
      if (word === b) return true;
    } else if (word.startsWith(b)) return true;
  }
  return false;
}

export function containsProfanity(text: string): boolean {
  return normalize(text).split(' ').some(isBlocked);
}

/** Replaces blocked words with stars, keeps the rest of the text as typed. */
export function maskProfanity(text: string): string {
  return text
    .split(/(\s+)/)
    .map((part) => (part.trim() && normalize(part).split(' ').some(isBlocked) ? '★'.repeat(Math.max(3, [...part].length)) : part))
    .join('');
}

/** Player display names: 2–16 chars, letters/digits/space/_ only, no profanity. */
export function validName(input: unknown): string | null {
  const s = cleanText(input, 16);
  if ([...s].length < 2) return null;
  if (!/^[\p{L}\p{N}\p{M} _.-]+$/u.test(s)) return null;
  if (containsProfanity(s)) return null;
  return s;
}
