/**
 * Worker entry: JSON API, room WebSocket routing, static assets (SPA).
 */
import { sanitizeAvatar } from '../shared/characters.ts';
import { availableTitles, levelFromXp } from '../shared/progression.ts';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, isRoomCode } from '../shared/protocol.ts';
import { cleanText, validName } from '../shared/text.ts';
import { createGuest, currentUser, endSession, hashPassword, newSession, requireUser, sessionCookie, validPassword, validUsername, verifyPassword, type UserRow } from './auth.ts';
import { HttpError, SECURITY_HEADERS, body, checkMutation, clientIp, errorResponse, json, type Env } from './http.ts';
import { limit } from './limiter.ts';
import { achievementsOf, addRecentAsFriend, friends, history, leaderboard, meView, parseAvatar, requestFriend, respondFriend, roomProfile } from './users.ts';

export { RoomDO } from './roomDO.ts';
export { LimiterDO } from './limiter.ts';

function roomCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return [...b].map((x) => ROOM_CODE_ALPHABET[x % ROOM_CODE_ALPHABET.length]).join('');
}

async function guard(env: Env, req: Request, key: string, max: number, windowMs = 60_000) {
  if (!(await limit(env, clientIp(req), key, max, windowMs))) throw new HttpError(429, 'RATE', 'كثير طلبات. استنى دقيقة وجرّب.');
}

