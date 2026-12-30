/**
 * The game catalogue: presentation metadata + settings schema, shared by client and server.
 * No secret content lives here. Adding a game = add an id here, an engine in src/engine/modes,
 * and a screen in src/client/games.
 */

export const GAME_IDS = [
  // the original KHABSA modes (rules preserved, see docs/GAME_RULES.md)
  'outsider',
  'odd-question',
  'outsider-picture',
  'outsider-draw',
  'most-likely',
  'taboo',
  'speed-quiz',
  'draw-guess',
  // expansion
  'innocent-suspect',
  'believe-lie',
  'cursed-word',
  'drawing-chaos',
  'secret-mission',
  'court',
  'auction',
  'same-brain',
  'make-laugh',
  'five-seconds',
  // KHABSA originals
  'my-people',
  'eyewitness',
] as const;
export type GameId = (typeof GAME_IDS)[number];
export const isGameId = (v: unknown): v is GameId => typeof v === 'string' && (GAME_IDS as readonly string[]).includes(v);

export type SettingField =
  | { key: string; label: string; type: 'number'; min: number; max: number; step?: number; default: number; unit?: string }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[]; default: string }
  | { key: string; label: string; type: 'boolean'; default: boolean };

export type GameSettings = Record<string, number | string | boolean>;

export type Family = 'deception' | 'drawing' | 'words' | 'laughs' | 'brains' | 'strategy';

export interface GameMeta {
  id: GameId;
  name: string;
  nameEn: string;
  tagline: string;
  /** how to play, short lines in Jordanian Arabic */
  rules: string[];
  min: number;
  max: number;
  minutes: number;
  family: Family;
  /** the game is played by talking (voice chat or same room) */
  talky: boolean;
  /** [main, accent, deep] colours of the game's identity */
  colors: [string, string, string];
  origin: 'classic' | 'expansion' | 'original';
  settings: SettingField[];
}

const rounds = (def: number, min = 1, max = 10, label = 'عدد الجولات'): SettingField => ({ key: 'rounds', label, type: 'number', min, max, default: def });
const secs = (key: string, label: string, def: number, min: number, max: number, step = 5): SettingField => ({ key, label, type: 'number', min, max, step, default: def, unit: 'ثانية' });
const difficulty: SettingField = {
  key: 'difficulty',
  label: 'الصعوبة',
  type: 'select',
  options: [
    { value: 'mixed', label: 'مخلوط' },
    { value: 'easy', label: 'سهل' },
    { value: 'medium', label: 'متوسط' },
    { value: 'hard', label: 'صعب' },
  ],
  default: 'mixed',
};
export const category = (def = 'any'): SettingField => ({ key: 'category', label: 'التصنيف', type: 'select', options: [], default: def });

