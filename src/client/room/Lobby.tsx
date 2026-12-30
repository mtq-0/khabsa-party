import { useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Cover } from '../art/Covers.tsx';
import { Icon } from '../art/Icons.tsx';
import { Rooftop } from '../art/Skyline.tsx';
import { GAMES, GAME_IDS, type GameId, type SettingField } from '../../shared/games.ts';
import { REACTIONS, type RoomView } from '../../shared/protocol.ts';
import { toast } from '../lib/toast.ts';
import { act, sendReact } from '../net/room.ts';
import { GameCard, GameRules } from '../screens/Games.tsx';
import { Btn, Sheet, Token } from '../ui/kit.tsx';
import { Invite } from './RoomBar.tsx';

const run = (a: string, p?: unknown) => act(a, p).catch((e) => (toast(e.message, 'bad'), sfx('bad')));

function SettingsForm({ room, game }: { room: RoomView; game: GameId }) {
  const s = room.settings;
  const set = (k: string, v: unknown) => run('settings', { game, settings: { ...s, [k]: v } });
  const field = (f: SettingField) => {
    if (f.type === 'number')
      return (
        <div className="stepper">
          <Btn size="sm" kind="stone" icon="x" aria-label="أقل" onClick={() => set(f.key, Math.max(f.min, Number(s[f.key]) - (f.step ?? 1)))} className="minus" />
          <b className="ltr">
            {String(s[f.key])}
            {f.unit ? <small> ث</small> : null}
          </b>
          <Btn size="sm" kind="stone" icon="plus" aria-label="أكثر" onClick={() => set(f.key, Math.min(f.max, Number(s[f.key]) + (f.step ?? 1)))} />
        </div>
      );
    if (f.type === 'boolean') return <button className="switch" role="switch" aria-checked={!!s[f.key]} aria-label={f.label} onClick={() => set(f.key, !s[f.key])} />;
    const opts = f.key === 'category' ? [{ value: 'any', label: 'كل التصنيفات' }, ...(room.categories[game] ?? []).map((c) => ({ value: c.slug, label: c.name }))] : f.options;
    return (
      <select className="field" value={String(s[f.key])} onChange={(e) => set(f.key, e.target.value)} aria-label={f.label}>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  };
  return (
    <div className="stack">
      {GAMES[game].settings.map((f) => (
        <div key={f.key} className="set-row">
          <span className="grow">{f.label}</span>
          {field(f)}
        </div>
      ))}
    </div>
  );
}

function PartyForm({ room }: { room: RoomView }) {
  const cfg = room.settings as unknown as { playlist: GameId[]; length: 'short' | 'long' };
  const n = room.members.filter((m) => m.connected).length;
  const toggle = (g: GameId) => {
    const pl = cfg.playlist.includes(g) ? cfg.playlist.filter((x) => x !== g) : [...cfg.playlist, g];
    run('settings', { game: 'party', playlist: pl, length: cfg.length });
  };
  return (
    <div className="stack">
      <div className="set-row">
        <span className="grow">طول الحفلة</span>
        <div className="seg">
          <button aria-pressed={cfg.length === 'short'} onClick={() => run('settings', { game: 'party', playlist: cfg.playlist, length: 'short' })}>
            قصيرة (4)
          </button>
          <button aria-pressed={cfg.length === 'long'} onClick={() => run('settings', { game: 'party', playlist: cfg.playlist, length: 'long' })}>
            طويلة (6)
          </button>
        </div>
      </div>
      <p className="muted">اختار ألعاب بالترتيب اللي بدك ياه، أو خليها فاضية واللعبة بتختار عشوائي (ألعاب مختلفة كل مرة). آخر لعبة هي النهائي بنقاط دبل.</p>
      <div className="playlist">
        {GAME_IDS.map((g) => {
          const i = cfg.playlist.indexOf(g);
          const fits = GAMES[g].min <= Math.max(n, 3) && GAMES[g].max >= n;
          return (
            <button key={g} className={`pl-item ${i >= 0 ? 'on' : ''}`} onClick={() => toggle(g)} disabled={!fits}>
              {i >= 0 && <b className="pl-n">{i + 1}</b>}
              <span>{GAMES[g].name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Lobby({ room }: { room: RoomView }) {
  const host = room.hostId === room.me;
  const me = room.members.find((m) => m.id === room.me)!;
  const [pick, setPick] = useState(false);
  const [settings, setSettings] = useState(false);
  const [rules, setRules] = useState(false);
  const online = room.members.filter((m) => m.connected);
  const gid = room.gameId;
  const meta = gid === 'party' ? null : GAMES[gid];
  const min = meta?.min ?? 3;
  const max = meta?.max ?? 12;
  const readyCount = online.filter((m) => m.ready || m.host).length;
  useEffect(() => {
    const want = sessionStorage.getItem('khabsa:startGame');
    if (host && want) {
      sessionStorage.removeItem('khabsa:startGame');
      run('set-game', { game: want });
    }
  }, [host]);
  useEffect(() => sfx('join'), [room.members.length]);
  const start = () => {
    if (readyCount < online.length && !confirm('مش الكل جاهز. نبلّش هيك؟')) return;
    run('start');
  };
  const slots = Math.max(0, min - online.length);
  return (
    <div className="lobby">
      <section className="lobby-game" style={meta ? { ['--g1' as string]: meta.colors[0], ['--g3' as string]: meta.colors[2] } : undefined}>
        <button className="lobby-cover" onClick={() => (host ? setPick(true) : setRules(true))} aria-label={host ? 'غيّر اللعبة' : 'القواعد'}>
          {gid === 'party' ? (
            <div className="party-cover">
              <Character avatar={{ c: 'battikh', col: -1, hat: 'crown', face: null, neck: null }} expr="win" size={90} still />
              <b>حفلة خبصة</b>
            </div>
          ) : (
            <Cover id={gid} />
          )}
          {host && (
            <span className="chip dark change">
              <Icon name="refresh" /> غيّر
            </span>
          )}
        </button>
        <div className="lobby-game-info">
          <span className="chip saffron">{host ? 'إنت المضيف' : 'اللعبة الجاية'}</span>
          <h1>{gid === 'party' ? 'حفلة خبصة' : meta!.name}</h1>
          <p>{gid === 'party' ? 'ألعاب ورا بعض، ونقاط للحفلة كلها.' : meta!.tagline}</p>
          <div className="row">
            <Btn size="sm" kind="stone" icon="info" onClick={() => setRules(true)}>
              كيف بنلعب؟
            </Btn>
            {host && (
              <Btn size="sm" kind="stone" icon="gear" onClick={() => setSettings(true)}>
                الإعدادات
              </Btn>
            )}
            {meta?.talky && <span className="chip sky"><Icon name="mic" /> الأحلى بالصوت</span>}
          </div>
        </div>
      </section>

      <section className="lobby-stage">
        <div className="lobby-crowd">
          {room.members.map((m, i) => (
            <div key={m.id} className="crowd-slot rise" style={{ animationDelay: `${i * 0.05}s` }}>
              {(m.ready || m.host) && <span className="ready-tag stamp">{m.host ? 'المضيف' : 'جاهز!'}</span>}
              <Token m={m} size={online.length > 8 ? 74 : 92} expr={m.ready ? 'win' : undefined} label={m.title ?? undefined} />
            </div>
          ))}
          {Array.from({ length: slots }, (_, i) => (
            <div key={`e${i}`} className="crowd-slot empty-slot">
              <div className="ghost-char">؟</div>
              <span>مستنيين...</span>
            </div>
          ))}
        </div>
        <Rooftop className="lobby-roof" />
      </section>

      {online.length < Math.max(min, 3) && (
        <section className="paper pad lobby-invite">
          <h3>ابعتوا الكود للشلة</h3>
          <Invite code={room.code} />
        </section>
      )}

      <div className="lobby-react">
        {REACTIONS.map((r) => (
          <button key={r} className="react-btn" onClick={() => (sendReact(r), sfx('pop'))} aria-label={r}>
            <Character avatar={me.avatar} expr={r} size={40} still />
          </button>
        ))}
      </div>

      <footer className="lobby-actions">
        <span className="chip dark">
          <span className="ltr">
            {readyCount}/{online.length}
          </span>{' '}
          جاهزين · {gid === 'party' ? 'من 3 لاعبين' : <span className="ltr">{min}–{max}</span>}
        </span>
        {host ? (
          <Btn kind="tomato" size="lg" icon="play" onClick={start} disabled={online.length < min || online.length > max} sound="pop">
            {online.length < min ? `بدنا ${min - online.length} كمان` : 'يلا نبلّش!'}
          </Btn>
        ) : (
          <Btn kind={me.ready ? 'mint' : 'saffron'} size="lg" icon={me.ready ? 'check' : 'hand'} onClick={() => run('ready', { on: !me.ready })}>
            {me.ready ? 'جاهز!' : 'أنا جاهز'}
          </Btn>
        )}
      </footer>

      <Sheet open={pick} onClose={() => setPick(false)} className="wide" label="اختار لعبة">
        <h2>اختار اللعبة</h2>
        <button className={`party-banner small ${gid === 'party' ? 'sel' : ''}`} onClick={() => (run('set-game', { game: 'party' }), setPick(false))}>
          <div>
            <h2>حفلة خبصة</h2>
            <p>ألعاب ورا بعض بدون ما تطلعوا من الغرفة</p>
          </div>
          <Icon name="party" />
        </button>
        <div className="game-grid compact">
          {GAME_IDS.map((g) => (
            <GameCard key={g} id={g} selected={gid === g} onClick={() => (run('set-game', { game: g }), setPick(false))} />
          ))}
        </div>
      </Sheet>
      <Sheet open={settings} onClose={() => setSettings(false)} label="الإعدادات">
        <h2>إعدادات {gid === 'party' ? 'الحفلة' : meta!.name}</h2>
        {gid === 'party' ? <PartyForm room={room} /> : <SettingsForm room={room} game={gid} />}
      </Sheet>
      <Sheet open={rules} onClose={() => setRules(false)} label="القواعد">
        {gid === 'party' ? (
          <>
            <h2>حفلة خبصة</h2>
            <ol className="rules">
              <li>اللعبة بتلف فيكم على كم لعبة ورا بعض بنفس الغرفة.</li>
              <li>بكل لعبة: الأول 10 نقاط حفلة، الثاني 7، الثالث 5، وهيك.</li>
              <li>آخر لعبة هي النهائي: النقاط دبل!</li>
              <li>بالآخر بنتوّج ملك الحفلة، مع ألقاب مضحكة للكل.</li>
            </ol>
          </>
        ) : (
          <GameRules id={gid} />
        )}
      </Sheet>
    </div>
  );
}
