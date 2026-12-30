import { lazy, Suspense, useEffect, useState } from 'react';
import { music } from './audio/audio.ts';
import { match, useRoute } from './lib/router.ts';
import { prefs } from './lib/prefs.ts';
import { loadMe, me } from './lib/session.ts';
import { useStore } from './lib/store.ts';
import { Intro } from './screens/Intro.tsx';
import { Home } from './screens/Home.tsx';
import { Onboard } from './screens/Onboard.tsx';
import { Spinner, Toasts } from './ui/kit.tsx';

const Room = lazy(() => import('./room/Room.tsx'));
const Games = lazy(() => import('./screens/Games.tsx'));
const Studio = lazy(() => import('./screens/Studio.tsx'));
const Profile = lazy(() => import('./screens/Profile.tsx'));
const Friends = lazy(() => import('./screens/Friends.tsx'));
const Settings = lazy(() => import('./screens/Settings.tsx'));
const Leaderboard = lazy(() => import('./screens/Leaderboard.tsx'));

function Loading() {
  return (
    <div className="screen center">
      <Spinner />
    </div>
  );
}

export function App() {
  const path = useRoute();
  const user = useStore(me);
  const [intro, setIntro] = useState(() => prefs.get().intro && !sessionStorage.getItem('khabsa:intro') && !path.startsWith('/r/'));
  useEffect(() => {
    loadMe();
  }, []);
  const room = match('/r/:code', path);
  useEffect(() => {
    if (!room) music(intro ? null : 'menu');
  }, [room, intro]);

  if (intro)
    return (
      <Intro
        onDone={() => {
          sessionStorage.setItem('khabsa:intro', '1');
          setIntro(false);
        }}
      />
    );
  if (user === undefined) return <Loading />;

  let page;
  if (room) page = user ? <Room code={room.code.toUpperCase()} /> : <Onboard reason="room" />;
  else if (path.startsWith('/games')) page = <Games id={match('/games/:id', path)?.id} />;
  else if (path === '/studio') page = user ? <Studio /> : <Onboard />;
  else if (path === '/profile') page = user ? <Profile /> : <Onboard />;
  else if (path === '/friends') page = user ? <Friends /> : <Onboard />;
  else if (path === '/leaderboard') page = user ? <Leaderboard /> : <Onboard />;
  else if (path === '/settings') page = <Settings />;
  else page = <Home />;
  return (
    <>
      <Suspense fallback={<Loading />}>{page}</Suspense>
      <Toasts />
    </>
  );
}
