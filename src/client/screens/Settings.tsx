import { useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Skyline } from '../art/Skyline.tsx';
import { prefs, type Prefs } from '../lib/prefs.ts';
import { back } from '../lib/router.ts';
import { useStore } from '../lib/store.ts';
import { Btn } from '../ui/kit.tsx';

function Slider({ label, k }: { label: string; k: 'music' | 'sfx' | 'voice' }) {
  const v = useStore(prefs, (p) => p[k]);
  return (
    <div className="set-row">
      <label htmlFor={k}>{label}</label>
      <input id={k} type="range" className="slider" min={0} max={1} step={0.05} value={v} style={{ ['--p' as string]: `${v * 100}%` }} onChange={(e) => prefs.set((p) => ({ ...p, [k]: Number(e.target.value) }))} onPointerUp={() => k === 'sfx' && sfx('coin')} />
      <span className="ltr">{Math.round(v * 100)}%</span>
    </div>
  );
}

function Toggle({ label, k }: { label: string; k: 'haptics' | 'intro' }) {
  const v = useStore(prefs, (p) => p[k]);
  return (
    <div className="set-row">
      <span>{label}</span>
      <button className="switch" role="switch" aria-checked={v} aria-label={label} onClick={() => prefs.set((p) => ({ ...p, [k]: !v }))} />
    </div>
  );
}

export default function Settings() {
  const q = useStore(prefs, (p) => p.quality);
  const mic = useStore(prefs, (p) => p.micDevice);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices?.().then((d) => setDevices(d.filter((x) => x.kind === 'audioinput' && x.label))).catch(() => {});
  }, []);
  const setQ = (quality: Prefs['quality']) => {
    prefs.set((p) => ({ ...p, quality }));
    document.documentElement.classList.toggle('lowfx', quality === 'low');
  };
  return (
    <div className="screen settings bg-dim">
      <Skyline className="bg-fixed" lights={false} />
      <div className="page narrow">
        <header className="page-head">
          <Btn icon="back" kind="night" size="sm" aria-label="رجوع" sound="back" onClick={() => back('/')} />
          <h1>الإعدادات</h1>
        </header>
        <section className="paper pad stack">
          <h3>الصوت</h3>
          <Slider label="الموسيقى" k="music" />
          <Slider label="المؤثرات" k="sfx" />
          <Slider label="أصوات الشلة (الدردشة الصوتية)" k="voice" />
          {devices.length > 0 && (
            <div className="set-row">
              <label htmlFor="mic">المايك</label>
              <select id="mic" className="field" value={mic ?? ''} onChange={(e) => prefs.set((p) => ({ ...p, micDevice: e.target.value || null }))}>
                <option value="">الافتراضي</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>
        <section className="paper pad stack">
          <h3>الشكل والأداء</h3>
          <div className="set-row">
            <span>جودة الرسومات</span>
            <div className="seg">
              {(['auto', 'high', 'low'] as const).map((x) => (
                <button key={x} aria-pressed={q === x} onClick={() => setQ(x)}>
                  {x === 'auto' ? 'تلقائي' : x === 'high' ? 'عالية' : 'خفيفة'}
                </button>
              ))}
            </div>
          </div>
          <Toggle label="اهتزاز الموبايل" k="haptics" />
          <Toggle label="مقدمة الشعار" k="intro" />
        </section>
        <section className="paper pad stack credits">
          <h3>عن خبصة</h3>
          <p>خبصة 2.0 — لعبة جماعية عربية. كل الرسومات والشخصيات والموسيقى معمولة خصيصاً للعبة.</p>
          <p className="muted">الخطوط: Marhey و Baloo Bhaijaan 2 (رخصة SIL OFL). صور "مين برا الصورة؟" من Wikimedia Commons برخص حرة، والإسناد بيطلع مع كل صورة.</p>
          <p className="muted">بوسترات ولقطات الأفلام والمسلسلات والكرتون من TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          <a className="tmdb-badge" href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>
          <p className="muted">ما في أي دفع بفلوس حقيقية. مصاري المزاد وهمية.</p>
        </section>
      </div>
    </div>
  );
}
