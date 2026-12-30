import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import type { Expression } from '../../shared/characters.ts';
import { REACTIONS, type RoomView } from '../../shared/protocol.ts';
import { api } from '../lib/api.ts';
import { prefs } from '../lib/prefs.ts';
import { go } from '../lib/router.ts';
import { useStore } from '../lib/store.ts';
import { toast } from '../lib/toast.ts';
import { act, chatLines, leaveRoom, on, sendChat, sendReact } from '../net/room.ts';
import { joinVoice, leaveVoice, resumeVoiceAudio, setPeerVolume, switchMic, toggleMute, voice } from '../voice/voice.ts';
import { Btn, Sheet, copy } from '../ui/kit.tsx';

const REACT_NAMES: Record<string, string> = { laugh: 'هههه', suspicious: 'شاكك', surprised: 'شو؟!', think: 'امم', win: 'يس!', confused: 'مش فاهم' };

export function inviteLink(code: string) {
  return `${location.origin}/r/${code}`;
}

export function Invite({ code }: { code: string }) {
  const link = inviteLink(code);
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'خبصة', text: `تعال العب معنا خبصة! كود الغرفة ${code}`, url: link });
        return;
      } catch {
        /* cancelled */
      }
    }
    if (await copy(link)) toast('انسخ الرابط!', 'good');
  };
  return (
    <div className="invite">
      <div className="code-big ltr" aria-label="كود الغرفة">
        {code.split('').map((c, i) => (
          <span key={i} className={`d${i + 1} pop`}>
            {c}
          </span>
        ))}
      </div>
      <div className="row center-row">
        <Btn size="sm" kind="mint" icon="share" onClick={share}>
          ادعي الشلة
        </Btn>
        <Btn size="sm" kind="stone" icon="copy" onClick={() => copy(code).then((ok) => ok && toast('انسخ الكود'))}>
          الكود
        </Btn>
        <a className="btn sm sky" href={`https://wa.me/?text=${encodeURIComponent(`تعال العب خبصة معنا: ${link}`)}`} target="_blank" rel="noopener noreferrer">
          واتساب
        </a>
      </div>
    </div>
  );
}

function Chat({ room, open, onClose }: { room: RoomView; open: boolean; onClose: () => void }) {
  const lines = useStore(chatLines);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [lines.length, open]);
  const name = (id: string) => room.members.find((m) => m.id === id)?.name ?? 'لاعب طلع';
  return (
    <Sheet open={open} onClose={onClose} className="chat-sheet" label="الدردشة">
      <h2>الدردشة</h2>
      {!room.chatOn && <p className="muted">المضيف سكّر الدردشة.</p>}
      <div className="chat-list">
        {lines.length === 0 && <p className="empty">احكوا! (الكلمات السرية بتنخفى لحالها)</p>}
        {lines.map((l) => (
          <div key={l.id} className={`chat-line ${l.sys ? 'sys' : ''} ${l.from === room.me ? 'mine' : ''}`}>
            {!l.sys && (
              <b>
                <bdi>{name(l.from)}</bdi>
              </b>
            )}
            <span>
              <bdi>{l.text}</bdi>
            </span>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="react-row">
        {REACTIONS.map((r) => (
          <button key={r} className="chip" onClick={() => (sendReact(r), sfx('pop'))}>
            {REACT_NAMES[r]}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) sendChat(text);
          setText('');
        }}
      >
        <input className="field grow" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="اكتب..." aria-label="رسالة" disabled={!room.chatOn} enterKeyHint="send" />
        <Btn type="submit" icon="send" kind="tomato" aria-label="ابعت" disabled={!room.chatOn} />
      </form>
    </Sheet>
  );
}

function VoicePanel({ room, open, onClose }: { room: RoomView; open: boolean; onClose: () => void }) {
  const [joining, setJoining] = useState(false);
  const v = useStore(voice);
  const micId = useStore(prefs, (p) => p.micDevice);
  const others = room.members.filter((m) => m.id !== room.me);
  return (
    <Sheet open={open} onClose={onClose} label="الصوت">
      <h2>الدردشة الصوتية</h2>
      {!v.joined ? (
        <>
          <p className="muted">احكوا مع بعض وإنتوا بتلعبوا. أغلب الألعاب أحلى بالصوت.</p>
          <Btn kind="mint" size="lg" className="block" icon="headset" disabled={joining} onClick={() => { setJoining(true); joinVoice().finally(() => setJoining(false)); }}>
            ادخل عالصوت
          </Btn>
        </>
      ) : (
        <div className="stack">
          <div className="row">
            <Btn kind={v.muted ? 'stone' : 'mint'} icon={v.muted ? 'micOff' : 'mic'} onClick={() => toggleMute()}>
              {v.muted ? 'المايك مسكّر' : 'المايك شغال'}
            </Btn>
            <Btn kind="ghost" icon="x" onClick={() => leaveVoice()}>
              اطلع من الصوت
            </Btn>
          </div>
          {v.error && (
            <p className="err" onClick={resumeVoiceAudio}>
              {v.error}
            </p>
          )}
          {v.mic === 'denied' && <p className="muted">بتقدر تسمع الشلة حتى لو المايك ممنوع.</p>}
          {v.devices.length > 1 && (
            <select className="field" value={micId ?? ''} onChange={(e) => switchMic(e.target.value)} aria-label="اختار المايك">
              {v.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'مايك'}
                </option>
              ))}
            </select>
          )}
          {others.map((m) => (
            <div key={m.id} className="set-row">
              <Character avatar={m.avatar} size={36} still />
              <span className="grow">
                <bdi>{m.name}</bdi>
                <small className="muted">
                  {' '}
                  {!m.voice.on ? '(مش عالصوت)' : v.peerState[m.id] === 'connected' ? '' : v.peerState[m.id] === 'failed' ? '(ما زبط الاتصال)' : '(عم يتصل...)'}
                </small>
              </span>
              <input type="range" className="slider" style={{ width: 110, ['--p' as string]: `${(v.volume[m.id] ?? 1) * 100}%` }} min={0} max={1} step={0.05} value={v.volume[m.id] ?? 1} onChange={(e) => setPeerVolume(m.id, Number(e.target.value))} aria-label={`صوت ${m.name}`} disabled={!m.voice.on} />
            </div>
          ))}
          {!v.relay && <p className="muted small">ملاحظة: بدون سيرفر TURN، الصوت ممكن ما يزبط على بعض شبكات الموبايل.</p>}
        </div>
      )}
    </Sheet>
  );
}

