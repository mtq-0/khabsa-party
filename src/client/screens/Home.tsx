import { useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon, type IconName } from '../art/Icons.tsx';
import { Logo } from '../art/Logo.tsx';
import { Rooftop, Skyline } from '../art/Skyline.tsx';
import type { Avatar, Expression } from '../../shared/characters.ts';
import { isRoomCode } from '../../shared/protocol.ts';
import { api } from '../lib/api.ts';
import { go } from '../lib/router.ts';
import { me } from '../lib/session.ts';
import { useStore } from '../lib/store.ts';
import { Btn, Sheet } from '../ui/kit.tsx';
import { Onboard } from './Onboard.tsx';

const NPCS: { a: Avatar; line: string }[] = [
  { a: { c: 'khazzoun', col: -1, hat: 'shmagh', face: null, neck: null }, line: 'أنا خزّون! شفت كل أسرار السطوح...' },
  { a: { c: 'qattous', col: -1, hat: null, face: 'sunglasses', neck: null }, line: 'مياو... مين برا السالفة؟' },
  { a: { c: 'dalleh', col: -1, hat: null, face: null, neck: 'bowtie' }, line: 'قهوة؟ ولا بدك خبصة؟' },
];

function Npc({ a, line, size, className }: { a: Avatar; line: string; size: number; className: string }) {
  const [ex, setEx] = useState<Expression>('idle');
  const [talk, setTalk] = useState(false);
  const poke = () => {
    const opts: Expression[] = ['laugh', 'surprised', 'win', 'confused', 'suspicious'];
    setEx(opts[Math.floor(Math.random() * opts.length)]);
    setTalk(true);
    sfx('boing');
    setTimeout(() => setEx('idle'), 1600);
    setTimeout(() => setTalk(false), 2600);
  };
  return (
    <button className={`npc ${className}`} onClick={poke} aria-label="اكبس على الشخصية">
      {talk && <span className="bubble pop">{line}</span>}
      <Character avatar={a} expr={ex} size={size} />
    </button>
  );
}

export function PlaySheet({ open, onClose, game }: { open: boolean; onClose: () => void; game?: string }) {
  const user = useStore(me);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (open && !user) return <Sheet open onClose={onClose} label="ادخل"><Onboard embedded /></Sheet>;
  const create = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api<{ code: string }>('/rooms', { body: {} });
      if (game) sessionStorage.setItem('khabsa:startGame', game);
      sfx('good');
      go(`/r/${r.code}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    const c = code.trim().toUpperCase();
    if (!isRoomCode(c)) return setErr('الكود 5 أحرف وأرقام إنجليزي.');
    setBusy(true);
    setErr('');
    try {
      const info = await api<{ exists: boolean; locked?: boolean; players?: number }>(`/rooms/${c}`);
      if (!info.exists) setErr('ما في غرفة بهالكود. تأكد منه.');
      else go(`/r/${c}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} label="العب">
      <h2>يلا نلعب!</h2>
      <div className="play-sheet">
        <div className="play-opt">
          <Character avatar={{ c: 'khazzoun', col: -1, hat: 'crown', face: null, neck: null }} expr="win" size={84} still />
          <div>
            <h3>اعمل غرفة</h3>
            <p className="muted">إنت المضيف. بتختار اللعبة وبتبعت الكود للشلة.</p>
          </div>
          <Btn kind="tomato" icon="plus" onClick={create} disabled={busy}>
            غرفة جديدة
          </Btn>
        </div>
        <div className="play-or">أو</div>
        <form
          className="play-opt"
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <Character avatar={{ c: 'qattous', col: -1, hat: null, face: null, neck: null }} expr="surprised" size={84} still />
          <div className="grow">
            <h3>ادخل بكود</h3>
            <input className="field code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))} placeholder="ABCDE" inputMode="text" autoCapitalize="characters" autoComplete="off" aria-label="كود الغرفة" />
          </div>
          <Btn kind="mint" icon="door" type="submit" disabled={busy || code.length < 5}>
            ادخل
          </Btn>
        </form>
        {err && <p className="err">{err}</p>}
      </div>
    </Sheet>
  );
}

export function Home() {
  const user = useStore(me);
  const [play, setPlay] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    const c = localStorage.getItem('khabsa:room');
    if (c && isRoomCode(c))
      api<{ exists: boolean }>(`/rooms/${c}`)
        .then((r) => (r.exists ? setLast(c) : localStorage.removeItem('khabsa:room')))
        .catch(() => {});
  }, []);
  const nav: [IconName, string, string, string][] = [
    ['dice', 'الألعاب', '/games', 'saffron'],
    ['palette', 'شخصيتي', '/studio', 'rose'],
    ['friends', 'الأصحاب', '/friends', 'sky'],
    ['trophy', 'المتصدرين', '/leaderboard', 'mint'],
  ];
  return (
    <div className="screen home">
      <Skyline />
      <header className="home-top">
        <button className="me-chip" onClick={() => go(user ? '/profile' : '/studio')}>
          {user ? (
            <>
              <Character avatar={user.avatar} size={40} still />
              <span>
                <b>
                  <bdi>{user.name}</bdi>
                </b>
                <small>مستوى {user.level}</small>
              </span>
            </>
          ) : (
            <span>
              <b>ضيف</b>
            </span>
          )}
        </button>
        <Btn icon="gear" kind="night" size="sm" aria-label="الإعدادات" onClick={() => go('/settings')} />
      </header>
      <div className="home-logo">
        <Logo width="min(86vw, 520px)" animated />
      </div>
      {last && (
        <button className="rejoin pop" onClick={() => go(`/r/${last}`)}>
          <Icon name="refresh" /> ارجع لغرفتك <b className="ltr">{last}</b>
        </button>
      )}
      <div className="home-cta">
        <Btn kind="tomato" size="xl" className="play-btn" icon="play" onClick={() => setPlay(true)} sound="pop">
          يلا نلعب!
        </Btn>
      </div>
      <nav className="home-nav" aria-label="القائمة">
        {nav.map(([icon, label, to, color], i) => (
          <button key={to} className={`sticker s-${color} d${i + 1} rise`} onClick={() => (sfx('tap'), go(to))}>
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="home-stage">
        <Rooftop />
        <Npc {...NPCS[1]} size={118} className="npc-l" />
        <Npc {...NPCS[0]} size={168} className="npc-c" />
        {user ? <Npc a={user.avatar} line={`أنا ${user.name}، وجاهز للخبصة!`} size={124} className="npc-r" /> : <Npc {...NPCS[2]} size={124} className="npc-r" />}
      </div>
      <PlaySheet open={play} onClose={() => setPlay(false)} />
    </div>
  );
}
