import { useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import { Skyline } from '../art/Skyline.tsx';
import { ACCESSORIES, CHARACTERS, CHARACTER_IDS, EXPRESSIONS, PALETTE, type AccessorySlot, type Avatar, type Expression } from '../../shared/characters.ts';
import { ACHIEVEMENTS } from '../../shared/progression.ts';
import { back } from '../lib/router.ts';
import { me, updateMe } from '../lib/session.ts';
import { useStore } from '../lib/store.ts';
import { toast } from '../lib/toast.ts';
import { Btn } from '../ui/kit.tsx';

const EXPR_NAMES: Record<Expression, string> = { idle: 'عادي', laugh: 'ضحك', talk: 'حكي', think: 'تفكير', suspicious: 'شك', confused: 'لخبطة', surprised: 'مفاجأة', win: 'فوز', lose: 'خسارة', exposed: 'انكشف!' };
type Tab = 'char' | 'color' | AccessorySlot;
const TABS: [Tab, string][] = [
  ['char', 'الشخصية'],
  ['color', 'اللون'],
  ['hat', 'عالراس'],
  ['face', 'عالوجه'],
  ['neck', 'عالرقبة'],
];

export default function Studio() {
  const user = useStore(me)!;
  const [av, setAv] = useState<Avatar>(user.avatar);
  const [tab, setTab] = useState<Tab>('char');
  const [ex, setEx] = useState<Expression>('idle');
  const [title, setTitle] = useState(user.title ?? '');
  const [busy, setBusy] = useState(false);
  const owned = user.achievements.map((a) => a.id);
  const lockText = (lvl: number, ach?: string) => (ach ? (owned.includes(ach) ? null : `إنجاز: ${ACHIEVEMENTS.find((a) => a.id === ach)?.title ?? ''}`) : lvl > user.level ? `مستوى ${lvl}` : null);
  const pick = (p: Partial<Avatar>) => {
    sfx('pop');
    setAv((a) => ({ ...a, ...p }));
    setEx(['laugh', 'win', 'surprised'][Math.floor(Math.random() * 3)] as Expression);
    setTimeout(() => setEx('idle'), 1200);
  };
  const dirty = JSON.stringify(av) !== JSON.stringify(user.avatar) || title !== (user.title ?? '');
  const save = async () => {
    setBusy(true);
    try {
      await updateMe({ avatar: av, title: title || null });
      sfx('good');
      toast('انحفظت!', 'good');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen studio bg-dim">
      <Skyline className="bg-fixed" lights={false} />
      <div className="page">
        <header className="page-head">
          <Btn icon="back" kind="night" size="sm" aria-label="رجوع" sound="back" onClick={() => back('/')} />
          <h1>شخصيتي</h1>
        </header>
        <div className="studio-grid">
          <section className="studio-stage">
            <div className="spot" />
            <Character avatar={av} expr={ex} size={230} />
            <div className="studio-name">
              <h2>{CHARACTERS[av.c].name}</h2>
              <p>{CHARACTERS[av.c].bio}</p>
            </div>
            <div className="expr-row" aria-label="جرّب التعابير">
              {EXPRESSIONS.map((e) => (
                <button key={e} className={`chip ${ex === e ? 'saffron' : ''}`} onClick={() => setEx(e)}>
                  {EXPR_NAMES[e]}
                </button>
              ))}
            </div>
          </section>
          <section className="studio-panel paper">
            <div className="seg tabs" role="tablist">
              {TABS.map(([t, label]) => (
                <button key={t} role="tab" aria-pressed={tab === t} onClick={() => (sfx('tap'), setTab(t))}>
                  {label}
                </button>
              ))}
            </div>
            <div className="option-grid">
              {tab === 'char' &&
                CHARACTER_IDS.map((c) => {
                  const lock = lockText(CHARACTERS[c].unlock);
                  return (
                    <button key={c} className={`opt ${av.c === c ? 'on' : ''}`} disabled={!!lock} onClick={() => pick({ c })}>
                      <Character avatar={{ ...av, c, hat: null, face: null, neck: null }} size={70} still />
                      <span>{CHARACTERS[c].name}</span>
                      {lock && (
                        <em className="lock">
                          <Icon name="lock" /> {lock}
                        </em>
                      )}
                    </button>
                  );
                })}
              {tab === 'color' && (
                <>
                  <button className={`swatch ${av.col === -1 ? 'on' : ''}`} onClick={() => pick({ col: -1 })} style={{ background: CHARACTERS[av.c].color }} aria-label="اللون الأصلي">
                    <Icon name="star" />
                  </button>
                  {PALETTE.map((p, i) => (
                    <button key={p} className={`swatch ${av.col === i ? 'on' : ''}`} onClick={() => pick({ col: i })} style={{ background: p }} aria-label={`لون ${i + 1}`} />
                  ))}
                </>
              )}
              {(tab === 'hat' || tab === 'face' || tab === 'neck') && (
                <>
                  <button className={`opt ${!av[tab] ? 'on' : ''}`} onClick={() => pick({ [tab]: null })}>
                    <Character avatar={{ ...av, [tab]: null }} size={70} still />
                    <span>بدون</span>
                  </button>
                  {ACCESSORIES.filter((a) => a.slot === tab).map((a) => {
                    const lock = lockText(a.unlock, a.achievement);
                    return (
                      <button key={a.id} className={`opt ${av[tab] === a.id ? 'on' : ''}`} disabled={!!lock} onClick={() => pick({ [tab]: a.id })}>
                        <Character avatar={{ ...av, [tab]: a.id }} size={70} still />
                        <span>{a.name}</span>
                        {lock && (
                          <em className="lock">
                            <Icon name="lock" /> {lock}
                          </em>
                        )}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
            <label className="lbl" htmlFor="title">
              اللقب
            </label>
            <select id="title" className="field" value={title} onChange={(e) => setTitle(e.target.value)}>
              <option value="">بدون لقب</option>
              {user.titles.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <Btn kind="mint" size="lg" className="block" icon="check" disabled={!dirty || busy} onClick={save}>
              احفظ
            </Btn>
          </section>
        </div>
      </div>
    </div>
  );
}
