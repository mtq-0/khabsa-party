/** Shared UI pieces. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon, type IconName } from '../art/Icons.tsx';
import type { Expression } from '../../shared/characters.ts';
import type { MemberView } from '../../shared/protocol.ts';
import { buzz } from '../lib/prefs.ts';
import { useStore } from '../lib/store.ts';
import { toasts } from '../lib/toast.ts';
import { serverNow } from '../net/room.ts';
import { voice } from '../voice/voice.ts';

export function Btn({ children, icon, kind = '', size = '', onClick, disabled, className = '', type = 'button', sound = 'tap', ...rest }: { children?: ReactNode; icon?: IconName; kind?: string; size?: '' | 'sm' | 'lg' | 'xl'; onClick?: () => void; disabled?: boolean; className?: string; type?: 'button' | 'submit'; sound?: 'tap' | 'back' | 'pop' | null; 'aria-label'?: string; title?: string }) {
  return (
    <button
      type={type}
      className={`btn ${kind} ${size} ${!children ? 'icon' : ''} ${className}`}
      disabled={disabled}
      onClick={() => {
        if (sound) sfx(sound);
        buzz(8);
        onClick?.();
      }}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function Sheet({ open, onClose, children, className = '', label }: { open: boolean; onClose: () => void; children: ReactNode; className?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet paper ${className}`} role="dialog" aria-modal aria-label={label} tabIndex={-1} ref={ref}>
        <button className="sheet-x" aria-label="سكّر" onClick={() => (sfx('back'), onClose())}>
          <Icon name="x" />
        </button>
        {children}
      </div>
    </div>
  );
}

export function Toasts() {
  const list = useStore(toasts);
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Countdown ring bound to a server deadline. Ticks in the last seconds. */
export function Timer({ deadline, secs, paused, size = 64, tick = true, color = 'var(--g1, var(--saffron))' }: { deadline: number | null; secs: number | null; paused?: number | null; size?: number; tick?: boolean; color?: string }) {
  const [, force] = useState(0);
  const last = useRef(-1);
  useEffect(() => {
    if (deadline == null) return;
    let raf = 0;
    let prev = 0;
    const loop = (t: number) => {
      if (t - prev > 100) {
        prev = t;
        force((x) => x + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [deadline]);
  const showPaused = paused != null && deadline == null;
  const leftMs = showPaused ? paused! : deadline == null ? 0 : Math.max(0, deadline - serverNow());
  const left = Math.ceil(leftMs / 1000);
  const total = (secs ?? 1) * 1000;
  const frac = Math.max(0, Math.min(1, leftMs / total));
  useEffect(() => {
    if (!tick || showPaused || deadline == null) return;
    if (left !== last.current && left <= 5 && left > 0) sfx(left % 2 ? 'tick' : 'tock');
    last.current = left;
  }, [left, tick, showPaused, deadline]);
  if (deadline == null && paused == null) return null;
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className={`timer ${left <= 5 && !showPaused ? 'urgent' : ''}`} style={{ ['--size' as string]: `${size}px` }} role="timer" aria-label={`${left} ثانية`}>
      <svg viewBox="0 0 64 64">
        <circle cx={32} cy={32} r={29} fill="#F4E9D8" stroke="#1A1423" strokeWidth={4} />
        <circle cx={32} cy={32} r={r} fill="none" stroke={left <= 5 ? 'var(--tomato)' : color} strokeWidth={8} strokeDasharray={c} strokeDashoffset={c * (1 - frac)} strokeLinecap="round" />
      </svg>
      <span className="num">{showPaused ? '⏸' : left}</span>
    </div>
  );
}

export function useNow(ms = 250) {
  const [n, set] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => set(serverNow()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}

/** A player as a character token with name plate and live indicators. */
export function Token({ m, size = 84, expr, label, badge, onClick, selected, dim, className = '' }: { m: MemberView | undefined; size?: number; expr?: Expression; label?: ReactNode; badge?: ReactNode; onClick?: () => void; selected?: boolean; dim?: boolean; className?: string }) {
  const speaking = useStore(voice, (v) => (m ? !!v.speaking[m.id] : false));
  if (!m) return null;
  const Tag = (onClick ? 'button' : 'div') as 'button';
  return (
    <Tag className={`token ${selected ? 'sel' : ''} ${dim || !m.connected ? 'dim' : ''} ${speaking ? 'speaking' : ''} ${className}`} onClick={onClick} {...(onClick ? { type: 'button' as const, 'aria-pressed': !!selected } : {})}>
      <div className="token-art">
        <Character avatar={m.avatar} expr={expr ?? (speaking ? 'talk' : 'idle')} size={size} still={size < 60} />
        {m.host && (
          <span className="token-host" title="المضيف">
            <Icon name="crown" solid />
          </span>
        )}
        {m.voice.on && <span className={`token-mic ${m.voice.muted ? 'off' : ''}`}>{<Icon name={m.voice.muted ? 'micOff' : 'mic'} />}</span>}
        {badge && <span className="token-badge">{badge}</span>}
      </div>
      <div className="token-name">
        <bdi>{m.name}</bdi>
      </div>
      {label && <div className="token-label">{label}</div>}
    </Tag>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Spinner() {
  return <i className="spinner" aria-label="لحظة..." />;
}

/** copy text with feedback */
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
