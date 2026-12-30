// Builds content/tmdb.json from TMDB (run locally, key never stored):
//   TMDB_KEY=... node scripts/tmdb.mjs
// - posters for the movie / TV / cartoon words of مين برا السالفة؟ (shown only to players who know the word)
// - text-free stills (backdrops with no language) for new مين برا الصورة؟ pairs
// Starts from the curated word → TMDB id list of KHABSA 1 (reference repo), searches TMDB for the rest.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const KEY = process.env.TMDB_KEY;
if (!KEY) throw new Error('TMDB_KEY missing');
const OLD = '/projects/sandbox/_reference/khabsa/src/server/db/seed/posters.json';
const words = JSON.parse(readFileSync('content/words.json', 'utf8')).filter((w) => ['movies', 'tv', 'cartoons'].includes(w.c));
const old = existsSync(OLD) ? JSON.parse(readFileSync(OLD, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, params = {}) {
  const u = new URL(`https://api.themoviedb.org/3${path}`);
  u.searchParams.set('api_key', KEY);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u);
    if (r.status === 429) {
      await sleep(1500);
      continue;
    }
    if (!r.ok) return null;
    return r.json();
  }
  return null;
}
const norm = (s) => String(s ?? '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '').replace(/\s+/g, '').toLowerCase();

async function search(w) {
  const type = w.c === 'movies' ? 'movie' : w.c === 'tv' ? 'tv' : null;
  const tries = type ? [type] : ['tv', 'movie'];
  for (const t of tries) {
    const r = await get(`/search/${t}`, { query: w.w, language: 'ar' });
    const hit = r?.results?.find((x) => x.poster_path && (x.vote_count ?? 0) > 20) ?? r?.results?.[0];
    if (hit?.poster_path) return { tmdbId: hit.id, type: t };
  }
  return null;
}

const out = { posters: {}, stills: {}, meta: {} };
let n = 0;
for (const w of words) {
  n++;
  let ref = old[w.w] && old[w.w].tmdbId ? { tmdbId: old[w.w].tmdbId, type: old[w.w].type } : null;
  if (!ref) ref = await search(w);
  if (!ref) continue;
  const [d, imgs] = await Promise.all([get(`/${ref.type}/${ref.tmdbId}`, { language: 'ar' }), get(`/${ref.type}/${ref.tmdbId}/images`, { include_image_language: 'ar,en,null' })]);
  if (!d) continue;
  const arPoster = imgs?.posters?.find((p) => p.iso_639_1 === 'ar')?.file_path;
  const poster = arPoster ?? d.poster_path;
  // text-free stills: backdrops without a language tag, best rated first
  const stills = (imgs?.backdrops ?? []).filter((b) => !b.iso_639_1 && b.width >= 1280).sort((a, b) => b.vote_average - a.vote_average || b.vote_count - a.vote_count).slice(0, 3).map((b) => b.file_path);
  if (poster) out.posters[w.w] = poster;
  if (stills.length) out.stills[w.w] = stills;
  const title = d.title ?? d.name ?? '';
  const original = d.original_title ?? d.original_name ?? '';
  out.meta[w.w] = { id: ref.tmdbId, type: ref.type, title, original, genres: (d.genre_ids ?? d.genres?.map((g) => g.id) ?? []), year: (d.release_date ?? d.first_air_date ?? '').slice(0, 4), anim: (d.genres ?? []).some((g) => g.id === 16), from: old[w.w] ? 'old' : 'search', match: norm(title).includes(norm(w.w)) || norm(w.w).includes(norm(title)) };
  if (n % 25 === 0) console.log(n, '/', words.length);
}
writeFileSync('content/tmdb-raw.json', JSON.stringify(out, null, 1));
const m = Object.values(out.meta);
console.log('words', words.length, 'with poster', Object.keys(out.posters).length, 'with stills', Object.keys(out.stills).length, 'title mismatch', m.filter((x) => !x.match).length);