function Members({ room, open, onClose }: { room: RoomView; open: boolean; onClose: () => void }) {
  const host = room.hostId === room.me;
  const [report, setReport] = useState<string | null>(null);
  return (
    <Sheet open={open} onClose={onClose} label="اللاعبين">
      <h2>اللاعبين ({room.members.length})</h2>
      <div className="list">
        {room.members.map((m) => (
          <div key={m.id} className="list-row">
            <Character avatar={m.avatar} size={48} still />
            <div className="grow">
              <b>
                <bdi>{m.name}</bdi>
              </b>
              <small className="muted">
                {' '}
                مستوى {m.level} {m.host ? '· المضيف' : ''} {!m.connected ? '· انقطع' : ''} {m.title ? `· ${m.title}` : ''}
              </small>
            </div>
            {m.id !== room.me && (
              <>
                <Btn size="sm" kind="ghost" icon="flag" aria-label="بلّغ" onClick={() => setReport(m.id)} />
                {host && (
                  <>
                    <Btn size="sm" kind="stone" icon="crown" aria-label="خليه المضيف" onClick={() => act('transfer-host', { target: m.id }).catch((e) => toast(e.message, 'bad'))} />
                    <Btn size="sm" kind="tomato" icon="kick" aria-label="اطرده" onClick={() => confirm(`أكيد بدك تطرد ${m.name}؟`) && act('kick', { target: m.id }).catch((e) => toast(e.message, 'bad'))} />
                  </>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {host && (
        <div className="stack" style={{ marginTop: 12 }}>
          <div className="set-row">
            <span>اقفل الغرفة (ما حدا جديد يدخل)</span>
            <button className="switch" role="switch" aria-checked={room.locked} aria-label="اقفل الغرفة" onClick={() => act('lock', { on: !room.locked })} />
          </div>
          <div className="set-row">
            <span>الدردشة الكتابية</span>
            <button className="switch" role="switch" aria-checked={room.chatOn} aria-label="الدردشة" onClick={() => act('chat-toggle', { on: !room.chatOn })} />
          </div>
        </div>
      )}
      <Report room={room} target={report} onClose={() => setReport(null)} />
    </Sheet>
  );
}

export function Report({ room, target, context, onClose }: { room: RoomView; target: string | null; context?: string; onClose: () => void }) {
  const reasons = ['كلام مسيء', 'إزعاج أو سبام', 'اسم مش لائق', 'غش', 'إشي ثاني'];
  const send = async (reason: string) => {
    try {
      await api('/report', { body: { target, room: room.code, reason, context } });
      toast('شكراً، وصل البلاغ.', 'good');
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
    onClose();
  };
  return (
    <Sheet open={!!target} onClose={onClose} label="بلاغ">
      <h2>بلاغ</h2>
      <p className="muted">البلاغ بيوصل للإدارة. المضيف بيقدر كمان يطرد أي حدا.</p>
      <div className="stack">
        {reasons.map((r) => (
          <Btn key={r} kind="stone" className="block" onClick={() => send(r)}>
            {r}
          </Btn>
        ))}
      </div>
    </Sheet>
  );
}

export function RoomBar({ room }: { room: RoomView }) {
  const [panel, setPanel] = useState<'chat' | 'voice' | 'members' | 'invite' | null>(null);
  const v = useStore(voice);
  const [unread, setUnread] = useState(0);
  useEffect(() => on('chat', (l) => !l.sys && l.from !== room.me && panel !== 'chat' && setUnread((n) => n + 1)), [panel, room.me]);
  useEffect(() => {
    if (panel === 'chat') setUnread(0);
  }, [panel]);
  return (
    <header className="room-bar">
      <Btn size="sm" kind="night" icon="home" aria-label="القائمة (بتضل بالغرفة)" sound="back" onClick={() => go('/')} />
      <button className="code-chip" onClick={() => setPanel('invite')} aria-label="ادعي">
        <span className="ltr">{room.code}</span>
        <Icon name="share" />
      </button>
      <div className="grow" />
      <Btn size="sm" kind={v.joined ? (v.muted ? 'stone' : 'mint') : 'night'} icon={v.joined ? (v.muted ? 'micOff' : 'mic') : 'headset'} aria-label="الصوت" onClick={() => (v.joined ? toggleMute() : setPanel('voice'))} />
      {v.joined && <Btn size="sm" kind="night" icon="speaker" aria-label="إعدادات الصوت" onClick={() => setPanel('voice')} />}
      <span className="badge-wrap">
        <Btn size="sm" kind="night" icon="chat" aria-label="الدردشة" onClick={() => setPanel('chat')} />
        {unread > 0 && <i className="badge">{unread}</i>}
      </span>
      <Btn size="sm" kind="night" icon="users" aria-label="اللاعبين" onClick={() => setPanel('members')} />
      <Btn
        size="sm"
        kind="night"
        icon="logout"
        aria-label="اطلع من الغرفة"
        onClick={() => {
          if (confirm('بدك تطلع من الغرفة؟')) leaveRoom().then(() => go('/'));
        }}
      />
      <Chat room={room} open={panel === 'chat'} onClose={() => setPanel(null)} />
      <VoicePanel room={room} open={panel === 'voice'} onClose={() => setPanel(null)} />
      <Members room={room} open={panel === 'members'} onClose={() => setPanel(null)} />
      <Sheet open={panel === 'invite'} onClose={() => setPanel(null)} label="ادعي">
        <h2>ادعي الشلة</h2>
        <Invite code={room.code} />
      </Sheet>
    </header>
  );
}

/** Floating character reactions from other players. */
export function Reactions({ room }: { room: RoomView }) {
  const [list, setList] = useState<{ id: number; from: string; r: string; x: number }[]>([]);
  useEffect(() => {
    let n = 0;
    return on('react', (m) => {
      const item = { id: ++n, from: m.from, r: m.r, x: 10 + Math.random() * 75 };
      setList((l) => [...l.slice(-5), item]);
      sfx('pop');
      setTimeout(() => setList((l) => l.filter((x) => x.id !== item.id)), 2400);
    });
  }, []);
  return (
    <div className="reactions" aria-hidden>
      {list.map((it) => {
        const m = room.members.find((x) => x.id === it.from);
        if (!m) return null;
        return (
          <div key={it.id} className="react-float" style={{ insetInlineStart: `${it.x}%` }}>
            <Character avatar={m.avatar} expr={it.r as Expression} size={70} />
            <span className="chip">{REACT_NAMES[it.r]}</span>
          </div>
        );
      })}
    </div>
  );
}
