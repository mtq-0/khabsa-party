/**
 * Fixed-window rate limiter, one Durable Object per client IP. Counters live in memory: losing them on
 * eviction only makes the limiter briefly more lenient, never stricter.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './http.ts';

export class LimiterDO extends DurableObject<Env> {
  private windows = new Map<string, { start: number; n: number }>();

  async hit(key: string, limit: number, windowMs: number): Promise<boolean> {
    const now = Date.now();
    const w = this.windows.get(key);
    if (!w || now - w.start >= windowMs) {
      this.windows.set(key, { start: now, n: 1 });
      if (this.windows.size > 200) for (const [k, v] of this.windows) if (now - v.start > 3600_000) this.windows.delete(k);
      return true;
    }
    w.n += 1;
    return w.n <= limit;
  }
}

export async function limit(env: Env, ip: string, key: string, max: number, windowMs: number): Promise<boolean> {
  const stub = env.LIMITER.get(env.LIMITER.idFromName(ip)) as unknown as LimiterDO;
  try {
    return await stub.hit(key, max, windowMs);
  } catch {
    return true; // fail open: the limiter must never take the game down
  }
}