export const GAMES: Record<GameId, GameMeta> = {
  outsider: {
    id: 'outsider',
    name: 'مين برا السالفة؟',
    nameEn: 'Out of the Loop',
    tagline: 'كلكم بتعرفوا الكلمة... إلا واحد عامل حاله فاهم',
    rules: [
      'كل واحد بيشوف بطاقته لحاله: يا الكلمة السرية، يا "إنت برا السالفة".',
      'بالدور، اللعبة بتختار مين يسأل مين سؤال عن الكلمة. جاوبوا بدون ما تفضحوها.',
      'لما الكل يكبس "جاهز للتصويت"، صوّتوا سراً على اللي شاكّين فيه.',
      'بعد التصويت، اللي برا السالفة إله فرصة أخيرة يخمّن الكلمة من 12 خيار.',
      'تصويت صح +1، برّا ما انكشف +2، تخمين صح +1. التعادل لصالح اللي برا.',
    ],
    min: 3,
    max: 12,
    minutes: 10,
    family: 'deception',
    talky: true,
    colors: ['#FF5A36', '#FFD23F', '#7A1E0E'],
    origin: 'classic',
    settings: [
      rounds(3),
      category(),
      difficulty,
      { key: 'outsiders', label: 'عدد اللي برا', type: 'number', min: 1, max: 3, default: 1 },
      { key: 'categoryHint', label: 'اعرض التصنيف للي برا', type: 'boolean', default: true },
      secs('turnSeconds', 'وقت كل سؤال', 30, 10, 120),
      secs('discussSeconds', 'وقت النقاش', 60, 15, 300, 15),
      secs('voteSeconds', 'وقت التصويت', 30, 10, 120),
    ],
  },
  'odd-question': {
    id: 'odd-question',
    name: 'مين الأطرش بالزفة؟',
    nameEn: 'Deaf at the Wedding',
    tagline: 'سؤال للكل... وسؤال ثاني لواحد مش داري',
    rules: [
      'كلكم بتاخدوا نفس السؤال، إلا واحد بياخد سؤال قريب بس مختلف، وما بيعرف.',
      'كل واحد بيكتب جوابه سراً.',
      'بعدين بينكشف سؤال الأغلبية مع كل الأجوبة. مين جوابه مش راكب؟',
      'ناقشوا وصوّتوا. تصويت صح +1، والأطرش اللي ما انكشف +2.',
    ],
    min: 3,
    max: 12,
    minutes: 8,
    family: 'deception',
    talky: false,
    colors: ['#FF7AA2', '#FFE5A8', '#6B1238'],
    origin: 'classic',
    settings: [rounds(4), category(), difficulty, secs('answerSeconds', 'وقت الجواب', 45, 15, 120), secs('discussSeconds', 'وقت النقاش', 60, 15, 300, 15), secs('voteSeconds', 'وقت التصويت', 30, 10, 120)],
  },
  'outsider-picture': {
    id: 'outsider-picture',
    name: 'مين برا الصورة؟',
    nameEn: 'Odd Picture Out',
    tagline: 'كلكم شايفين نفس الصورة... متأكدين؟',
    rules: [
      'الأغلبية بتشوف نفس الصورة، وواحد بيشوف صورة شبهها... وما حدا بيقلّه.',
      'بالدور، كل واحد بيوصف صورته بكلمة أو جملة بدون ما يفضحها.',
      'صوّتوا على اللي وصفه غريب. بعدها اللي برا بيخمّن صورة الأغلبية من 6 خيارات.',
      'سهل: اللي برا بيعرف إنه برا وما معه صورة. صعب: الصورتين شبه بعض كثير.',
      'تصويت صح +1، برّا ما انكشف +2، تخمين صح +1.',
    ],
    min: 3,
    max: 12,
    minutes: 10,
    family: 'deception',
    talky: true,
    colors: ['#49C6E5', '#FFF3B0', '#0D3B52'],
    origin: 'classic',
    settings: [
      rounds(3),
      category(),
      {
        key: 'mode',
        label: 'الصعوبة',
        type: 'select',
        options: [
          { value: 'easy', label: 'سهل (بدون صورة)' },
          { value: 'normal', label: 'عادي (صورة قريبة)' },
          { value: 'hard', label: 'صعب (فرق بسيط)' },
        ],
        default: 'normal',
      },
      secs('turnSeconds', 'وقت كل وصف', 25, 10, 120),
      secs('discussSeconds', 'وقت النقاش', 60, 15, 300, 15),
      secs('voteSeconds', 'وقت التصويت', 30, 10, 120),
    ],
  },
  'outsider-draw': {
    id: 'outsider-draw',
    name: 'مين برا الرسمة؟',
    nameEn: 'Fake Artist',
    tagline: 'لوحة وحدة، كل واحد خط... وواحد بيخبّص',
    rules: [
      'الكل بياخد نفس الكلمة إلا واحد برا الرسمة.',
      'بالدور وبترتيب عشوائي، كل واحد بيرسم خط واحد بس، بلونه، على نفس اللوحة.',
      'ارسم خط بيبيّن إنك بتعرف الكلمة... بس مش واضح لدرجة إنه اللي برا يعرفها!',
      'صوّتوا على صاحب الخط المشبوه. بعدها اللي برا بيخمّن الكلمة من 6 خيارات.',
      'تصويت صح +1، برّا ما انكشف +2، تخمين صح +1.',
    ],
    min: 3,
    max: 11,
    minutes: 10,
    family: 'drawing',
    talky: false,
    colors: ['#FFB627', '#3DDC97', '#5C3A00'],
    origin: 'classic',
    settings: [
      rounds(3, 1, 8),
      category(),
      difficulty,
      { key: 'categoryHint', label: 'اعرض التصنيف للي برا', type: 'boolean', default: true },
      { key: 'laps', label: 'أقل عدد خطوط لكل لاعب', type: 'number', min: 1, max: 3, default: 2 },
      secs('turnSeconds', 'وقت كل خط', 20, 10, 60),
      secs('discussSeconds', 'وقت النقاش', 60, 15, 300, 15),
      secs('voteSeconds', 'وقت التصويت', 30, 10, 120),
    ],
  },
  'most-likely': {
    id: 'most-likely',
    name: 'مين غالباً؟',
    nameEn: 'Most Likely To',
    tagline: 'مين فينا غالباً... كلكم بتعرفوا الجواب',
    rules: ['بيطلع سؤال مثل "مين غالباً بنام بنص الطلعة؟".', 'كل واحد بيصوّت على واحد من الشلة (مسموح لحالك إذا صادق).', 'اللي صوّت مع الأغلبية +1، وصاحب أكثر أصوات بياخد اللقب.'],
    min: 3,
    max: 12,
    minutes: 6,
    family: 'laughs',
    talky: false,
    colors: ['#FFD23F', '#FF5A36', '#5E4300'],
    origin: 'classic',
    settings: [rounds(8, 1, 20), category(), { key: 'anonymous', label: 'تصويت مخفي', type: 'boolean', default: true }, secs('voteSeconds', 'وقت التصويت', 20, 10, 60)],
  },
  taboo: {
    id: 'taboo',
    name: 'ممنوع تحكي!',
    nameEn: 'Forbidden Words',
    tagline: 'اشرح الكلمة... بس إياك تقول الممنوع',
    rules: [
      'بتتقسموا فريقين. الشارح بيشوف الكلمة والكلمات الممنوعة.',
      'فريقه بيخمّن بالصوت أو بالكتابة. الكتابة الصح بتنحسب لحالها.',
      'كل كلمة صح +1 للفريق. الفريق الثاني بيراقب، وإذا الشارح قال ممنوع بيكبسوا "ممنوع!" وبتنخصم نقطة.',
      'الأدوار بتلف على الكل.',
    ],
    min: 4,
    max: 12,
    minutes: 12,
    family: 'words',
    talky: true,
    colors: ['#E8364F', '#FFC2C2', '#5A0A16'],
    origin: 'classic',
    settings: [{ key: 'turnsPerPlayer', label: 'مرات الشرح لكل لاعب', type: 'number', min: 1, max: 4, default: 1 }, category(), difficulty, secs('turnSeconds', 'وقت الدور', 60, 30, 180, 10), { key: 'maxSkips', label: 'عدد التخطيات بالدور', type: 'number', min: 0, max: 10, default: 3 }],
  },
  'speed-quiz': {
    id: 'speed-quiz',
    name: 'تحدي السرعة',
    nameEn: 'Speed Quiz',
    tagline: 'مين أسرع مخ بالشلة؟',
    rules: ['سؤال وأربع خيارات للكل بنفس اللحظة.', 'الجواب الصح 100 نقطة + لحد 50 بونص سرعة.', 'أول جواب صح +25، وكل جواب صح ورا بعض بيزيد السلسلة +10 (لحد 50).', 'السيرفر هو اللي بيحسب الوقت. ما في غش.'],
    min: 1,
    max: 12,
    minutes: 5,
    family: 'brains',
    talky: false,
    colors: ['#3DDC97', '#E6FF6B', '#08452E'],
    origin: 'classic',
    settings: [rounds(10, 5, 30, 'عدد الأسئلة'), category(), difficulty, secs('questionSeconds', 'وقت السؤال', 15, 5, 30, 1)],
  },
  'draw-guess': {
    id: 'draw-guess',
    name: 'ارسم وخمّن',
    nameEn: 'Draw & Guess',
    tagline: 'ارسمها... حتى لو طلعت خبصة',
    rules: ['كل جولة، كل واحد بيرسم مرة. الرسّام بيختار كلمة من 3.', 'الباقي بيكتبوا تخمينهم. التخمين الصح بينخفى عن الباقي.', 'كل ما خمّنت أسرع، نقاطك أكثر. والرسّام بياخد 25 على كل واحد خمّن.', 'مع الوقت بتنكشف حروف كتلميح.'],
    min: 2,
    max: 12,
    minutes: 12,
    family: 'drawing',
    talky: false,
    colors: ['#2EC4B6', '#FFE066', '#0B4540'],
    origin: 'classic',
    settings: [rounds(2, 1, 5), category(), difficulty, secs('drawSeconds', 'وقت الرسم', 80, 30, 180, 10)],
  },
  'innocent-suspect': {
    id: 'innocent-suspect',
    name: 'المتهم البريء',
    nameEn: 'The Innocent Suspect',
    tagline: 'الكل بيعرف شو صار... إلا المتهم',
    rules: [
      'في جريمة خبيصة. المحقق والشهود بيعرفوا التفاصيل: وين، بشو، وإمتى.',
      'المتهم البريء بيعرف عنوان القضية بس، ولازم يدافع عن حاله كأنه شاهد.',
      'المحقق بيختار مين يستجوب. كل استجواب إله وقت.',
      'بالآخر المحقق بيتهم واحد. إذا مسك المتهم: المحقق +3 وكل شاهد +1. إذا غلط: المتهم +3.',
      'المتهم إله فرصة يخمّن تفصيلة من القضية ويكسب +1.',
    ],
    min: 4,
    max: 10,
    minutes: 10,
    family: 'deception',
    talky: true,
    colors: ['#C9A227', '#F4E9D8', '#241A0B'],
    origin: 'expansion',
    settings: [rounds(3, 1, 8), { key: 'questions', label: 'عدد الاستجوابات', type: 'number', min: 3, max: 12, default: 6 }, secs('questionSeconds', 'وقت كل استجواب', 30, 15, 90)],
  },
  'believe-lie': {
    id: 'believe-lie',
    name: 'كذبة وصدّقوها',
    nameEn: 'Believe My Lie',
    tagline: 'الحقيقة أغرب من الخيال... أو العكس',
    rules: [
      'بيطلع سؤال غريب جوابه حقيقي.',
      'كل واحد بيكتب جواب مزيّف مقنع.',
      'بتنخلط كل الأجوبة مع الجواب الصح، وكل واحد بيختار اللي بصدّقه.',
      'لقيت الحقيقة +2، وكل واحد صدّق كذبتك +1.',
    ],
    min: 3,
    max: 10,
    minutes: 10,
    family: 'laughs',
    talky: false,
    colors: ['#7BD389', '#FFF1D0', '#17402A'],
    origin: 'expansion',
    settings: [rounds(5, 3, 10), secs('writeSeconds', 'وقت الكتابة', 50, 20, 120), secs('pickSeconds', 'وقت الاختيار', 25, 10, 60)],
  },
  'cursed-word': {
    id: 'cursed-word',
    name: 'الكلمة الملعونة',
    nameEn: 'Cursed Word',
    tagline: 'الكل شايف كلمتك... إلا إنت',
    rules: [
      'كل واحد إله كلمة ملعونة، الكل بيشوفها إلا هو.',
      'احكوا بالصوت عن موضوع الجولة، وحاولوا تخلّوا الثانيين يقولوا كلماتهم.',
      'إذا حدا قال كلمته، اكبس "قالها!" والباقي بيأكدوا خلال 10 ثواني.',
      'بلاغ مأكد: إنت +2 وهو بيخسر قلب وبياخد كلمة جديدة. بلاغ كاذب: -1.',
      'آخر الجولة: كل قلب باقي +1.',
    ],
    min: 3,
    max: 10,
    minutes: 8,
    family: 'words',
    talky: true,
    colors: ['#9B5DE5', '#F15BB5', '#2A0F45'],
    origin: 'expansion',
    settings: [rounds(2, 1, 5), secs('roundSeconds', 'وقت الجولة', 180, 60, 420, 30), { key: 'lives', label: 'عدد القلوب', type: 'number', min: 1, max: 5, default: 3 }],
  },
  'drawing-chaos': {
    id: 'drawing-chaos',
    name: 'خربط الرسمة',
    nameEn: 'Drawing Chaos',
    tagline: 'جملة ← رسمة ← تخمين ← رسمة ← خبصة',
    rules: [
      'كل واحد بيكتب جملة (أو بياخد وحدة جاهزة).',
      'الجملة بتنتقل للي بعدك يرسمها، والرسمة للي بعده يكتب شو شايف، وهيك.',
      'بالآخر بتنكشف كل سلسلة من أولها لآخرها... وبتشوفوا قديش خربطتوا.',
      'صوّتوا لأحلى رسمة وأحلى تخمين. كل صوت +1، والسلسلة اللي وصلت سليمة +2 للكل فيها.',
    ],
    min: 3,
    max: 10,
    minutes: 12,
    family: 'drawing',
    talky: false,
    colors: ['#FF8C42', '#B8F2E6', '#4A1C00'],
    origin: 'expansion',
    settings: [secs('writeSeconds', 'وقت الكتابة', 40, 20, 90), secs('drawSeconds', 'وقت الرسم', 70, 30, 150, 10), { key: 'steps', label: 'طول السلسلة', type: 'number', min: 3, max: 10, default: 6 }],
  },
  'secret-mission': {
    id: 'secret-mission',
    name: 'المهمة السرية',
    nameEn: 'Secret Mission',
    tagline: 'نفّذ مهمتك... وما حدا ينتبه',
    rules: [
      'كل واحد بياخد مهمة سرية (مثلاً: خلّي حدا يقول "منسف").',
      'احكوا عن موضوع الجولة بالصوت، ونفّذوا مهماتكم بهدوء.',
      'إذا شكّيت بحدا، اكشفه واختار مهمته من 4: صح +2 وبتحرقله المهمة، غلط -1.',
      'بالآخر كل اللي قال "خلّصت" بيعرض مهمته والباقي بيصوّتوا إذا فعلاً نفّذها: +3.',
    ],
    min: 3,
    max: 10,
    minutes: 10,
    family: 'deception',
    talky: true,
    colors: ['#1B998B', '#F7E733', '#032621'],
    origin: 'expansion',
    settings: [rounds(2, 1, 4), secs('roundSeconds', 'وقت الحكي', 240, 60, 600, 30)],
  },
  court: {
    id: 'court',
    name: 'محكمة خبصة',
    nameEn: 'Khabsa Court',
    tagline: 'محكمة! المتهم أكل آخر حبة قطايف',
    rules: [
      'في قضية مضحكة ومتهم من الشلة. في مدعي عام، ومحامي، والباقي هيئة محلفين.',
      'المدعي والمحامي معهم بطاقات أدلة، بيرموها وهم بيحكوا.',
      'كل واحد إله وقته: الادعاء، الدفاع، وكلمة أخيرة للمتهم.',
      'المحلفين بيصوّتوا: مذنب ولا بريء؟ إذا مذنب: المدعي +3. إذا بريء: المحامي +3 والمتهم +2. المحلّف اللي مع الأغلبية +1.',
    ],
    min: 4,
    max: 10,
    minutes: 12,
    family: 'laughs',
    talky: true,
    colors: ['#8C1C13', '#E7D7C1', '#2B0603'],
    origin: 'expansion',
    settings: [rounds(3, 1, 8), secs('speechSeconds', 'وقت المرافعة', 45, 20, 120), secs('voteSeconds', 'وقت التصويت', 20, 10, 60)],
  },
  auction: {
    id: 'auction',
    name: 'مزاد المجانين',
    nameEn: 'Crazy Auction',
    tagline: 'مين بيدفع 300 دينار على كندرة جدّو؟',
    rules: [
      'كل واحد بيبلّش بـ 1000 دينار خبصة (مصاري وهمية، ما في فلوس حقيقية).',
      'بيطلع غرض غريب. قيمته الحقيقية مخفية، وفي واحد منكم بياخد تلميح سري عنه.',
      'زاودوا! كل مزايدة بترجع العدّاد. آخر واحد زاود بياخده.',
      'في أغراض بتطلع كنز وفي أغراض بتطلع خسارة. جمّع مجموعات كاملة لبونص.',
      'بالآخر: المصاري + قيمة الأغراض + البونص. الأغنى بيربح.',
    ],
    min: 2,
    max: 10,
    minutes: 10,
    family: 'strategy',
    talky: false,
    colors: ['#F2A541', '#2E294E', '#3A2200'],
    origin: 'expansion',
    settings: [rounds(10, 6, 16, 'عدد الأغراض'), secs('bidSeconds', 'وقت المزايدة', 10, 6, 20, 1), { key: 'startCash', label: 'مصاري البداية', type: 'number', min: 500, max: 3000, step: 100, default: 1000 }],
  },
  'same-brain': {
    id: 'same-brain',
    name: 'نفس المخ',
    nameEn: 'Same Brain',
    tagline: 'فكّر زي الشلة... مش زي حالك',
    rules: [
      'بيطلع سؤال مثل "أكلة بتنطبخ بالجميد".',
      'كل واحد بيكتب جواب لحاله.',
      'كل واحد كتب نفس جوابك بيعطيك نقطة. الإملاء مش مهم، بنفهمها.',
      'إذا شايفين جوابين نفس الإشي، اطلبوا دمجهم والأغلبية بتقرر.',
    ],
    min: 3,
    max: 12,
    minutes: 8,
    family: 'brains',
    talky: false,
    colors: ['#FF6F91', '#C9F2C7', '#4D0F22'],
    origin: 'expansion',
    settings: [rounds(6, 3, 12), secs('answerSeconds', 'وقت الجواب', 30, 10, 90)],
  },
  'make-laugh': {
    id: 'make-laugh',
    name: 'اضحكني إذا بتقدر',
    nameEn: 'Make Me Laugh',
    tagline: 'اكتب أهضم تعليق... والشلة بتحكم',
    rules: ['بتطلع رسمة أو موقف غريب.', 'كل واحد بيكتب تعليق مضحك عليه.', 'التعليقات بتطلع بدون أسماء والكل بيصوّت (مش لحاله).', 'كل صوت +1، وإذا الكل صوّتلك +3 بونص "فرطتنا ضحك".'],
    min: 3,
    max: 12,
    minutes: 8,
    family: 'laughs',
    talky: false,
    colors: ['#FFD166', '#06D6A0', '#5B3B00'],
    origin: 'expansion',
    settings: [rounds(5, 3, 10), secs('writeSeconds', 'وقت الكتابة', 50, 20, 120), secs('voteSeconds', 'وقت التصويت', 25, 10, 60)],
  },
  'five-seconds': {
    id: 'five-seconds',
    name: 'خمس ثواني',
    nameEn: 'Five Seconds',
    tagline: 'ثلاث أجوبة... بخمس ثواني... يلا!',
    rules: [
      'بالدور، واحد بياخد تحدي مثل "اذكر 3 أنواع جبنة".',
      'معه خمس ثواني يقول ثلاث أجوبة بالصوت.',
      'الباقي بيحكموا: زبط ولا لأ؟',
      'كل جولة الأسئلة بتصعب والنقاط بتزيد.',
    ],
    min: 2,
    max: 12,
    minutes: 8,
    family: 'words',
    talky: true,
    colors: ['#EF476F', '#FFD166', '#4F0F20'],
    origin: 'expansion',
    settings: [rounds(3, 1, 6), secs('answerSeconds', 'وقت الجواب', 5, 3, 15, 1)],
  },
  'my-people': {
    id: 'my-people',
    name: 'مين من جماعتي؟',
    nameEn: 'Who’s With Me?',
    tagline: 'إنت بفريق... بس مين معك؟',
    rules: [
      'اللعبة بتقسمكم سراً فريقين. كل فريق إله كلمة، والكلمتين قراب من بعض.',
      'ولا حدا بيعرف مين بفريقه.',
      'بالدور، كل واحد بيكتب تلميح بكلمة وحدة عن كلمته.',
      'بالآخر كل واحد بيختار شريك سراً. إذا اخترتوا بعض وإنتوا من نفس الفريق: +3 لكل واحد. اخترت حدا من فريقك بس هو ما اختارك: +1.',
    ],
    min: 4,
    max: 12,
    minutes: 8,
    family: 'deception',
    talky: false,
    colors: ['#4CC9F0', '#F72585', '#0A2A4A'],
    origin: 'original',
    settings: [rounds(3, 1, 6), { key: 'clueLaps', label: 'تلميحات لكل لاعب', type: 'number', min: 1, max: 3, default: 2 }, secs('clueSeconds', 'وقت التلميح', 25, 10, 60)],
  },
  eyewitness: {
    id: 'eyewitness',
    name: 'شاهد عيان',
    nameEn: 'Eyewitness',
    tagline: 'شفتها خمس ثواني... شو تذكرت؟',
    rules: ['بتطلع رسمة سطوح مزحومة لثواني بس. ركّزوا!', 'بعدها أسئلة عن تفاصيلها: كم قطة؟ شو لون الدلّة؟ مين كان لابس طربوش؟', 'آخر سؤال: الرسمة بترجع بس في إشي واحد تغيّر. شو هو؟', 'الجواب الصح +100 وبونص سرعة لحد 50.'],
    min: 1,
    max: 12,
    minutes: 6,
    family: 'brains',
    talky: false,
    colors: ['#00B4D8', '#FFB703', '#03304A'],
    origin: 'original',
    settings: [rounds(4, 2, 8), secs('lookSeconds', 'وقت المشاهدة', 7, 3, 15, 1), { key: 'questions', label: 'أسئلة لكل رسمة', type: 'number', min: 2, max: 5, default: 3 }],
  },
};

