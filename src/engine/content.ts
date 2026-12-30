/**
 * Content access for engines. Banks are plain arrays (see content/*.json). A ContentSource
 * picks random items matching filters while avoiding what this room has seen recently.
 */

export type Diff = 'easy' | 'medium' | 'hard';
export interface WordItem { c: string; d: Diff; w: string; alt?: string[] }
export interface QPairItem { c: string; d: Diff; a: string; b: string }
export interface LikelyItem { c: string; t: string }
export interface TabooItem { c: string; d: Diff; w: string; f: string[] }
export interface TriviaItem { c: string; d: Diff; q: string; o: string[] }
export interface PictureItem { c: string; d: Diff; a: string; b: string; ka: string; kb: string; m: 'normal' | 'hard'; ca: Credit; cb: Credit }
export interface Credit { a: string; l: string; u: string }
export interface CaseItem { title: string; detail: { where: string[]; what: string[]; when: string[] } }
export interface FactItem { q: string; a: string; alt?: string[] }
export interface MissionItem { m: string; d: Diff }
export interface CourtItem { charge: string }
export interface LotItem { name: string; desc: string; set: string; v: number; hint: string }
export interface BrainItem { q: string; alt?: string[][] }
export interface LaughItem { t: string; scene?: string }
export interface FiveItem { t: string; d: Diff }
export interface PairItem { c: string; a: string; b: string }

export interface Banks {
  categories: { slug: string; name: string }[];
  word: WordItem[];
  draw: WordItem[];
  qpair: QPairItem[];
  likely: LikelyItem[];
  taboo: TabooItem[];
  trivia: TriviaItem[];
  picture: PictureItem[];
  cases: CaseItem[];
  facts: FactItem[];
  cursed: string[];
  topics: string[];
  chaos: string[];
  missions: MissionItem[];
  charges: CourtItem[];
  evidence: string[];
  sentences: string[];
  lots: LotItem[];
  brain: BrainItem[];
  laugh: LaughItem[];
  five: FiveItem[];
  pairs: PairItem[];
  synonyms: string[][];
  /** word → TMDB poster path (movie / TV / cartoon words) */
  posters: Record<string, string>;
}
export type Kind = Exclude<keyof Banks, 'categories' | 'posters'>;
export type ItemOf<K extends Kind> = Banks[K] extends (infer T)[] ? T : never;

export interface TakeOpts {
  category?: string;
  difficulty?: string;
}

export interface ContentSource {
  take<K extends Kind>(kind: K, n: number, opts?: TakeOpts): ItemOf<K>[];
  all<K extends Kind>(kind: K): readonly ItemOf<K>[];
  categoryName(slug: string): string;
  poster(word: string): string | null;
}

export function itemKey(kind: Kind, item: unknown): string {
  if (typeof item === 'string') return `${kind}:${item}`;
  const o = item as Record<string, unknown>;
  return `${kind}:${String(o.w ?? o.q ?? o.t ?? o.a ?? o.m ?? o.name ?? o.title ?? o.charge ?? JSON.stringify(o).slice(0, 60))}`;
}

const filterable = (it: unknown): it is { c?: string; d?: string } => typeof it === 'object' && it !== null;

/** Categories that actually have content for a kind (for the settings picker). */
export function categoriesFor(banks: Banks, kind: Kind): { slug: string; name: string }[] {
  const seen = new Set<string>();
  for (const it of banks[kind] as unknown[]) if (filterable(it) && it.c) seen.add(it.c);
  return banks.categories.filter((c) => seen.has(c.slug));
}

/**
 * @param recent keys used recently in this room (mutated: picked keys are appended, capped)
 */
export function createSource(banks: Banks, rng: () => number, recent: string[]): ContentSource {
  const names = Object.fromEntries(banks.categories.map((c) => [c.slug, c.name]));
  return {
    all: (kind) => banks[kind] as never,
    categoryName: (slug) => names[slug] ?? slug,
    poster: (word) => banks.posters?.[word] ?? null,
    take(kind, n, opts = {}) {
      let pool = (banks[kind] as unknown[]).filter((it) => {
        if (!filterable(it)) return true;
        if (opts.category && opts.category !== 'any' && it.c !== opts.category) return false;
        if (opts.difficulty && opts.difficulty !== 'mixed' && it.d && it.d !== opts.difficulty) return false;
        return true;
      });
      if (!pool.length) pool = banks[kind] as unknown[];
      const recentSet = new Set(recent);
      const fresh = pool.filter((it) => !recentSet.has(itemKey(kind, it)));
      // prefer unseen items; top up with the oldest seen ones when the filtered pool is small
      const order = (arr: unknown[]) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
      let out = order(fresh).slice(0, n);
      if (out.length < n) {
        const seenOrder = recent.map((k) => pool.find((it) => itemKey(kind, it) === k)).filter((x): x is NonNullable<typeof x> => !!x && !out.includes(x));
        out = out.concat(seenOrder.slice(0, n - out.length));
      }
      for (const it of out) {
        const k = itemKey(kind, it);
        const i = recent.indexOf(k);
        if (i >= 0) recent.splice(i, 1);
        recent.push(k);
      }
      if (recent.length > 1500) recent.splice(0, recent.length - 1500);
      return out as never;
    },
  };
}
