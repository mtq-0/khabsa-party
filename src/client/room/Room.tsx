import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { music, sfx, type Track } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Skyline } from '../art/Skyline.tsx';
import { GAMES } from '../../shared/games.ts';
import type { RoomView } from '../../shared/protocol.ts';
import { go } from '../lib/router.ts';
import { useStore } from '../lib/store.ts';
import { detach, joinRoom, netStatus, roomState } from '../net/room.ts';
import { leaveVoice, voice } from '../voice/voice.ts';
import { Btn, Spinner } from '../ui/kit.tsx';
import { makeSend, type GameProps } from './ctx.ts';
import { Lobby } from './Lobby.tsx';
import { Results } from './Results.tsx';
import { RoomBar, Reactions } from './RoomBar.tsx';
import { Countdown } from './Countdown.tsx';
import './room.css';

const GAME_SCREENS = {
  outsider: lazy(() => import('../games/Outsider.tsx')),
  'outsider-picture': lazy(() => import('../games/Outsider.tsx')),
  'odd-question': lazy(() => import('../games/OddQuestion.tsx')),
  'outsider-draw': lazy(() => import('../games/OutsiderDraw.tsx')),
  'most-likely': lazy(() => import('../games/MostLikely.tsx')),
  taboo: lazy(() => import('../games/Taboo.tsx')),
  'speed-quiz': lazy(() => import('../games/SpeedQuiz.tsx')),
  'draw-guess': lazy(() => import('../games/DrawGuess.tsx')),
  'innocent-suspect': lazy(() => import('../games/InnocentSuspect.tsx')),
  'believe-lie': lazy(() => import('../games/BelieveLie.tsx')),
  'cursed-word': lazy(() => import('../games/CursedWord.tsx')),
  'drawing-chaos': lazy(() => import('../games/DrawingChaos.tsx')),
  'secret-mission': lazy(() => import('../games/SecretMission.tsx')),
  court: lazy(() => import('../games/Court.tsx')),
  auction: lazy(() => import('../games/Auction.tsx')),
  'same-brain': lazy(() => import('../games/SameBrain.tsx')),
  'make-laugh': lazy(() => import('../games/MakeLaugh.tsx')),
  'five-seconds': lazy(() => import('../games/FiveSeconds.tsx')),
  'my-people': lazy(() => import('../games/MyPeople.tsx')),
  eyewitness: lazy(() => import('../games/Eyewitness.tsx')),
} as const;

function Message({ title, text, expr = 'confused' }: { title: string; text: string; expr?: 'confused' | 'lose' | 'surprised' }) {
  return (
    <div className="screen center room-msg">
      <Skyline className="bg-fixed" />
      <div className="paper pad msg-card pop">
        <Character avatar={{ c: 'khazzoun', col: -1, hat: null, face: null, neck: null }} expr={expr} size={130} />
        <h2>{title}</h2>
        <p>{text}</p>
        <Btn kind="tomato" icon="home" onClick={() => go('/')}>
          عالقائمة
        </Btn>
      </div>
    </div>
  );
}

function musicFor(room: RoomView | null): Track {
  if (!room) return null;
  if (room.stage === 'lobby' || room.stage === 'countdown') return room.gameId === 'party' ? 'party' : 'lobby';
  if (room.stage === 'results') return null;
  const fam = room.game ? GAMES[room.game.gameId as keyof typeof GAMES]?.family : null;
  return fam === 'deception' ? 'suspense' : fam === 'brains' || fam === 'strategy' ? 'think' : room.party ? 'party' : 'lobby';
}

/** A screen bug must never blank the whole room: show a recovery card instead. */
class Boundary extends Component<{ children: ReactNode; resetKey: string }, { err: boolean; key: string }> {
  state = { err: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { err: true };
  }
  static getDerivedStateFromProps(p: { resetKey: string }, s: { err: boolean; key: string }) {
    return p.resetKey !== s.key ? { err: false, key: p.resetKey } : null;
  }
  componentDidCatch(e: unknown) {
    console.error('game screen crashed', e);
  }
  render() {
    if (this.state.err)
      return (
        <div className="paper pad center-stack">
          <Character avatar={{ c: 'khazzoun', col: -1, hat: null, face: null, neck: null }} expr="confused" size={110} />
          <p>صار خلل بالشاشة. اللعبة لسا شغالة، وبترجع لحالها بالمرحلة الجاية.</p>
          <Btn kind="saffron" icon="refresh" onClick={() => location.reload()}>
            حدّث الصفحة
          </Btn>
        </div>
      );
    return this.props.children;
  }
}

