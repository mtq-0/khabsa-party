import { describe, expect, it } from 'vitest';
import { GAMES } from '../src/shared/games.ts';
import { ALL, Sim } from './helpers.ts';

describe('every mode completes on timers alone (AFK players cannot stall a game)', () => {
  for (const id of ALL) {
    for (const n of [GAMES[id].min, Math.min(GAMES[id].max, 6)]) {
      it(`${id} with ${n} players`, () => {
        const sim = new Sim(id, Math.max(n, 1));
        expect(sim.runOut()).toBe(true);
        expect(sim.s.results).toBeTruthy();
        expect(sim.s.results!.ranking.length).toBe(Math.max(n, 1));
        // the state survives JSON persistence
        expect(JSON.parse(JSON.stringify(sim.s))).toEqual(sim.s);
      });
    }
  }
});
