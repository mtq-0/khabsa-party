/** Tiny History-API router. Routes are matched in App.tsx. */
import { Store, useStore } from './store.ts';

export const route = new Store<string>(location.pathname + location.search);

export function go(path: string, replace = false) {
  if (path === route.get()) return;
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  route.set(path);
  window.scrollTo(0, 0);
}
export function back(fallback = '/') {
  if (history.length > 1 && document.referrer.startsWith(location.origin)) history.back();
  else go(fallback, true);
}
window.addEventListener('popstate', () => route.set(location.pathname + location.search));

export function useRoute() {
  return useStore(route);
}

export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/');
  const a = path.split('?')[0].split('/');
  if (p.length !== a.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) out[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return out;
}
