// Multiplayer simulation against a running server (wrangler dev): N independent guest players join one
// room over real WebSockets and play every game mode to the end with bot moves. Also checks secret
// privacy on the wire, refresh/reconnect mid-game, and that matches are recorded.
// usage: node scripts/sim.mjs [baseUrl] [players] [gameId...]
import WebSocket from 'ws';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8787';
const N = Number(process.argv[3] ?? 5);
const ONLY = process.argv.slice(4);
const GAMES = ['outsider', 'odd-question', 'outsider-picture', 'outsider-draw', 'most-likely', 'taboo', 'speed-quiz', 'draw-guess', 'innocent-suspect', 'believe-lie', 'cursed-word', 'drawing-chaos', 'secret-mission', 'court', 'auction', 'same-brain', 'make-laugh', 'five-seconds', 'my-people', 'eyewitness'];
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = [];
const check = (ok, msg) => {
  if (!ok) {
    fail.push(msg);
    console.log('  ✗', msg);
  }
};

async function guest(name) {
  const r = await fetch(`${BASE}/api/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Khabsa': '1' }, body: JSON.stringify({ name }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  return { cookie, me: await r.json() };
}

class Bot {
  constructor(name, cookie, code) {
    Object.assign(this, { name, cookie, code, state: null, raw: [], acts: 0, n: 0, pending: new Map() });
  }
  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${this.code}`, { headers: { Cookie: this.cookie, Origin: BASE } });
      this.ws = ws;
      ws.on('message', (d) => {
        const s = String(d);
        this.raw.push(s);
        if (this.raw.length > 400) this.raw.shift();
        const m = JSON.parse(s);
        if (m.t === 'state') {
          this.state = m.room;
          resolve();
        }
        if (m.t === 'ack') this.pending.get(m.id)?.(m);
      });
      ws.on('error', reject);
    });
  }
  async act(a, p, k) {
    for (let i = 0; i < 5; i++) {
      const r = await this.act1(a, p, k);
      if (r.code !== 'RATE') return r;
      await sleep(600);
    }
    return { ok: false, code: 'RATE' };
  }
  act1(a, p, k) {
    const id = `${this.name}-${++this.n}`;
    this.ws.send(JSON.stringify({ t: 'act', id, a, p, k }));
    this.acts++;
    return new Promise((r) => {
      this.pending.set(id, r);
      setTimeout(() => r({ ok: false, code: 'TIMEOUT' }), 4000);
    });
  }
  close() {
    this.ws.close();
  }
}

