/** What every game screen receives. */
import type { MemberView, RoomView } from '../../shared/protocol.ts';
import { sfx } from '../audio/audio.ts';
import { toast } from '../lib/toast.ts';
import { act, ActionError } from '../net/room.ts';

export interface GameProps<V = Record<string, any>> {
  room: RoomView;
  g: V & { phase: string; key: string; deadline: number | null; secs: number | null; paused: number | null; round: number; total: number; players: string[]; scores: Record<string, number>; names: Record<string, string> };
  me: string;
  host: boolean;
  m: (id: string) => MemberView | undefined;
  /** send a game action bound to the current phase key */
  send: (type: string, payload?: unknown, opts?: { quiet?: boolean }) => Promise<boolean>;
}

export function makeSend(key: string) {
  return async (type: string, payload?: unknown, opts?: { quiet?: boolean }) => {
    try {
      await act(`g:${type}`, payload ?? {}, type.startsWith('host:') ? undefined : key);
      return true;
    } catch (e) {
      if (!opts?.quiet) {
        const msg = e instanceof ActionError && e.code === 'STALE' ? 'فاتك الدور، الجولة تغيّرت.' : (e as Error).message;
        toast(msg, 'bad');
        sfx('bad');
      }
      return false;
    }
  };
}

export const nameOf = (room: RoomView, id: string | null | undefined) => (id ? (room.members.find((m) => m.id === id)?.name ?? (room.game?.names as Record<string, string> | undefined)?.[id] ?? '...') : '...');
