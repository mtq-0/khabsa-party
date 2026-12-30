/** Building blocks shared by the game screens. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import type { Expression } from '../../shared/characters.ts';
import { GAMES, type GameId } from '../../shared/games.ts';
import type { GameProps } from '../room/ctx.ts';
import { buzz } from '../lib/prefs.ts';
import { Btn, Timer, Token } from '../ui/kit.tsx';

export function Head({ p, title, sub, children }: { p: GameProps; title?: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  const { g, host, send } = p;
  const meta = GAMES[g.gameId as GameId];
  return (
    <header className="g-head">
      <div className="g-head-main">
        <span className="g-name">{meta.name}</span>
        {g.total > 0 && (
          <span className="chip dark">
            الجولة <span className="ltr">{Math.min(g.round, g.total)}/{g.total}</span>
          </span>
        )}
        {title && <h2 className="g-title">{title}</h2>}
        {sub && <p className="g-sub">{sub}</p>}
      </div>
      {children}
      <Timer deadline={g.deadline} secs={g.secs} paused={g.paused} size={58} />
      {host && g.deadline != null && (
        <Btn size="sm" kind="ghost" icon="skip" aria-label="تخطّى (المضيف)" title="تخطّى" onClick={() => send('host:skip', {}, { quiet: true })} />
      )}
    </header>
  );
}

/** Pick a player (vote / accuse / question). */
export function PickPlayer({ p, ids, chosen, onPick, self = false, disabled, expr }: { p: GameProps; ids?: string[]; chosen?: string | null; onPick: (id: string) => void; self?: boolean; disabled?: boolean; expr?: (id: string) => Expression | undefined }) {
  const list = (ids ?? p.g.players).filter((id) => self || id !== p.me);
  return (
    <div className="pick-grid">
      {list.map((id) => (
        <Token
          key={id}
          m={p.m(id)}
          size={72}
          selected={chosen === id}
          expr={chosen === id ? 'suspicious' : expr?.(id)}
          onClick={
            disabled
              ? undefined
              : () => {
                  sfx('vote');
                  buzz(15);
                  onPick(id);
                }
          }
        />
      ))}
    </div>
  );
}

/** Who still has to act. */
export function Waiting({ p, done, label = 'مستنيين' }: { p: GameProps; done: string[]; label?: string }) {
  const left = p.g.players.filter((id) => !done.includes(id));
  if (!left.length) return null;
  return (
    <div className="waiting">
      <span>{label}:</span>
      <div className="waiting-faces">
        {left.map((id) => {
          const m = p.m(id);
          return m ? <Character key={id} avatar={m.avatar} size={34} expr="think" still /> : null;
        })}
      </div>
      <small className="ltr">
        {done.filter((d) => p.g.players.includes(d)).length}/{p.g.players.length}
      </small>
    </div>
  );
}

/** A secret card: covered until you tap it (so neighbours on the sofa don't see). */
export function SecretCard({ children, label = 'بطاقتك السرية', tone = 'stone', autoOpen = false, onSeen }: { children: ReactNode; label?: string; tone?: 'stone' | 'tomato' | 'mint' | 'night'; autoOpen?: boolean; onSeen?: () => void }) {
  const [open, setOpen] = useState(autoOpen);
  const seen = useRef(false);
  useEffect(() => {
    if (open && !seen.current) {
      seen.current = true;
      onSeen?.();
    }
  }, [open, onSeen]);
  return (
    <button className={`secret-card t-${tone} ${open ? 'open' : ''}`} onClick={() => (sfx('flip'), setOpen((o) => !o))} aria-expanded={open}>
      {open ? (
        <div className="secret-in">{children}</div>
      ) : (
        <div className="secret-cover">
          <Icon name="eye" />
          <b>{label}</b>
          <small>اكبس عشان تشوف (خبّي الشاشة!)</small>
        </div>
      )}
    </button>
  );
}

export function TextInput({ onSubmit, placeholder, max = 60, done, doneText = 'سلّمت! استنى الباقي...', button = 'سلّم', multiline }: { onSubmit: (t: string) => Promise<boolean> | void; placeholder: string; max?: number; done?: boolean; doneText?: string; button?: string; multiline?: boolean }) {
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  if (done) return <div className="done-box pop">{doneText}</div>;
  const go = async () => {
    if (!t.trim() || busy) return;
    setBusy(true);
    const ok = await onSubmit(t.trim());
    setBusy(false);
    if (ok !== false) {
      setT('');
      sfx('coin');
    }
  };
  return (
    <form
      className="text-input"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      {multiline ? (
        <textarea className="field" value={t} onChange={(e) => setT(e.target.value)} maxLength={max} placeholder={placeholder} rows={2} />
      ) : (
        <input className="field" value={t} onChange={(e) => setT(e.target.value)} maxLength={max} placeholder={placeholder} enterKeyHint="send" autoComplete="off" />
      )}
      <Btn type="submit" kind="tomato" icon="send" disabled={!t.trim() || busy} sound={null}>
        {button}
      </Btn>
    </form>
  );
}