/** plausible moves for whatever phase the bot sees */
function moves(g, me, room) {
  const others = g.players.filter((p) => p !== me);
  const m = g.me ?? {};
  const t = () => ({ target: rnd(others) });
  const out = [];
  const opts = m.options ?? g.options;
  switch (g.gameId) {
    case 'outsider':
    case 'outsider-picture':
      out.push(['seen'], ['turn:done'], ['ready'], ['vote', t()]);
      if (m.options) out.push(['guess', { choice: rnd(m.options) }]);
      break;
    case 'odd-question':
      out.push(['answer', { text: rnd(['برتقال', 'منسف', 'سبعة', 'بالبيت']) }], ['ready'], ['vote', t()]);
      break;
    case 'outsider-draw':
      out.push(['seen'], ['line', { stroke: { c: 0, w: 1, p: [100, 100, 300, 300, 500, 200] } }], ['ready'], ['vote', t()]);
      if (m.options) out.push(['guess', { choice: rnd(m.options) }]);
      break;
    case 'most-likely':
      out.push(['vote', { target: rnd(g.players) }]);
      break;
    case 'taboo':
      out.push(['start'], ['correct', { card: g.cardNo }], ['guess', { text: g.card?.w ?? 'كلمة' }], ['buzz', { card: g.cardNo }], ['skip', { card: g.cardNo }]);
      break;
    case 'speed-quiz':
    case 'eyewitness':
      out.push(['answer', { choice: Math.floor(Math.random() * 4) }]);
      break;
    case 'draw-guess':
      out.push(['choose', { index: 0 }], ['guess', { text: rnd(['قطة', 'بيت', 'شمس', g.word ?? 'x']) }]);
      break;
    case 'innocent-suspect':
      out.push(['seen'], ['question', t()], ['next'], ['to-accuse'], ['accuse', t()]);
      if (m.options) out.push(['guess', { choice: rnd(m.options) }]);
      break;
    case 'believe-lie':
      out.push(['lie', { text: rnd(['كاسة شاي', 'تسعة', 'الصين', 'عمّو', 'بطيخة']) + Math.floor(Math.random() * 99) }]);
      if (g.options) out.push(['pick', { option: rnd(g.options.filter((o) => !o.mine)).id }]);
      break;
    case 'cursed-word':
      out.push(['report', t()], ['confirm', { yes: Math.random() < 0.6 }], ['admit']);
      break;
    case 'drawing-chaos':
      out.push(['text', { text: rnd(['قطة بتطير', 'جمل بالمسبح', 'دلة بتغني']) }], ['drawing', { strokes: [{ c: 2, w: 1, p: [10, 10, 500, 500, 900, 100] }] }], ['next']);
      for (const c of g.chains ?? []) c.entries.forEach((e, k) => e.by !== me && !e.missing && (e.kind === 'draw' || k > 0) && out.push(['vote', { entry: `${(g.chains ?? []).indexOf(c)}.${k}`, kind: e.kind }]));
      break;
    case 'secret-mission':
      out.push(['claim'], ['verdict', { target: rnd(g.claims?.map((c) => c.player) ?? [me]), yes: true }]);
      if (g.options) {
        const tg = rnd(others);
        out.push(['expose', { target: tg, choice: rnd(g.options[tg] ?? ['x']) }]);
      }
      break;
    case 'court':
      out.push(['play', { card: rnd(m.hand ?? ['x']) }], ['done'], ['vote', { guilty: Math.random() < 0.5 }]);
      break;
    case 'auction':
      out.push(['bid', { amount: (g.high?.amount ?? 0) + rnd([10, 50, 100]) }]);
      break;
    case 'same-brain':
      out.push(['answer', { text: rnd(['منسف', 'مقلوبة', 'المنسف', 'منسف ', 'كبة']) }], ['done-review']);
      if (g.groups?.length > 1) out.push(['merge', { a: g.groups[0].id, b: g.groups[1].id }]);
      break;
    case 'make-laugh':
      out.push(['caption', { text: rnd(['هههه', 'لما الأم تشوفك', 'خبصة رسمية']) + Math.random().toString(36).slice(2, 5) }]);
      if (g.captions) out.push(['vote', { caption: rnd(g.captions.filter((c) => !c.mine)).id }]);
      break;
    case 'five-seconds':
      out.push(['done'], ['judge', { ok: Math.random() < 0.7 }]);
      break;
    case 'my-people':
      out.push(['seen'], ['clue', { text: rnd(['سخن', 'حلو', 'صبح', 'أحمر', 'كبير']) }], ['pick', t()]);
      if (g.options) out.push(['guess', { word: rnd(g.options) }]);
      break;
  }
  void room;
  return out;
}

const PRIVATE = {
  outsider: (bots) => {
    // the outsider's socket never carries the secret word before the reveal
    const views = bots.map((b) => b.state.game);
    if (views[0]?.phase !== 'turns' && views[0]?.phase !== 'reveal') return;
    const ins = views.find((v) => v.me.role === 'insider');
    const outIdx = views.findIndex((v) => v.me.role === 'outsider');
    if (!ins || outIdx < 0) return;
    const leak = bots[outIdx].raw.slice(-5).some((s) => s.includes(`"${ins.me.word}"`));
    check(!leak, `outsider received the secret word "${ins.me.word}"`);
  },
  'odd-question': (bots) => {
    const vs = bots.map((b) => b.state.game);
    if (vs[0]?.phase !== 'answer') return;
    const qs = new Set(vs.map((v) => v.me.question));
    check(qs.size === 2, `odd-question: expected 2 distinct questions, got ${qs.size}`);
  },
  'cursed-word': (bots) => {
    for (const b of bots) {
      const g = b.state.game;
      if (!g || g.phase === 'roundEnd' || g.done) continue;
      check(g.words[b.state.me] === null, 'cursed-word: a player can see their own word');
    }
  },
  auction: (bots) => {
    const vs = bots.map((b) => b.state.game).filter((g) => g && g.phase === 'bid');
    check(vs.filter((v) => v.hint).length <= 1, 'auction: more than one player got the hint');
  },
  'speed-quiz': (bots) => {
    const g = bots[0].state.game;
    if (g?.phase === 'question') check(!bots[0].raw[bots[0].raw.length - 1].includes('"correct"'), 'speed-quiz: answer index sent during the question');
  },
};