const room = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  checkMutation(req);
  const path = url.pathname.slice(4); // strip /api
  const m = req.method;

  if (path === '/health') return json({ ok: true });

  // ------------------------------------------------------------- session
  if (path === '/guest' && m === 'POST') {
    await guard(env, req, 'guest', 40);
    const b = await body(req);
    const existing = await currentUser(env, req);
    if (existing) return json(await meView(env, existing));
    const u = await createGuest(env, b.name, b.avatar ? sanitizeAvatar(b.avatar, 1) : undefined);
    const token = await newSession(env, u.id);
    return json(await meView(env, u), 200, { 'Set-Cookie': sessionCookie(env, token) });
  }
  if (path === '/register' && m === 'POST') {
    await guard(env, req, 'auth', 10);
    const b = await body(req);
    const username = validUsername(b.username);
    const password = validPassword(b.password);
    if (!username) throw new HttpError(400, 'USERNAME', 'اسم المستخدم: 3 لـ 20 حرف إنجليزي أو أرقام أو _.');
    if (!password) throw new HttpError(400, 'PASSWORD', 'كلمة السر لازم تكون 8 أحرف على الأقل.');
    const taken = await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first();
    if (taken) throw new HttpError(409, 'TAKEN', 'اسم المستخدم محجوز.');
    const pass = await hashPassword(env, password);
    let u = await currentUser(env, req);
    if (u && u.guest) {
      // the guest keeps all progress: upgrade in place
      await env.DB.prepare('UPDATE users SET username = ?, pass = ?, guest = 0 WHERE id = ?').bind(username, pass, u.id).run();
    } else {
      u = await createGuest(env, b.name ?? username);
      await env.DB.prepare('UPDATE users SET username = ?, pass = ?, guest = 0 WHERE id = ?').bind(username, pass, u.id).run();
    }
    const fresh = (await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(u.id).first<UserRow>())!;
    await endSession(env, req);
    const token = await newSession(env, fresh.id);
    return json(await meView(env, fresh), 200, { 'Set-Cookie': sessionCookie(env, token) });
  }
  if (path === '/login' && m === 'POST') {
    await guard(env, req, 'auth', 10);
    const b = await body(req);
    const username = validUsername(b.username);
    const u = username ? await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first<UserRow>() : null;
    // unknown users cost the same time as real ones (no username probing by timing)
    const ok = await verifyPassword(u?.pass ?? `pbkdf2$${Number(env.PBKDF2_ITERATIONS ?? 100_000)}$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`, String(b.password ?? ''));
    if (!u || !ok) throw new HttpError(401, 'LOGIN', 'اسم المستخدم أو كلمة السر غلط.');
    await endSession(env, req);
    const token = await newSession(env, u.id);
    return json(await meView(env, u), 200, { 'Set-Cookie': sessionCookie(env, token) });
  }
  if (path === '/logout' && m === 'POST') {
    await endSession(env, req);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(env, '', 0) });
  }

  if (path === '/session' && m === 'GET') {
    // like /me, but "no session" is a normal answer (no 401 noise on first visit)
    const u = await currentUser(env, req);
    return json(u ? await meView(env, u) : null);
  }

  // everything below needs a session
  const me = await requireUser(env, req);

  if (path === '/me' && m === 'GET') {
    await env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(Date.now(), me.id).run();
    return json(await meView(env, me));
  }
  if (path === '/me' && m === 'PUT') {
    await guard(env, req, 'profile', 30);
    const b = await body(req);
    const ach = await achievementsOf(env, me.id);
    const level = levelFromXp(me.xp).level;
    const name = b.name === undefined ? me.name : validName(b.name);
    if (!name) throw new HttpError(400, 'NAME', 'الاسم لازم يكون من 2 لـ 16 حرف، بدون رموز أو كلام عيب.');
    const avatar = b.avatar === undefined ? parseAvatar(me.avatar) : sanitizeAvatar(b.avatar, level, ach);
    let title = me.title;
    if (b.title !== undefined) title = typeof b.title === 'string' && availableTitles(level, ach).includes(b.title) ? b.title : null;
    await env.DB.prepare('UPDATE users SET name = ?, avatar = ?, title = ? WHERE id = ?').bind(name, JSON.stringify(avatar), title, me.id).run();
    return json(await meView(env, { ...me, name, avatar: JSON.stringify(avatar), title }));
  }
  if (path === '/history' && m === 'GET') return json(await history(env, me.id));
  if (path === '/leaderboard' && m === 'GET') return json(await leaderboard(env, me.id, url.searchParams.get('scope') ?? 'friends'));

  // ------------------------------------------------------------- friends
  if (path === '/friends' && m === 'GET') return json(await friends(env, me.id));
  if (path === '/friends/request' && m === 'POST') {
    await guard(env, req, 'friend', 20);
    const b = await body(req);
    return json(b.userId ? await addRecentAsFriend(env, me.id, b.userId) : await requestFriend(env, me.id, b.code));
  }
  if (path === '/friends/respond' && m === 'POST') {
    const b = await body(req);
    return json(await respondFriend(env, me.id, b.userId, b.accept));
  }

  // ------------------------------------------------------------- rooms
  if (path === '/rooms' && m === 'POST') {
    await guard(env, req, 'room', 12);
    for (let i = 0; i < 6; i++) {
      const code = roomCode();
      const r = await room(env, code).fetch(`https://room/create?code=${code}`);
      if (r.ok) return json({ code });
    }
    throw new HttpError(503, 'BUSY', 'جرّب كمان مرة.');
  }
  const info = path.match(/^\/rooms\/([A-Z0-9]+)$/);
  if (info && m === 'GET') {
    await guard(env, req, 'room-info', 60);
    if (!isRoomCode(info[1])) return json({ exists: false });
    const r = await room(env, info[1]).fetch('https://room/info');
    return json(await r.json());
  }

  // ------------------------------------------------------------- voice
  if (path === '/voice/ice' && m === 'GET') {
    await guard(env, req, 'ice', 30);
    const ice: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
    if (env.TURN_KEY_ID && env.TURN_KEY_TOKEN) {
      try {
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl: 7200 }),
        });
        if (r.ok) {
          const j = (await r.json()) as { iceServers: RTCIceServer[] };
          return json({ iceServers: j.iceServers, relay: true });
        }
      } catch (e) {
        console.error('turn', e);
      }
    }
    return json({ iceServers: ice, relay: false });
  }

  // ------------------------------------------------------------- moderation
  if (path === '/report' && m === 'POST') {
    await guard(env, req, 'report', 10, 600_000);
    const b = await body(req);
    const reason = cleanText(b.reason, 40);
    if (!reason) throw new HttpError(400, 'BAD', 'اختار سبب.');
    await env.DB.prepare('INSERT INTO reports (reporter, target, room, reason, context, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(me.id, typeof b.target === 'string' ? b.target.slice(0, 40) : null, isRoomCode(b.room) ? b.room : null, reason, cleanText(b.context, 400), Date.now())
      .run();
    return json({ ok: true });
  }

  throw new HttpError(404, 'NOT_FOUND', 'مش موجود.');
}

async function websocket(req: Request, env: Env, code: string): Promise<Response> {
  if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
  // cross-site WebSocket hijacking: the cookie would be sent from any site, so pin the origin
  const origin = req.headers.get('Origin');
  if (origin && origin !== new URL(req.url).origin) return new Response('bad origin', { status: 403 });
  if (!isRoomCode(code)) return new Response('bad code', { status: 400 });
  if (!(await limit(env, clientIp(req), 'ws', 150, 60_000))) return new Response('rate', { status: 429 });
  const u = await currentUser(env, req);
  if (!u) return new Response('unauthorized', { status: 401 });
  const profile = await roomProfile(env, u);
  await env.DB.prepare('UPDATE users SET room = ?, last_seen = ? WHERE id = ?').bind(code, Date.now(), u.id).run();
  const headers = new Headers(req.headers);
  headers.set('X-Profile', encodeURIComponent(JSON.stringify(profile)));
  return room(env, code).fetch(new Request('https://room/ws', { headers }));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, env, url);
      const ws = url.pathname.match(/^\/ws\/([A-Za-z0-9]+)$/);
      if (ws) return await websocket(req, env, ws[1].toUpperCase());
    } catch (e) {
      return errorResponse(e);
    }
    const res = await env.ASSETS.fetch(req);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
    return out;
  },
} satisfies ExportedHandler<Env>;
