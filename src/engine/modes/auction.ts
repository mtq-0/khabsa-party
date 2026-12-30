/**
 * مزاد المجانين — open ascending auction of strange objects with hidden values (fake in-game money only).
 * One rotating player gets a private, truthful hint about each lot. Complete sets give a bonus.
 * Values are revealed in the final appraisal. Net worth = cash + item values + set bonuses.
 * Lot: present → bid → sold;  end: appraisal → finished
 */
import { GameError, base, baseView, finish, int, member, need, phase, shuffle, stat, type Base, type Ctx, type Mode } from '../kit.ts';
import type { LotItem } from '../content.ts';

export const SET_SIZE = 3;
export const SET_BONUS = 400;
const PRESENT = 6;
const SOLD = 6;
const APPRAISE_PER_PLAYER = 5;
const MIN_BID = 10;
const EXTEND_MS = 5000;

export interface AuctionState extends Base {
  cfg: { bid: number; cash: number };
  lots: LotItem[];
  tipster: Record<number, string>;
  cash: Record<string, number>;
  won: Record<string, number[]>;
  high: { pid: string; amount: number } | null;
  bids: { pid: string; amount: number }[];
  sold: { lot: number; pid: string | null; price: number }[];
  worth: Record<string, { cash: number; items: number; bonus: number; total: number; sets: string[] }> | null;
}

export function hintFor(v: number): string {
  if (v < 0) return 'بيني وبينك... هاد الغرض خسارة. لا تتورّط.';
  if (v < 150) return 'قيمته الحقيقية أقل من 150.';
  if (v < 350) return 'قيمته بين 150 و350.';
  if (v < 600) return 'قيمته بين 350 و600.';
  return 'هاد كنز! قيمته فوق 600.';
}

export function netWorth(cash: number, items: LotItem[]) {
  const value = items.reduce((t, i) => t + i.v, 0);
  const bySet: Record<string, number> = {};
  for (const i of items) bySet[i.set] = (bySet[i.set] ?? 0) + 1;
  const sets = Object.entries(bySet).filter(([, n]) => n >= SET_SIZE).map(([k]) => k);
  const bonus = Object.values(bySet).reduce((t, n) => t + Math.floor(n / SET_SIZE) * SET_BONUS, 0);
  return { cash, items: value, bonus, total: cash + value + bonus, sets };
}

export function createAuction(): Mode<AuctionState> {
  function present(s: AuctionState, ctx: Ctx) {
    s.round += 1;
    s.high = null;
    s.bids = [];
    phase(s, 'present', ctx, PRESENT);
  }
  function sell(s: AuctionState, ctx: Ctx) {
    const i = s.round - 1;
    if (s.high) {
      s.cash[s.high.pid] -= s.high.amount;
      (s.won[s.high.pid] ??= []).push(i);
    }
    s.sold.push({ lot: i, pid: s.high?.pid ?? null, price: s.high?.amount ?? 0 });
    phase(s, 'sold', ctx, SOLD);
  }
  function appraise(s: AuctionState, ctx: Ctx) {
    s.worth = Object.fromEntries(Object.keys(s.cash).map((p) => [p, netWorth(s.cash[p], (s.won[p] ?? []).map((i) => s.lots[i]))]));
    for (const [p, w] of Object.entries(s.worth)) {
      s.scores[p] = w.total;
      stat(s, p, 'auctionBest', w.total, 'max');
    }
    phase(s, 'appraisal', ctx, Math.min(40, APPRAISE_PER_PLAYER * Object.keys(s.cash).length + 4));
  }
  const mode: Mode<AuctionState> = {
    id: 'auction',
    init(input, ctx) {
      const st = input.settings;
      const lots = input.content.take('lots', Number(st.rounds));
      if (lots.length < 4) throw new GameError('CONTENT');
      const ids = input.players.map((p) => p.id);
      // tips rotate through a shuffled order so everybody gets the same number (±1)
      const order = shuffle(ids, ctx.rng);
      const s: AuctionState = {
        ...base('auction', input, lots.length),
        cfg: { bid: Number(st.bidSeconds), cash: Number(st.startCash) },
        lots,
        tipster: Object.fromEntries(lots.map((_, i) => [i, order[i % order.length]])),
        cash: Object.fromEntries(ids.map((p) => [p, Number(st.startCash)])),
        won: {},
        high: null,
        bids: [],
        sold: [],
        worth: null,
      };
      s.scores = { ...s.cash };
      present(s, ctx);
      return s;
    },
    act(s, pid, type, p, ctx) {
      if (type === 'host:skip') return mode.tick(s, ctx);
      member(s, pid);
      if (type !== 'bid') throw new GameError('INVALID');
      need(s, 'bid');
      const amount = int(p, 'amount', MIN_BID, 1_000_000);
      if (s.high?.pid === pid) throw new GameError('INVALID', 'إنت أعلى مزايد أصلاً.');
      if (amount <= (s.high?.amount ?? 0)) throw new GameError('STALE', 'في حدا زاود أكثر منك.');
      if (amount > s.cash[pid]) throw new GameError('INVALID', 'ما معك مصاري كفاية!');
      s.high = { pid, amount };
      s.bids.push({ pid, amount });
      if (s.bids.length > 30) s.bids.shift();
      // every bid gives the others at least 5 more seconds
      if (s.deadline != null && s.deadline - ctx.now < EXTEND_MS) s.deadline = ctx.now + EXTEND_MS;
    },
    tick(s, ctx) {
      if (s.phase === 'present') phase(s, 'bid', ctx, s.cfg.bid);
      else if (s.phase === 'bid') sell(s, ctx);
      else if (s.phase === 'sold') (s.round >= s.total ? appraise(s, ctx) : present(s, ctx));
      else if (s.phase === 'appraisal') {
        const rich = Object.entries(s.worth ?? {}).sort((a, b) => b[1].total - a[1].total)[0];
        finish(s, ctx, { awards: rich ? [{ playerId: rich[0], title: `ثروة ${rich[1].total} دينار خبصة` }] : [] });
      }
    },
    leave(s, pid, ctx) {
      s.players = s.players.filter((x) => x !== pid);
      if (s.done) return;
      if (!s.players.length) return finish(s, ctx);
      if (s.phase === 'bid' && s.high?.pid === pid) {
        // their bid stays valid: they bought it fair and square
      }
    },
    view(s, viewer, now) {
      const i = s.round - 1;
      const lot = s.lots[i];
      const end = s.phase === 'appraisal' || s.done;
      return {
        ...baseView(s, now),
        lot: lot ? { name: lot.name, desc: lot.desc, set: lot.set, index: i } : null,
        tipster: s.tipster[i] ?? null,
        hint: s.tipster[i] === viewer && lot ? hintFor(lot.v) : null,
        high: s.high,
        bids: s.bids.slice(-6),
        cash: s.cash,
        won: Object.fromEntries(Object.entries(s.won).map(([p, l]) => [p, l.map((k) => ({ name: s.lots[k].name, set: s.lots[k].set, v: end ? s.lots[k].v : null }))])),
        sold: s.sold.map((x) => ({ ...x, name: s.lots[x.lot].name })),
        worth: end ? s.worth : null,
        setSize: SET_SIZE,
        setBonus: SET_BONUS,
        minBid: MIN_BID,
        me: { isPlayer: s.players.includes(viewer) },
      };
    },
  };
  return mode;
}