export function Choices({ options, chosen: serverChosen, correct, onPick, disabled, cols = 2 }: { options: string[]; chosen?: number | string | null; correct?: number | string | null; onPick: (i: number, o: string) => void; disabled?: boolean; cols?: number }) {
  const [local, setLocal] = useState<{ opts: string; i: number } | null>(null);
  const sig = options.join('|');
  const chosen = serverChosen ?? (local && local.opts === sig ? local.i : null);
  return (
    <div className="choices" style={{ ['--cols' as string]: cols }}>
      {options.map((o, i) => {
        const isChosen = chosen === i || chosen === o;
        const isRight = correct != null && (correct === i || correct === o);
        const isWrong = correct != null && isChosen && !isRight;
        return (
          <button key={i} className={`choice c${i % 4} ${isChosen ? 'chosen' : ''} ${isRight ? 'right' : ''} ${isWrong ? 'wrong' : ''}`} disabled={disabled || chosen != null} onClick={() => (sfx('vote'), buzz(15), setLocal({ opts: sig, i }), onPick(i, o))}>
            <bdi>{o}</bdi>
          </button>
        );
      })}
    </div>
  );
}

/** Round points earned, as floating badges on tokens. */
export function Points({ p, pts, ids }: { p: GameProps; pts: Record<string, number>; ids?: string[] }) {
  const list = (ids ?? p.g.players).slice().sort((a, b) => (pts[b] ?? 0) - (pts[a] ?? 0));
  return (
    <div className="points-row">
      {list.map((id) => (
        <Token key={id} m={p.m(id)} size={56} expr={(pts[id] ?? 0) > 0 ? 'win' : 'idle'} badge={(pts[id] ?? 0) !== 0 ? <span className={`pts-badge ${(pts[id] ?? 0) < 0 ? 'neg' : ''} pop`}>{(pts[id] ?? 0) > 0 ? '+' : ''}{pts[id]}</span> : undefined} label={<span className="ltr">{p.g.scores[id] ?? 0}</span>} />
      ))}
    </div>
  );
}

/** Dramatic reveal: drumroll, then the stamp. */
export function Verdict({ who, p, good, stamp, line }: { who: string | null; p: GameProps; good: boolean; stamp: string; line: ReactNode }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    sfx('drumroll');
    const t = setTimeout(() => {
      setStep(1);
      sfx(good ? 'stamp' : 'boing');
    }, 1300);
    return () => clearTimeout(t);
  }, [who, good]);
  const m = who ? p.m(who) : undefined;
  return (
    <div className="verdict">
      {m && <Character avatar={m.avatar} expr={step === 0 ? 'surprised' : good ? 'exposed' : 'win'} size={150} />}
      {step === 0 ? (
        <p className="drum">والنتيجة...</p>
      ) : (
        <>
          <div className={`stamp-box stamp ${good ? 'caught' : 'free'}`}>{stamp}</div>
          <p className="verdict-line rise">{line}</p>
        </>
      )}
    </div>
  );
}

export function Banner({ children, tone = 'saffron' }: { children: ReactNode; tone?: string }) {
  return <div className={`banner b-${tone} rise`}>{children}</div>;
}

export function NextBtn({ p, label = 'الجولة الجاية' }: { p: GameProps; label?: string }) {
  if (!p.host) return <p className="muted center-text">المضيف بيكمّل، أو بتكمّل لحالها بعد شوي.</p>;
  return (
    <Btn kind="tomato" icon="play" onClick={() => p.send('host:next', {}, { quiet: true }).then((ok) => !ok && p.send('host:skip', {}, { quiet: true }))}>
      {label}
    </Btn>
  );
}

export const nm = (p: GameProps, id: string | null | undefined) => (id ? (p.m(id)?.name ?? p.g.names?.[id] ?? '...') : '...');
export const Name = ({ p, id }: { p: GameProps; id: string | null | undefined }) => (
  <b className="pname">
    <bdi>{nm(p, id)}</bdi>
  </b>
);
