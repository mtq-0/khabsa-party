/** The signed-in (or guest) player. */
import type { Avatar } from '../../shared/characters.ts';
import { api } from './api.ts';
import { Store } from './store.ts';

export interface Me {
  id: string;
  name: string;
  username: string | null;
  guest: boolean;
  avatar: Avatar;
  title: string | null;
  titles: string[];
  xp: number;
  level: number;
  levelInto: number;
  levelNeed: number;
  friendCode: string;
  achievements: { id: string; at: number }[];
  stats: Record<string, number>;
}

export const me = new Store<Me | null | undefined>(undefined);

export async function loadMe() {
  try {
    me.set(await api<Me | null>('/session'));
  } catch {
    // keep what we have (a flaky network must not log anybody out); first load falls back to "no session"
    if (me.get() === undefined) me.set(null);
  }
}
export async function guest(name: string, avatar?: Avatar) {
  me.set(await api<Me>('/guest', { body: { name, avatar } }));
}
export async function updateMe(patch: Partial<Pick<Me, 'name' | 'avatar' | 'title'>>) {
  me.set(await api<Me>('/me', { method: 'PUT', body: patch }));
}
export async function logout() {
  await api('/logout', { method: 'POST', body: {} });
  me.set(null);
}
