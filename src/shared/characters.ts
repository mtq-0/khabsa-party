/**
 * Character universe data (no drawing code here; artwork lives in src/client/art).
 * Shared so the server can validate avatars and unlocks.
 */

export const CHARACTER_IDS = ['khazzoun', 'qattous', 'dalleh', 'falafel', 'battikh', 'kaak', 'jammoul', 'harbouq', 'boumeh', 'sabbar', 'fanous', 'zaytoun'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface CharacterMeta {
  id: CharacterId;
  name: string;
  /** one-line personality, Jordanian */
  bio: string;
  /** default body colour */
  color: string;
  /** player level needed to unlock */
  unlock: number;
}

export const CHARACTERS: Record<CharacterId, CharacterMeta> = {
  khazzoun: { id: 'khazzoun', name: 'خزّون', bio: 'خزّان مي السطوح. شاف كل أسرار الحارة وما حكى ولا سر.', color: '#49C6E5', unlock: 1 },
  qattous: { id: 'qattous', name: 'قطّوس', bio: 'قط سطوح محترف. بنام النهار كله وبسهر على كل الطوشات.', color: '#FF8C42', unlock: 1 },
  dalleh: { id: 'dalleh', name: 'دلّة', bio: 'دلّة قهوة كبيرة بالعمر. بتصبّ القهوة والحكي سوا.', color: '#FFB627', unlock: 1 },
  falafel: { id: 'falafel', name: 'فلفول', bio: 'حبة فلافل سخنة. دايماً مستعجل ودايماً مقرمش.', color: '#C8873A', unlock: 1 },
  battikh: { id: 'battikh', name: 'بطّوخ', bio: 'شقفة بطيخ حمرا. بضحك على كل إشي، حتى لو مش مضحك.', color: '#FF5A6E', unlock: 1 },
  kaak: { id: 'kaak', name: 'كعكوش', bio: 'كعكة بسمسم من عربية الصبح. بلف ويدور وما بوصل لنتيجة.', color: '#E0A458', unlock: 1 },
  jammoul: { id: 'jammoul', name: 'جمّول', bio: 'جمل طويل ورقبته أطول. بشوف من فوق إمتى رح تكذب.', color: '#D9A066', unlock: 3 },
  harbouq: { id: 'harbouq', name: 'حربوق', bio: 'حرباية بتغيّر لونها حسب الجو. ملك الخداع بلا منازع.', color: '#3DDC97', unlock: 5 },
  boumeh: { id: 'boumeh', name: 'أم العيون', bio: 'بومة محققة. بتسأل سؤال واحد وبتعرف الجواب من عيونك.', color: '#A47DFF', unlock: 7 },
  sabbar: { id: 'sabbar', name: 'صبّور', bio: 'صبّارة صبورة. من برا شوك ومن جوا عسل.', color: '#2EC4B6', unlock: 9 },
  fanous: { id: 'fanous', name: 'فانوس', bio: 'فانوس رمضاني بنوّر الجلسة وبفضح اللي مخبّي.', color: '#FFD23F', unlock: 12 },
  zaytoun: { id: 'zaytoun', name: 'زيتون', bio: 'حبة زيتون خضرا من كروم عجلون. هادية بس لما تعصّب...', color: '#6A994E', unlock: 15 },
};

/** body colour choices (any character can wear any of them) */
export const PALETTE = ['#49C6E5', '#FF8C42', '#FFB627', '#C8873A', '#FF5A6E', '#E0A458', '#D9A066', '#3DDC97', '#A47DFF', '#2EC4B6', '#FFD23F', '#6A994E', '#FF7AA2', '#F4E9D8', '#5B8CFF', '#B5651D'] as const;

export type AccessorySlot = 'hat' | 'face' | 'neck';
export interface AccessoryMeta {
  id: string;
  slot: AccessorySlot;
  name: string;
  unlock: number;
  /** unlocked by an achievement instead of a level */
  achievement?: string;
}

export const ACCESSORIES: AccessoryMeta[] = [
  { id: 'shmagh', slot: 'hat', name: 'شماغ', unlock: 1 },
  { id: 'taqiyeh', slot: 'hat', name: 'طاقية', unlock: 1 },
  { id: 'cap', slot: 'hat', name: 'كاب', unlock: 2 },
  { id: 'party', slot: 'hat', name: 'طرطور حفلة', unlock: 2 },
  { id: 'chef', slot: 'hat', name: 'طاقية شيف', unlock: 4 },
  { id: 'detective', slot: 'hat', name: 'قبعة محقق', unlock: 6 },
  { id: 'fez', slot: 'hat', name: 'طربوش', unlock: 8 },
  { id: 'headphones', slot: 'hat', name: 'سماعات', unlock: 10 },
  { id: 'crown', slot: 'hat', name: 'تاج الخبصة', unlock: 99, achievement: 'party-king' },
  { id: 'halo', slot: 'hat', name: 'هالة البراءة', unlock: 99, achievement: 'innocent' },
  { id: 'sunglasses', slot: 'face', name: 'نظارة شمس', unlock: 1 },
  { id: 'mustache', slot: 'face', name: 'شوارب', unlock: 1 },
  { id: 'glasses', slot: 'face', name: 'نظارة مدرّس', unlock: 3 },
  { id: 'monocle', slot: 'face', name: 'مونوكل', unlock: 11 },
  { id: 'mask', slot: 'face', name: 'قناع حرامي', unlock: 99, achievement: 'master-liar' },
  { id: 'bowtie', slot: 'neck', name: 'بابيون', unlock: 1 },
  { id: 'scarf', slot: 'neck', name: 'لفحة', unlock: 2 },
  { id: 'chain', slot: 'neck', name: 'سلسال دهب', unlock: 13 },
  { id: 'medal', slot: 'neck', name: 'ميدالية', unlock: 99, achievement: 'winner-10' },
  { id: 'tie', slot: 'neck', name: 'كرافة', unlock: 5 },
];

export const EXPRESSIONS = ['idle', 'laugh', 'talk', 'think', 'suspicious', 'confused', 'surprised', 'win', 'lose', 'exposed'] as const;
export type Expression = (typeof EXPRESSIONS)[number];

export interface Avatar {
  c: CharacterId;
  /** index into PALETTE, or -1 for the character's own colour */
  col: number;
  hat: string | null;
  face: string | null;
  neck: string | null;
}

export const DEFAULT_AVATAR: Avatar = { c: 'khazzoun', col: -1, hat: null, face: null, neck: null };

export function avatarColor(a: Avatar): string {
  return a.col >= 0 && a.col < PALETTE.length ? PALETTE[a.col] : CHARACTERS[a.c]?.color ?? '#49C6E5';
}

/** Validates an avatar against what the player has unlocked; locked parts are dropped. */
export function sanitizeAvatar(raw: unknown, level: number, achievements: readonly string[] = []): Avatar {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const c = (CHARACTER_IDS as readonly string[]).includes(r.c as string) ? (r.c as CharacterId) : DEFAULT_AVATAR.c;
  const out: Avatar = { c: CHARACTERS[c].unlock <= level ? c : DEFAULT_AVATAR.c, col: -1, hat: null, face: null, neck: null };
  const col = Number(r.col);
  if (Number.isInteger(col) && col >= -1 && col < PALETTE.length) out.col = col;
  for (const slot of ['hat', 'face', 'neck'] as const) {
    const id = r[slot];
    const acc = ACCESSORIES.find((a) => a.id === id && a.slot === slot);
    if (acc && (acc.achievement ? achievements.includes(acc.achievement) : acc.unlock <= level)) out[slot] = acc.id;
  }
  return out;
}

export function randomAvatar(rng: () => number = Math.random): Avatar {
  const starters = CHARACTER_IDS.filter((c) => CHARACTERS[c].unlock <= 1);
  return { c: starters[Math.floor(rng() * starters.length)], col: -1, hat: null, face: null, neck: null };
}
