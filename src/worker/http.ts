/** HTTP helpers: JSON responses, errors, security headers, body parsing. */

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  LIMITER: DurableObjectNamespace;
  DB: D1Database;
  /** optional: Cloudflare Realtime TURN key id/token for voice relay credentials */
  TURN_KEY_ID?: string;
  TURN_KEY_TOKEN?: string;
  /** PBKDF2 iterations (default 100000) */
  PBKDF2_ITERATIONS?: string;
  /** "1" in local development (cookies without Secure) */
  DEV?: string;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
};

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers } });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
  console.error(e);
  return json({ error: 'INTERNAL', message: 'صار خطأ عندنا. جرّب كمان شوي.' }, 500);
}

/** JSON body, max 16 KB, must be an object. */
export async function body(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get('Content-Length') ?? '0');
  if (len > 16_384) throw new HttpError(413, 'TOO_LARGE', 'الطلب كبير.');
  const text = await req.text();
  if (text.length > 16_384) throw new HttpError(413, 'TOO_LARGE', 'الطلب كبير.');
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'BAD_JSON', 'طلب غير مفهوم.');
  }
}

/**
 * CSRF: state-changing requests must come from our own origin and carry the custom header
 * (a cross-site form cannot set it, and we never allow CORS).
 */
export function checkMutation(req: Request) {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  if (req.headers.get('X-Khabsa') !== '1') throw new HttpError(403, 'CSRF', 'طلب مرفوض.');
  const origin = req.headers.get('Origin');
  if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, 'CSRF', 'طلب مرفوض.');
}

export function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') ?? req.headers.get('X-Forwarded-For')?.split(',')[0].trim() ?? 'local';
}

export function randomId(bytes = 16): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function b64url(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(s: string): Promise<string> {
  return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}
