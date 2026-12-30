/**
 * Sessions and accounts. Opaque random session tokens in an HttpOnly, SameSite=Lax cookie; only their
 * SHA-256 is stored. Passwords: PBKDF2-SHA256 with a per-user salt, constant-time comparison.
 */
import { DEFAULT_AVATAR, randomAvatar } from '../shared/characters.ts';
import { validName } from '../shared/text.ts';
import { HttpError, b64url, randomId, sha256, type Env } from './http.ts';

export const COOKIE = 'khabsa_sid';
const SESSION_DAYS = 60;

export interface UserRow {
  id: string;
  username: string | null;
  pass: string | null;
  name: string;
  avatar: string;
  title: string | null;
  xp: number;
  guest: number;
  friend_code: string;
  room: string | null;
  created_at: number;
  last_seen: number;
}

export function readCookie(req: Request, name = COOKIE): string | null {
  const h = req.headers.get('Cookie');
  if (!h) return null;
  for (const part of h.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export function sessionCookie(env: Env, token: string, maxAgeDays = SESSION_DAYS): string {
  const secure = env.DEV === '1' ? '' : '; Secure';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeDays * 86400}${secure}`;
}

export async function currentUser(env: Env, req: Request): Promise<UserRow | null> {
  const token = readCookie(req);
  if (!token || token.length > 100) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(hash, Date.now()).first<UserRow>();
  return row ?? null;
}

export async function requireUser(env: Env, req: Request): Promise<UserRow> {
  const u = await currentUser(env, req);
  if (!u) throw new HttpError(401, 'AUTH', 'لازم تدخل الأول.');
  return u;
}

export async function newSession(env: Env, userId: string): Promise<string> {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), userId, now, now + SESSION_DAYS * 86400_000).run();
  return token;
}

export async function endSession(env: Env, req: Request) {
  const token = readCookie(req);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
}

const FRIEND_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function friendCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(7));
  return 'K-' + [...b].map((x) => FRIEND_ALPHABET[x % FRIEND_ALPHABET.length]).join('');
}

export async function createGuest(env: Env, rawName: unknown, avatar?: unknown): Promise<UserRow> {
  const name = validName(rawName);
  if (!name) throw new HttpError(400, 'NAME', 'الاسم لازم يكون من 2 لـ 16 حرف، بدون رموز أو كلام عيب.');
  const now = Date.now();
  const id = randomId(12);
  const av = avatar ? avatar : randomAvatar();
  await env.DB.prepare('INSERT INTO users (id, name, avatar, guest, friend_code, created_at, last_seen) VALUES (?, ?, ?, 1, ?, ?, ?)').bind(id, name, JSON.stringify(av ?? DEFAULT_AVATAR), friendCode(), now, now).run();
  return (await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>())!;
}

// ------------------------------------------------------------------ passwords

const enc = new TextEncoder();

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(env: Env, password: string): Promise<string> {
  const iterations = Number(env.PBKDF2_ITERATIONS ?? 100_000);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await pbkdf2(password, salt, iterations);
  return `pbkdf2$${iterations}$${b64url(salt)}$${b64url(h)}`;
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  if (!stored) return false;
  const [kind, it, salt, hash] = stored.split('$');
  if (kind !== 'pbkdf2') return false;
  const h = await pbkdf2(password, fromB64url(salt), Number(it));
  const want = fromB64url(hash);
  if (h.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h[i] ^ want[i];
  return diff === 0;
}

export function validUsername(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const u = v.trim().toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(u) ? u : null;
}

export function validPassword(v: unknown): string | null {
  return typeof v === 'string' && v.length >= 8 && v.length <= 128 ? v : null;
}