function GameStage({ room }: { room: RoomView }) {
  const g = room.game!;
  const id = g.gameId as keyof typeof GAME_SCREENS;
  const Screen = GAME_SCREENS[id];
  const members = useMemo(() => new Map(room.members.map((m) => [m.id, m])), [room.members]);
  const props: GameProps = { room, g: g as GameProps['g'], me: room.me, host: room.hostId === room.me, m: (x) => members.get(x), send: makeSend(g.key as string) };
  const meta = GAMES[id];
  return (
    <div className="game-stage" style={{ ['--g1' as string]: meta.colors[0], ['--g2' as string]: meta.colors[1], ['--g3' as string]: meta.colors[2] }}>
      <Suspense
        fallback={
          <div className="center pad">
            <Spinner />
          </div>
        }
      >
        {!(g.players as string[]).includes(room.me) && <div className="banner b-sky spectate-note">إنت بتتفرج هالجولة. بتلعب باللعبة الجاية.</div>}
        <div className={(g.players as string[]).includes(room.me) ? '' : 'spectating'}>
          <Boundary resetKey={g.key as string}>
            <Screen key={`${g.gameId}-${g.round}-${(g.turnNo as number | undefined) ?? ''}`} {...props} />
          </Boundary>
        </div>
      </Suspense>
    </div>
  );
}

export default function Room({ code }: { code: string }) {
  const room = useStore(roomState);
  const status = useStore(netStatus);
  const [intro, setIntro] = useState<string | null>(null);
  const lastKey = useRef<string>('');
  useEffect(() => {
    joinRoom(code);
    return () => {
      if (voice.get().joined) leaveVoice();
      detach();
    };
  }, [code]);
  useEffect(() => {
    music(musicFor(room));
  }, [room?.stage, room?.gameId, room?.game?.gameId]);
  // game intro card whenever a new game starts
  const gid = room?.stage === 'playing' ? (room.game?.gameId as string) : null;
  useEffect(() => {
    if (!gid || !room) return;
    const k = `${gid}-${room.match}`;
    if (k === lastKey.current) return;
    lastKey.current = k;
    setIntro(gid);
    sfx('reveal');
    const t = setTimeout(() => setIntro(null), 2600);
    return () => clearTimeout(t);
  }, [gid]);
  if (status === 'missing') return <Message title="الغرفة مش موجودة" text="يمكن الكود غلط، أو الغرفة سكّرت لأنه ما حدا فيها من زمان." />;
  if (status === 'kicked') return <Message title="انطردت من الغرفة" text="المضيف طلّعك من هالغرفة." expr="lose" />;
  if (status === 'denied') return <Message title="ما فيك تدخل" text="الغرفة مقفولة أو مليانة. احكي مع المضيف." />;
  if (status === 'replaced') return <Message title="فتحت الغرفة بمكان ثاني" text="الغرفة مفتوحة عندك بتاب أو جهاز ثاني. كمّل من هناك." expr="surprised" />;
  if (status === 'left') return <Message title="طلعت من الغرفة" text="بتقدر ترجع بنفس الكود إذا لسا الشلة هناك." />;
  if (!room)
    return (
      <div className="screen center">
        <Skyline className="bg-fixed" />
        <div className="center-stack">
          <Spinner />
          <p>{status === 'reconnecting' ? 'بنحاول نرجع نتصل...' : 'داخلين عالغرفة...'}</p>
        </div>
      </div>
    );
  return (
    <div className={`screen room stage-${room.stage}`}>
      <Skyline className="bg-fixed" mood={room.stage === 'playing' ? 'night' : 'dusk'} lights={room.stage !== 'playing'} />
      <RoomBar room={room} />
      {status === 'reconnecting' && <div className="net-banner">انقطع النت... عم نرجع نتصل</div>}
      <main className="room-main">
        {(room.stage === 'lobby' || room.stage === 'countdown') && <Lobby room={room} />}
        {room.stage === 'playing' && room.game && <GameStage room={room} />}
        {room.stage === 'results' && <Results room={room} />}
      </main>
      {room.stage === 'countdown' && <Countdown room={room} />}
      {intro && (
        <div className="game-intro" onClick={() => setIntro(null)} style={{ ['--g1' as string]: GAMES[intro as keyof typeof GAMES].colors[0], ['--g3' as string]: GAMES[intro as keyof typeof GAMES].colors[2] }}>
          <div className="game-intro-card pop">
            {room.party && <span className="chip dark">{room.party.finale ? 'النهائي! نقاط دبل' : `اللعبة ${room.party.index + 1} من ${room.party.games.length}`}</span>}
            <h1>{GAMES[intro as keyof typeof GAMES].name}</h1>
            <p>{GAMES[intro as keyof typeof GAMES].tagline}</p>
          </div>
        </div>
      )}
      <Reactions room={room} />
    </div>
  );
}