/** Fill defaults, clamp values to the schema; unknown keys are dropped. `categories` are the valid category slugs. */
export function sanitizeSettings(gameId: GameId, raw: unknown, categories: readonly string[] = []): GameSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: GameSettings = {};
  for (const f of GAMES[gameId].settings) {
    const v = src[f.key];
    if (f.type === 'number') {
      const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : f.default;
      out[f.key] = Math.min(f.max, Math.max(f.min, n));
    } else if (f.type === 'boolean') out[f.key] = typeof v === 'boolean' ? v : f.default;
    else if (f.key === 'category') out[f.key] = typeof v === 'string' && (v === 'any' || categories.includes(v)) ? v : f.default;
    else out[f.key] = typeof v === 'string' && f.options.some((o) => o.value === v) ? v : f.default;
  }
  return out;
}

/** Shortened settings used when a game runs inside a KHABSA PARTY playlist. */
export function partySettings(gameId: GameId, length: 'short' | 'long'): GameSettings {
  const s = sanitizeSettings(gameId, {});
  const f = length === 'short' ? 0.5 : 0.75;
  const meta = GAMES[gameId].settings.find((x) => x.key === 'rounds');
  if (meta && meta.type === 'number') s.rounds = Math.max(meta.min, Math.round(meta.default * f));
  if (gameId === 'taboo') s.turnsPerPlayer = 1;
  if (gameId === 'draw-guess') s.rounds = 1;
  if (gameId === 'drawing-chaos') s.steps = length === 'short' ? 4 : 5;
  return s;
}

export const FAMILY_NAMES: Record<Family, string> = {
  deception: 'خداع وشك',
  drawing: 'رسم',
  words: 'كلام',
  laughs: 'ضحك',
  brains: 'مخ',
  strategy: 'دهاء',
};
