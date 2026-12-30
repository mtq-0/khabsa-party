import { useEffect, useRef } from 'react';
import { sfx } from '../audio/audio.ts';
import { GAMES } from '../../shared/games.ts';
import type { RoomView } from '../../shared/protocol.ts';
import { act } from '../net/room.ts';
import { Btn, useNow } from '../ui/kit.tsx';

export function Countdown({ room }: { room: RoomView }) {
  const now = useNow(100);
  const left = Math.max(0, Math.ceil(((room.countdownEnd ?? now) - now) / 1000));
  const last = useRef(-1);
  useEffect(() => {
    if (left === last.current) return;
    last.current = left;
    sfx(left > 0 ? 'beep' : 'go');
  }, [left]);
  const gid = room.party ? room.party.games[room.party.index] : room.gameId;
  const name = gid === 'party' ? 'حفلة خبصة' : GAMES[gid].name;
  return (
    <div className="countdown" role="status">
      <p className="cd-name">{name}</p>
      <div key={left} className="cd-num pop">
        {left > 0 ? left : 'يلا!'}
      </div>
      {room.hostId === room.me && (
        <Btn kind="ghost" size="sm" onClick={() => act('cancel-start').catch(() => {})}>
          استنوا!
        </Btn>
      )}
    </div>
  );
}
