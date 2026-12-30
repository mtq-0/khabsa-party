/** Local preferences (volumes, quality, motion). */
import { Store } from './store.ts';

export interface Prefs {
  music: number;
  sfx: number;
  voice: number;
  quality: 'auto' | 'high' | 'low';
  haptics: boolean;
  micDevice: string | null;
  intro: boolean;
}
const DEFAULTS: Prefs = { music: 0.5, sfx: 0.8, voice: 1, quality: 'auto', haptics: true, micDevice: null, intro: true };

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('khabsa:prefs') ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}
export const prefs = new Store<Prefs>(load());
prefs.subscribe(() => localStorage.setItem('khabsa:prefs', JSON.stringify(prefs.get())));

/** low-end detection: few cores / little memory / save-data → lighter visuals */
export function lowFx(): boolean {
  const q = prefs.get().quality;
  if (q !== 'auto') return q === 'low';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (nav.hardwareConcurrency ?? 8) <= 4 && (nav.deviceMemory ?? 8) <= 3 ? true : !!nav.connection?.saveData;
}

export function buzz(ms = 12) {
  if (prefs.get().haptics && 'vibrate' in navigator) navigator.vibrate?.(ms);
}
