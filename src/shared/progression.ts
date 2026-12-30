/** Levels, XP, titles and achievements. Pure data + maths, shared by client and server. */

/** XP needed to go from `level` to `level + 1`. */
export const xpStep = (level: number) => 80 + 40 * level;

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= xpStep(level) && level < 99) {
    rest -= xpStep(level);
    level += 1;
  }
  return { level, into: rest, need: xpStep(level) };
}

/** XP for one finished match: playing, placement, winning and room size. Bounded so it cannot be farmed hard. */
export function matchXp(place: number, players: number, won: boolean, minutesPlayed: number): number {
  const placement = place === 1 ? 30 : place === 2 ? 18 : place === 3 ? 10 : 4;
  const size = Math.min(20, Math.max(0, players - 1) * 3);
  const time = Math.min(20, Math.round(minutesPlayed * 2));
  return 15 + placement + (won ? 15 : 0) + size + time;
}

export interface Achievement {
  id: string;
  title: string;
  desc: string;
  /** stat key and threshold that unlock it */
  stat: string;
  goal: number;
  xp: number;
  /** title the player may wear after unlocking */
  grants?: string;
}

/** stat keys are produced by the game engines (FinalResults.stats) plus a few platform stats. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-game', title: 'أول خبصة', desc: 'خلّص أول لعبة', stat: 'matches', goal: 1, xp: 30 },
  { id: 'marathon', title: 'ما بنشبع', desc: 'العب 50 لعبة', stat: 'matches', goal: 50, xp: 200, grants: 'ساكن بخبصة' },
  { id: 'winner-1', title: 'أول فوز', desc: 'اربح لعبة', stat: 'wins', goal: 1, xp: 40 },
  { id: 'winner-10', title: 'معلّم', desc: 'اربح 10 ألعاب', stat: 'wins', goal: 10, xp: 150, grants: 'المعلّم' },
  { id: 'explorer', title: 'سايح', desc: 'العب 6 ألعاب مختلفة', stat: 'distinctGames', goal: 6, xp: 80 },
  { id: 'all-games', title: 'خبير الخبصة', desc: 'العب كل الألعاب', stat: 'distinctGames', goal: 20, xp: 300, grants: 'خبير خبصة' },
  { id: 'social', title: 'ابن ناس', desc: 'العب مع 10 أشخاص مختلفين', stat: 'distinctMates', goal: 10, xp: 80 },
  { id: 'sneaky', title: 'زي الزيبق', desc: 'إنت برا وما انكشفت 5 مرات', stat: 'outsiderEscaped', goal: 5, xp: 100, grants: 'زي الزيبق' },
  { id: 'detective', title: 'شرلوك الحارة', desc: 'اكشف اللي برا 15 مرة', stat: 'caughtOutsider', goal: 15, xp: 100, grants: 'شرلوك الحارة' },
  { id: 'master-liar', title: 'كذّاب محترف', desc: 'خلّي 15 واحد يصدّقوا كذبك', stat: 'fooled', goal: 15, xp: 120, grants: 'كذّاب محترف' },
  { id: 'innocent', title: 'بريء والله', desc: 'كمتهم بريء، اهرب من المحقق 3 مرات', stat: 'suspectEscaped', goal: 3, xp: 100 },
  { id: 'artist', title: 'بيكاسو الحارة', desc: 'اجمع 10 أصوات على رسماتك', stat: 'artVotes', goal: 10, xp: 100, grants: 'بيكاسو الحارة' },
  { id: 'comedian', title: 'مهضوم', desc: 'اجمع 20 صوت على تعليقاتك', stat: 'laughVotes', goal: 20, xp: 120, grants: 'المهضوم' },
  { id: 'telepath', title: 'قارئ أفكار', desc: 'طابق أجوبة الشلة 30 مرة', stat: 'brainMatches', goal: 30, xp: 100 },
  { id: 'speedster', title: 'برق', desc: 'سلسلة 5 أجوبة صح ورا بعض', stat: 'bestStreak', goal: 5, xp: 80 },
  { id: 'tycoon', title: 'تاجر شاطر', desc: 'خلّص المزاد وثروتك فوق 2500', stat: 'auctionBest', goal: 2500, xp: 100, grants: 'التاجر' },
  { id: 'lawyer', title: 'محامي الشيطان', desc: 'اربح 3 قضايا كمحامي', stat: 'casesWon', goal: 3, xp: 100 },
  { id: 'party-king', title: 'ملك الحفلة', desc: 'اربح حفلة خبصة كاملة', stat: 'partyWins', goal: 1, xp: 150, grants: 'ملك الحفلة' },
  { id: 'eagle-eye', title: 'عين الصقر', desc: 'جاوب 25 سؤال صح بشاهد عيان', stat: 'eyeCorrect', goal: 25, xp: 100, grants: 'عين الصقر' },
  { id: 'teammate', title: 'توأم روح', desc: 'لاقي شريكك 5 مرات بمين من جماعتي', stat: 'handshakes', goal: 5, xp: 100 },
];

/** stats that keep the maximum instead of a sum */
export const MAX_STATS = new Set(['bestStreak', 'auctionBest']);

export const LEVEL_TITLES: { level: number; title: string }[] = [
  { level: 1, title: 'ضيف جديد' },
  { level: 3, title: 'ابن الحارة' },
  { level: 6, title: 'نجم السطوح' },
  { level: 10, title: 'ملك القعدة' },
  { level: 15, title: 'أسطورة خبصة' },
  { level: 25, title: 'خبّيص أعظم' },
];

export function availableTitles(level: number, achievements: readonly string[]): string[] {
  const out = LEVEL_TITLES.filter((t) => t.level <= level).map((t) => t.title);
  for (const a of ACHIEVEMENTS) if (a.grants && achievements.includes(a.id)) out.push(a.grants);
  return out;
}
