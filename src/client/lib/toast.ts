import { Store } from './store.ts';
export interface Toast { id: number; text: string; kind: 'info' | 'good' | 'bad' }
export const toasts = new Store<Toast[]>([]);
let n = 0;
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 2800) {
  const t = { id: ++n, text, kind };
  toasts.set((l) => [...l.slice(-2), t]);
  setTimeout(() => toasts.set((l) => l.filter((x) => x.id !== t.id)), ms);
}
