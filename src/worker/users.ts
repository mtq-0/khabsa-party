/** Profiles, progression, friends and leaderboards (D1). All queries are parameterised. */
import { DEFAULT_AVATAR, sanitizeAvatar, type Avatar } from '../shared/characters.ts';
import { ACHIEVEMENTS, MAX_STATS, availableTitles, levelFromXp } from '../shared/progression.ts';
import type { MatchRecord, Profile } from '../room/core.ts';
import type { UserRow } from './auth.ts';
import { HttpError, type Env } from './http.ts';

export function parseAvatar(s: string): Avatar {
  try {
    return { ...DEFAULT_AVATAR, ...JSON.parse(s) };
  } catch {
    return DEFAULT_AVATAR;
  }
}

export async function achievementsOf(env: Env, uid: string): Promise<string[]> {
  const r = await env.DB.prepare('SELECT id FROM achievements WHERE user_id = ?').bind(uid).all<{ id: string }>();
  return r.results.map((x) => x.id);
}

/** What the room needs to know about a member (validated against unlocks). */
export async function roomProfile(env: Env, u: UserRow): Promise<Profile> {
  const ach = await achievementsOf(env, u.id);
  const { level } = levelFromXp(u.xp);
  const titles = availableTitles(level, ach);
  return { id: u.id, name: u.name, avatar: sanitizeAvatar(parseAvatar(u.avatar), level, ach), level, title: u.title && titles.includes(u.title) ? u.title : null, guest: !!u.guest, achievements: ach };
}

export async function meView(env: Env, u: UserRow) {
  const [ach, stats] = await Promise.all([
    env.DB.prepare('SELECT id, at FROM achievements WHERE user_id = ?').bind(u.id).all<{ id: string; at: number }>(),
    env.DB.prepare('SELECT key, value FROM stats WHERE user_id = ?').bind(u.id).all<{ key: string; value: number }>(),
  ]);
  const lv = levelFromXp(u.xp);
  const achIds = ach.results.map((a) => a.id);
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    guest: !!u.guest,
    avatar: sanitizeAvatar(parseAvatar(u.avatar), lv.level, achIds),
    title: u.title,
    titles: availableTitles(lv.level, achIds),
    xp: u.xp,
    level: lv.level,
    levelInto: lv.into,
    levelNeed: lv.need,
    friendCode: u.friend_code,
    achievements: ach.results,
    stats: Object.fromEntries(stats.results.map((s) => [s.key, s.value])),
  };
}

/**
 * Records a finished match exactly once (match id is the idempotency key): XP, stats, mates, achievements.
 */
