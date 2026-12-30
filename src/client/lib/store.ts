/** Minimal observable store + React hook (no external state library needed). */
import { useSyncExternalStore } from 'react';

export class Store<T> {
  private subs = new Set<() => void>();
  constructor(private value: T) {}
  get = () => this.value;
  set = (v: T | ((prev: T) => T)) => {
    this.value = typeof v === 'function' ? (v as (p: T) => T)(this.value) : v;
    for (const s of this.subs) s();
  };
  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };
}

export function useStore<T, S = T>(store: Store<T>, select: (v: T) => S = (v) => v as unknown as S): S {
  return useSyncExternalStore(store.subscribe, () => select(store.get()), () => select(store.get()));
}
