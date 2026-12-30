import { useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import { Skyline } from '../art/Skyline.tsx';
import { GAMES, isGameId } from '../../shared/games.ts';
import { ACHIEVEMENTS } from '../../shared/progression.ts';
import { api } from '../lib/api.ts';
import { back, go } from '../lib/router.ts';
import { logout, me, type Me } from '../lib/session.ts';
import { useStore } from '../lib/store.ts';
import { toast } from '../lib/toast.ts';
import { Btn, Sheet } from '../ui/kit.tsx';

interface Match { id: string; game: string; at: number; players: number; place: number; score: number; xp: number; won: number }

function Account({ open, onClose, mode }: { open: boolean; onClose: () => void; mode: 'register' | 'login' }) {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      me.set(await api<Me>(mode === 'register' ? '/register' : '/login', { body: { username: u, password: p } }));
      sfx('good');
      toast(mode === 'register' ? 'صار عندك حساب! تقدمك محفوظ.' : 'أهلين فيك من جديد!', 'good');
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} label="حساب">
      <h2>{mode === 'register' ? 'احفظ تقدمك بحساب' : 'دخول'}</h2>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="lbl" htmlFor="un">
          اسم المستخدم (إنجليزي)
        </label>
        <input id="un" className="field" dir="ltr" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" autoCapitalize="none" />
        <label className="lbl" htmlFor="pw">
          كلمة السر (8 أحرف على الأقل)
        </label>
        <input id="pw" className="field" dir="ltr" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
        {mode === 'register' && <p className="muted">كل مستواك وإنجازاتك كضيف بتنتقل للحساب.</p>}
        {err && <p className="err">{err}</p>}
        <Btn type="submit" kind="tomato" size="lg" className="block" disabled={busy}>
          {mode === 'register' ? 'اعمل الحساب' : 'ادخل'}
        </Btn>
      </form>
    </Sheet>
  );
}

export default function Profile() {
  const user = useStore(me)!;
  const [hist, setHist] = useState<Match[] | null>(null);
  const [acc, setAcc] = useState<'register' | 'login' | null>(null);
  useEffect(() => {
    api<Match[]>('/history').then(setHist).catch(() => setHist([]));
  }, []);
  const owned = new Set(user.achievements.map((a) => a.id));
  const pct = Math.round((user.levelInto / user.levelNeed) * 100);
  const s = user.stats;
  return (
    <div className="screen profile bg-dim">
      <Skyline className="bg-fixed" lights={false} />
      <div className="page">
        <header className="page-head">
          <Btn icon="back" kind="night" size="sm" aria-label="رجوع" sound="back" onClick={() => back('/')} />
          <h1>بروفايلي</h1>
        </header>
        <section className="profile-hero paper">
          <Character avatar={user.avatar} expr="win" size={140} />
          <div className="grow">
            <h2>
              <bdi>{user.name}</bdi>
            </h2>
            {user.title && <span className="chip saffron">{user.title}</span>}
            <div className="level">
              <span className="level-badge">{user.level}</span>
              <div className="xpbar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <i style={{ width: `${pct}%` }} />
              </div>
              <small className="ltr">
                {user.levelInto}/{user.levelNeed} XP
              </small>
            </div>
            <div className="row">
              <Btn size="sm" kind="rose" icon="palette" onClick={() => go('/studio')}>
                عدّل شخصيتي
              </Btn>
              {user.guest ? (
                <>
                  <Btn size="sm" kind="mint" icon="lock" onClick={() => setAcc('register')}>
                    احفظ بحساب
                  </Btn>
                  <Btn size="sm" kind="stone" onClick={() => setAcc('login')}>
                    عندي حساب
                  </Btn>
                </>
              ) : (
                <Btn size="sm" kind="stone" icon="logout" onClick={() => logout().then(() => go('/'))}>
                  اطلع
                </Btn>
              )}
            </div>
          </div>
        </section>
        <section className="stat-row">
          {[
            ['ألعاب', s.matches ?? 0],
            ['فوز', s.wins ?? 0],
            ['كشفت اللي برا', s.caughtOutsider ?? 0],
            ['ضحكت عليهم', s.fooled ?? 0],
            ['حفلات ربحتها', s.partyWins ?? 0],
          ].map(([k, v]) => (
            <div key={k} className="stat paper">
              <b>{v}</b>
              <span>{k}</span>
            </div>
          ))}
        </section>
        <h2 className="sec-title">الإنجازات</h2>
        <section className="ach-grid">
          {ACHIEVEMENTS.map((a) => {
            const have = owned.has(a.id);
            const prog = Math.min(a.goal, a.stat === 'distinctGames' ? Object.keys(s).filter((k) => k.startsWith('g:')).length : (s[a.stat] ?? 0));
            return (
              <div key={a.id} className={`ach ${have ? 'have' : ''}`}>
                <div className="ach-ico">
                  <Icon name={have ? 'star' : 'lock'} />
                </div>
                <div>
                  <b>{a.title}</b>
                  <p>{a.desc}</p>
                  {!have && (
                    <small className="ltr">
                      {prog}/{a.goal}
                    </small>
                  )}
                  {a.grants && <small> · لقب: {a.grants}</small>}
                </div>
              </div>
            );
          })}
        </section>
        <h2 className="sec-title">آخر الألعاب</h2>
        <section className="history paper">
          {hist === null && <p className="empty">لحظة...</p>}
          {hist?.length === 0 && <p className="empty">لسا ما لعبت. يلا!</p>}
          {hist?.map((h) => (
            <div key={h.id} className="hist-row">
              <span className={`place p${Math.min(h.place, 4)}`}>{h.place}</span>
              <b>{isGameId(h.game) ? GAMES[h.game].name : h.game}</b>
              <span className="muted">{h.players} لاعبين</span>
              <span className="chip">+{h.xp} XP</span>
              <small className="muted">{new Date(h.at).toLocaleDateString('ar-JO')}</small>
            </div>
          ))}
        </section>
      </div>
      <Account open={!!acc} mode={acc ?? 'register'} onClose={() => setAcc(null)} />
    </div>
  );
}