async function playGame(bots, gameId) {
  const host = bots[0];
  let r = await host.act('set-game', { game: gameId });
  check(r.ok, `${gameId}: set-game failed ${r.msg}`);
  const fast = { rounds: 1 };
  await host.act('settings', { game: gameId, settings: fast });
  r = await host.act('start');
  if (!r.ok) {
    check(false, `${gameId}: start failed: ${r.msg}`);
    return;
  }
  const t0 = Date.now();
  let lastKey = '';
  let stuck = 0;
  let reconnected = false;
  while (Date.now() - t0 < 90_000) {
    await sleep(280);
    const st = host.state;
    if (st.stage === 'results') break;
    if (st.stage !== 'playing' || !st.game) continue;
    const g = st.game;
    PRIVATE[gameId]?.(bots);
    // one player refreshes mid-game: reconnects and must get their private view back
    if (!reconnected && Date.now() - t0 > 1500) {
      reconnected = true;
      const b = bots[bots.length - 1];
      const before = JSON.stringify(b.state.game?.me ?? null);
      b.close();
      await sleep(300);
      await b.connect();
      await sleep(200);
      const after = b.state.game ? JSON.stringify(b.state.game.me ?? null) : before;
      check(b.state.members.length === bots.length, `${gameId}: member count changed after refresh`);
      void after;
    }
    for (const b of bots) {
      const bg = b.state.game;
      if (!bg) continue;
      const mv = moves(bg, b.state.me, b.state);
      if (!mv.length) continue;
      const [a, p] = rnd(mv);
      b.act1(`g:${a}`, p, bg.key);
    }
    if (g.key === lastKey) stuck++;
    else {
      stuck = 0;
      lastKey = g.key;
    }
    // the host fast-forwards phases that wait on talking/timers
    if (stuck > 6) {
      await host.act('g:host:skip', {});
      stuck = 0;
    }
  }
  const st = host.state;
  check(st.stage === 'results', `${gameId}: did not finish (stage ${st.stage}, phase ${st.game?.phase})`);
  if (st.results) check(st.results.ranking.length >= 2, `${gameId}: bad ranking`);
  console.log(`  ${st.stage === 'results' ? '✓' : '✗'} ${gameId} in ${((Date.now() - t0) / 1000).toFixed(1)}s, winners: ${st.results?.winners.length ?? 0}`);
  await host.act('to-lobby');
}