export async function recordMatch(env: Env, rec: MatchRecord): Promise<void> {
  const db = env.DB;
  // already recorded? (the match row is written in the same transaction as everything else)
  if (await db.prepare('SELECT 1 FROM matches WHERE id = ?').bind(rec.matchId).first()) return;
  const ids = rec.players.map((p) => p.id);
  const existing = await db.prepare(`SELECT id FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: string }>();
  const known = new Set(existing.results.map((r) => r.id));
  const stmts: D1PreparedStatement[] = [db.prepare('INSERT OR IGNORE INTO matches (id, game, room, started_at, ended_at, players) VALUES (?, ?, ?, ?, ?, ?)').bind(rec.matchId, rec.gameId, rec.code, rec.startedAt, rec.endedAt, rec.players.length)];
  const now = rec.endedAt;
  for (const p of rec.players) {
    if (!known.has(p.id)) continue;
    stmts.push(db.prepare('INSERT OR IGNORE INTO match_players (match_id, user_id, place, score, xp, won) VALUES (?, ?, ?, ?, ?, ?)').bind(rec.matchId, p.id, p.place, p.score, p.xp, p.won ? 1 : 0));
    stmts.push(db.prepare('UPDATE users SET xp = xp + ?, last_seen = ? WHERE id = ?').bind(p.xp, now, p.id));
    const st: Record<string, number> = { ...p.stats, matches: 1, wins: p.won ? 1 : 0, [`g:${rec.gameId}`]: 1 };
    if (rec.party?.finished && rec.party.winners.includes(p.id)) st.partyWins = 1;
    for (const [k, v] of Object.entries(st)) {
      if (!v || !/^[a-zA-Z:-]{1,40}$/.test(k)) continue;
      if (MAX_STATS.has(k)) stmts.push(db.prepare('INSERT INTO stats (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = max(value, excluded.value)').bind(p.id, k, Math.round(v)));
      else stmts.push(db.prepare('INSERT INTO stats (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = value + excluded.value').bind(p.id, k, Math.round(v)));
    }
    for (const q of rec.players) {
      if (q.id === p.id || !known.has(q.id)) continue;
      stmts.push(db.prepare('INSERT INTO mates (user_id, mate_id, games, last_at) VALUES (?, ?, 1, ?) ON CONFLICT (user_id, mate_id) DO UPDATE SET games = games + 1, last_at = excluded.last_at').bind(p.id, q.id, now));
    }
  }
  // one batch = one transaction: either the whole match is recorded or nothing (a retry can then redo it)
  await db.batch(stmts);
  // derived stats + achievements
  for (const p of rec.players) {
    if (!known.has(p.id)) continue;
    await syncAchievements(env, p.id, now);
  }
}

export async function syncAchievements(env: Env, uid: string, now = Date.now()) {
  const db = env.DB;
  const [stats, have, mates] = await Promise.all([
    db.prepare('SELECT key, value FROM stats WHERE user_id = ?').bind(uid).all<{ key: string; value: number }>(),
    db.prepare('SELECT id FROM achievements WHERE user_id = ?').bind(uid).all<{ id: string }>(),
    db.prepare('SELECT count(*) AS n FROM mates WHERE user_id = ?').bind(uid).first<{ n: number }>(),
  ]);
  const s: Record<string, number> = Object.fromEntries(stats.results.map((r) => [r.key, r.value]));
  s.distinctGames = stats.results.filter((r) => r.key.startsWith('g:')).length;
  s.distinctMates = mates?.n ?? 0;
  const owned = new Set(have.results.map((r) => r.id));
  const fresh = ACHIEVEMENTS.filter((a) => !owned.has(a.id) && (s[a.stat] ?? 0) >= a.goal);
  if (!fresh.length) return [];
  await db.batch([
    ...fresh.map((a) => db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, at) VALUES (?, ?, ?)').bind(uid, a.id, now)),
    db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').bind(fresh.reduce((t, a) => t + a.xp, 0), uid),
  ]);
  return fresh.map((a) => a.id);
}

export async function history(env: Env, uid: string) {
  const r = await env.DB.prepare(
    `SELECT m.id, m.game, m.ended_at AS at, m.players, mp.place, mp.score, mp.xp, mp.won
       FROM match_players mp JOIN matches m ON m.id = mp.match_id
      WHERE mp.user_id = ? ORDER BY m.ended_at DESC LIMIT 30`,
  ).bind(uid).all();
  return r.results;
}

// ------------------------------------------------------------------ friends

const pair = (x: string, y: string) => (x < y ? [x, y] : [y, x]);

export async function friends(env: Env, uid: string) {
  const r = await env.DB.prepare(
    `SELECT f.status, f.requester, u.id, u.name, u.avatar, u.xp, u.room, u.last_seen, u.friend_code
       FROM friends f JOIN users u ON u.id = CASE WHEN f.a = ?1 THEN f.b ELSE f.a END
      WHERE f.a = ?1 OR f.b = ?1 ORDER BY u.last_seen DESC LIMIT 200`,
  ).bind(uid).all<{ status: string; requester: string; id: string; name: string; avatar: string; xp: number; room: string | null; last_seen: number; friend_code: string }>();
  const now = Date.now();
  const recent = await env.DB.prepare(
    `SELECT u.id, u.name, u.avatar, u.xp, m.games, m.last_at FROM mates m JOIN users u ON u.id = m.mate_id
      WHERE m.user_id = ? ORDER BY m.last_at DESC LIMIT 12`,
  ).bind(uid).all<{ id: string; name: string; avatar: string; xp: number; games: number; last_at: number }>();
  return {
    friends: r.results.map((f) => ({
      id: f.id,
      name: f.name,
      avatar: parseAvatar(f.avatar),
      level: levelFromXp(f.xp).level,
      status: f.status === 'accepted' ? 'friend' : f.requester === uid ? 'sent' : 'incoming',
      // only accepted friends see where you are
      room: f.status === 'accepted' && now - f.last_seen < 10 * 60_000 ? f.room : null,
      online: f.status === 'accepted' && now - f.last_seen < 3 * 60_000,
    })),
    recent: recent.results.map((m) => ({ id: m.id, name: m.name, avatar: parseAvatar(m.avatar), level: levelFromXp(m.xp).level, games: m.games })),
  };
}

export async function requestFriend(env: Env, uid: string, code: unknown) {
  if (typeof code !== 'string' || !/^K-[A-Z0-9]{7}$/.test(code.trim().toUpperCase())) throw new HttpError(400, 'CODE', 'كود الصاحب مش صحيح.');
  const other = await env.DB.prepare('SELECT id FROM users WHERE friend_code = ?').bind(code.trim().toUpperCase()).first<{ id: string }>();
  if (!other) throw new HttpError(404, 'NOT_FOUND', 'ما لقينا حدا بهالكود.');
  if (other.id === uid) throw new HttpError(400, 'SELF', 'هاد كودك إنت!');
  const [a, b] = pair(uid, other.id);
  const row = await env.DB.prepare('SELECT status, requester FROM friends WHERE a = ? AND b = ?').bind(a, b).first<{ status: string; requester: string }>();
  if (row?.status === 'accepted') return { status: 'friend' };
  if (row && row.requester !== uid) {
    await env.DB.prepare("UPDATE friends SET status = 'accepted' WHERE a = ? AND b = ?").bind(a, b).run();
    return { status: 'friend' };
  }
  const count = await env.DB.prepare('SELECT count(*) AS n FROM friends WHERE (a = ?1 OR b = ?1)').bind(uid).first<{ n: number }>();
  if ((count?.n ?? 0) >= 200) throw new HttpError(400, 'LIMIT', 'وصلت الحد الأقصى للأصحاب.');
  await env.DB.prepare("INSERT OR IGNORE INTO friends (a, b, status, requester, created_at) VALUES (?, ?, 'pending', ?, ?)").bind(a, b, uid, Date.now()).run();
  return { status: 'sent' };
}

export async function addRecentAsFriend(env: Env, uid: string, otherId: unknown) {
  if (typeof otherId !== 'string' || otherId === uid) throw new HttpError(400, 'BAD', 'طلب غير صالح.');
  const mate = await env.DB.prepare('SELECT 1 FROM mates WHERE user_id = ? AND mate_id = ?').bind(uid, otherId).first();
  if (!mate) throw new HttpError(403, 'FORBIDDEN', 'بتقدر تضيف بس اللي لعبت معهم.');
  const code = await env.DB.prepare('SELECT friend_code FROM users WHERE id = ?').bind(otherId).first<{ friend_code: string }>();
  return requestFriend(env, uid, code?.friend_code);
}

export async function respondFriend(env: Env, uid: string, otherId: unknown, accept: unknown) {
  if (typeof otherId !== 'string') throw new HttpError(400, 'BAD', 'طلب غير صالح.');
  const [a, b] = pair(uid, otherId);
  if (accept === true) await env.DB.prepare("UPDATE friends SET status = 'accepted' WHERE a = ? AND b = ? AND requester != ?").bind(a, b, uid).run();
  else await env.DB.prepare('DELETE FROM friends WHERE a = ? AND b = ?').bind(a, b).run();
  return { ok: true };
}

export async function leaderboard(env: Env, uid: string, scope: string) {
  if (scope === 'friends') {
    const r = await env.DB.prepare(
      `SELECT u.id, u.name, u.avatar, u.xp, u.title FROM users u
        WHERE u.id = ?1 OR u.id IN (SELECT CASE WHEN a = ?1 THEN b ELSE a END FROM friends WHERE (a = ?1 OR b = ?1) AND status = 'accepted')
        ORDER BY u.xp DESC LIMIT 50`,
    ).bind(uid).all<{ id: string; name: string; avatar: string; xp: number; title: string | null }>();
    return r.results.map((x) => ({ ...x, avatar: parseAvatar(x.avatar), level: levelFromXp(x.xp).level }));
  }
  const r = await env.DB.prepare('SELECT id, name, avatar, xp, title FROM users WHERE guest = 0 ORDER BY xp DESC LIMIT 50').all<{ id: string; name: string; avatar: string; xp: number; title: string | null }>();
  return r.results.map((x) => ({ ...x, avatar: parseAvatar(x.avatar), level: levelFromXp(x.xp).level }));
}
