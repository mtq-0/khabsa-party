import { useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Logo } from '../art/Logo.tsx';
import { Skyline } from '../art/Skyline.tsx';
import { CHARACTERS, CHARACTER_IDS, type Avatar } from '../../shared/characters.ts';
import { validName } from '../../shared/text.ts';
import { guest } from '../lib/session.ts';
import { Btn } from '../ui/kit.tsx';

const STARTERS = CHARACTER_IDS.filter((c) => CHARACTERS[c].unlock <= 1);

/** First visit: name + a starter character. Creates a guest account (upgrade later in the profile). */
export function Onboard({ reason, embedded }: { reason?: 'room'; embedded?: boolean }) {
  const [name, setName] = useState(() => localStorage.getItem('khabsa:lastName') ?? '');
  const [c, setC] = useState<Avatar['c']>(() => STARTERS[Math.floor(Math.random() * STARTERS.length)]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    const n = validName(name);
    if (!n) return setErr('الاسم لازم يكون من 2 لـ 16 حرف، بدون رموز.');
    setBusy(true);
    setErr('');
    try {
      localStorage.setItem('khabsa:lastName', n);
      await guest(n, { c, col: -1, hat: null, face: null, neck: null });
      sfx('good');
    } catch (e) {
      setErr((e as Error).message);
      sfx('bad');
    } finally {
      setBusy(false);
    }
  };
  const card = (
      <div className={`onboard-card ${embedded ? '' : 'paper'} rise`}>
        <Logo width={190} english={false} />
        <h1>{reason === 'room' ? 'قبل ما تفوت عالغرفة...' : 'أهلاً بالخبصة!'}</h1>
        <p className="muted">شو اسمك؟ واختار شخصيتك (بتقدر تغيّرها بعدين).</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك بالشلة" maxLength={16} autoFocus aria-label="اسمك" enterKeyHint="go" />
          <div className="starter-row" role="radiogroup" aria-label="اختار شخصية">
            {STARTERS.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={c === s} className={`starter ${c === s ? 'on' : ''}`} onClick={() => (sfx('pop'), setC(s))}>
                <Character avatar={{ c: s, col: -1, hat: null, face: null, neck: null }} expr={c === s ? 'laugh' : 'idle'} size={64} still={c !== s} />
                <span>{CHARACTERS[s].name}</span>
              </button>
            ))}
          </div>
          {err && <p className="err">{err}</p>}
          <Btn type="submit" kind="tomato" size="lg" className="block" disabled={busy} icon="play" sound={null}>
            يلا!
          </Btn>
        </form>
      </div>
  );
  if (embedded) return card;
  return (
    <div className="screen onboard">
      <Skyline />
      {card}
    </div>
  );
}