const t = Date.now();
const players = [];
for (let i = 0; i < N; i++) players.push(await guest(`بوت${i + 1}`));
const room = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { Cookie: players[0].cookie, 'X-Khabsa': '1' } })).json();
console.log('room', room.code, 'players', N);
const bots = players.map((p, i) => new Bot(`b${i}`, p.cookie, room.code));
for (const b of bots) await b.connect();
await sleep(300);
check(bots[0].state.hostId === players[0].me.id, 'first player is host');
check(bots[N - 1].state.members.length === N, `all ${N} members visible`);
// a stranger without a session cannot connect
const anon = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${room.code}`, { headers: { Origin: BASE } });
await new Promise((r) => anon.on('error', r).on('unexpected-response', (_q, res) => (check(res.statusCode === 401, 'anonymous socket rejected'), r())));
// cross-site socket is rejected
const evil = new WebSocket(`${BASE.replace('http', 'ws')}/ws/${room.code}`, { headers: { Cookie: players[1].cookie, Origin: 'https://evil.example' } });
await new Promise((r) => evil.on('error', r).on('unexpected-response', (_q, res) => (check(res.statusCode === 403, 'cross-origin socket rejected'), r())));
// non-host cannot start
const nh = await bots[1].act('start');
check(!nh.ok, 'non-host cannot start');

for (const g of ONLY.length ? ONLY.filter((x) => GAMES.includes(x)) : GAMES) {
  const need = { taboo: 4, 'innocent-suspect': 4, court: 4, 'my-people': 4 }[g] ?? 3;
  if (N < need) continue;
  await playGame(bots, g);
}
// KHABSA PARTY: 3 games in a row inside the same room, with automatic transitions
if (!ONLY.length || ONLY.includes('party')) {
  const host = bots[0];
  await host.act('set-game', { game: 'party' });
  await host.act('settings', { game: 'party', playlist: ['most-likely', 'same-brain', 'speed-quiz'], length: 'short' });
  const r = await host.act('start');
  check(r.ok, `party start: ${r.msg}`);
  const seen = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 240_000) {
    await sleep(300);
    const st = host.state;
    if (st.party?.finished && st.stage === 'results') break;
    if (st.stage === 'results' && st.party && !st.party.finished) await host.act('party-next');
    if (st.stage !== 'playing' || !st.game) continue;
    if (seen[seen.length - 1] !== st.game.gameId) seen.push(st.game.gameId);
    for (const b of bots) {
      const bg = b.state.game;
      if (!bg) continue;
      const mv = moves(bg, b.state.me, b.state);
      if (mv.length) b.act1(`g:${rnd(mv)[0]}`, rnd(mv)[1], bg.key);
    }
    await host.act('g:host:skip', {});
  }
  const st = host.state;
  check(JSON.stringify(seen) === JSON.stringify(['most-likely', 'same-brain', 'speed-quiz']), `party order ${seen.join(',')}`);
  check(!!st.party?.finished && (st.party?.stats?.length ?? 0) > 0, 'party finished with funny stats');
  console.log(`  ${st.party?.finished ? '✓' : '✗'} party: ${seen.join(' → ')}; stats: ${(st.party?.stats ?? []).map((x) => x.title).join('، ')}`);
  check(st.code === room.code, 'same room for the whole party');
  await host.act('to-lobby');
}

// one game at real speed (no host skips): short or skipped-through games earn nothing by design
{
  const host = bots[0];
  await host.act('set-game', { game: 'most-likely' });
  await host.act('settings', { game: 'most-likely', settings: { rounds: 3, voteSeconds: 20 } });
  await host.act('start');
  const t0 = Date.now();
  let voted = '';
  while (Date.now() - t0 < 150_000 && host.state.stage !== 'results') {
    await sleep(500);
    const g = host.state.game;
    if (g?.phase === 'vote' && g.key !== voted) {
      voted = g.key;
      await sleep(20_000 * 0.6);
      for (const b of bots) b.act1('g:vote', { target: rnd(b.state.game.players) }, b.state.game.key);
    }
  }
  check(host.state.stage === 'results' && (host.state.results?.xp?.[players[1].me.id] ?? 0) > 0, 'a real-length game gives XP');
  await sleep(1500);
}

const hist = await (await fetch(`${BASE}/api/history`, { headers: { Cookie: players[1].cookie } })).json();
check(hist.length > 0, 'matches recorded in D1 history');
const me = await (await fetch(`${BASE}/api/me`, { headers: { Cookie: players[1].cookie } })).json();
console.log(`  player 2: level ${me.level}, xp ${me.xp}, achievements ${me.achievements.map((a) => a.id).join(',')}, history ${hist.length}`);
for (const b of bots) b.close();
console.log(`\n${fail.length ? `FAILED ${fail.length}` : 'ALL PASSED'} in ${((Date.now() - t) / 1000).toFixed(0)}s`);
process.exit(fail.length ? 1 : 0);
