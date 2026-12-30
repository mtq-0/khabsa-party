/** JSON API client. Cookies carry the session; the custom header is our CSRF guard. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', 'X-Khabsa': '1' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'في مشكلة بالنت. تأكد من الاتصال وجرّب كمان مرة.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'ERROR', data.message ?? 'صار خطأ.');
  return data as T;
}
