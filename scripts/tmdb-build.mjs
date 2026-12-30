// content/tmdb-raw.json (from scripts/tmdb.mjs) → content/tmdb-posters.json + content/picture-tmdb.json
import { readFileSync, writeFileSync } from 'node:fs';
const raw = JSON.parse(readFileSync('content/tmdb-raw.json', 'utf8'));
const DROP = new Set(['بلوتو']); // poster belongs to another show
const posters = {};
for (const [w, p] of Object.entries(raw.posters)) if (!DROP.has(w)) posters[w] = p;
writeFileSync('content/tmdb-posters.json', JSON.stringify(posters));
// hand-picked look-alike pairs: [category, majority, outsider]
const PAIRS = `movies|فروزن|موانا
movies|توي ستوري|السيارات
movies|شريك|القط ذو الحذاء
movies|نيمو|البحث عن دوري
movies|علاء الدين|الجميلة والوحش
movies|سندريلا|الجميلة النائمة
movies|باتمان|جوكر
movies|سبايدر مان|عبر عالم العنكبوت
movies|آيرون مان|كابتن أمريكا
movies|ثور|بلاك بانثر
movies|سوبرمان|وندر وومن
movies|هاري بوتر|سيد الخواتم
movies|نارنيا|أليس في بلاد العجائب
movies|إنترستيلر|جاذبية
movies|المريخي|أبولو 13
movies|جوراسيك بارك|كينغ كونغ
movies|ماتريكس|إنسبشن
movies|رامبو|المدمّر
movies|فورست غامب|الخلاص من شاوشانك
movies|كونغ فو باندا|مدغشقر
movies|العصر الجليدي|الديناصور الطيب
movies|زوتوبيا|إنسايد آوت
movies|كوكو|أنكانتو
movies|رابونزل|الحورية الصغيرة
movies|مولان|ريا والتنين الأخير
movies|اللمبي|عسل أسود
movies|ذيب|عمر المختار
movies|تايتانيك|كاست أواي
movies|حرب النجوم|حراس المجرة
tv|باب الحارة|أيام شامية
tv|الهيبة|عروس بيروت
tv|ضيعة ضايعة|الخربة
tv|حريم السلطان|قيامة أرطغرل
tv|نور|سنوات الضياع
tv|بريكنغ باد|بيكي بلايندرز
tv|فريندز|كيف قابلت أمكم
tv|ذا أوفيس|بروكلين ناين ناين
tv|لا كاسا دي بابيل|لعبة الحبار
tv|سترينجر ثينغز|دارك
tv|شيرلوك|دكتور هو
tv|دكتور هاوس|غريز أناتومي
tv|طاش ما طاش|درب الزلق
tv|الكبير أوي|جعفر العمدة
tv|ستار أكاديمي|أراب غوت تالنت
tv|صراع العروش|الزير سالم
cartoons|توم وجيري|النمر الوردي
cartoons|سبونج بوب|غامبول
cartoons|المحقق كونان|القناص
cartoons|كابتن ماجد|الكابتن رابح
cartoons|غرندايزر|هزيم الرعد
cartoons|السنافر|باربابابا
cartoons|بوكيمون|أبطال الديجيتال
cartoons|عدنان ولينا|جزيرة الكنز
cartoons|سالي|ريمي
cartoons|هايدي|فلونة
cartoons|ون بيس|ناروتو
cartoons|ماشا والدب|بيبا بيغ
cartoons|باو باترول|روبوكار بولي
cartoons|سكوبي دو|كاسبر
cartoons|ميكي ماوس|دك تيلز
cartoons|فتيات القوة|الدعسوقة والقط الأسود
cartoons|مختبر دكستر|جيمي نيوترون
cartoons|فينياس وفيرب|غرافيتي فولز
cartoons|بلوي|الخروف شون
cartoons|دورا|ليتل أينشتاين`.split('\n').map((l) => l.split('|'));
const credit = (w) => ({ a: 'TMDB', l: 'TMDB', u: `https://www.themoviedb.org/${raw.meta[w].type}/${raw.meta[w].id}` });
const out = [];
const missing = [];
for (const [c, a, b] of PAIRS) {
  const sa = raw.stills[a]?.[0];
  const sb = raw.stills[b]?.[0];
  if (!sa || !sb) {
    missing.push(`${a}/${b}`);
    continue;
  }
  out.push({ c, d: 'medium', a, b, ka: `tmdb:${sa}`, kb: `tmdb:${sb}`, m: 'normal', ca: credit(a), cb: credit(b) });
}
writeFileSync('content/picture-tmdb.json', JSON.stringify(out));
console.log('posters', Object.keys(posters).length, 'pairs', out.length, 'missing', missing.join(', ') || '-');
