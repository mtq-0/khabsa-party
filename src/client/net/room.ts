/**
 * Room connection: one WebSocket per room, automatic reconnection with backoff, versioned state,
 * acknowledged actions (idempotent ids, one retry), server clock offset, typed event fan-out.
 */
import type { ChatLine, ClientMsg, RoomView, ServerMsg, Stroke } from '../../shared/protocol.ts';
import { api } from '../lib/api.ts';
import { Store } from '../lib/store.ts';

export type NetStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'missing' | 'kicked' | 'replaced' | 'left' | 'denied';

export const roomState = new Store<RoomView | null>(null);
export const netStatus = new Store<NetStatus>('idle');
export const chatLines = new Store<ChatLine[]>([]);

type Listener<T> = (m: T) => void;
type Events = {
  draw: Extract<ServerMsg, { t: 'draw' }>;
  sync: Extract<ServerMsg, { t: 'sync' }>;
  rtc: Extract<ServerMsg, { t: 'rtc' }>;
  react: Extract<ServerMsg, { t: 'react' }>;
  blob: Extract<ServerMsg, { t: 'blob' }>;
  chat: ChatLine;
};
const listeners: { [K in keyof Events]: Set<Listener<Events[K]>> } = { draw: new Set(), sync: new Set(), rtc: new Set(), react: new Set(), blob: new Set(), chat: new Set() };
export function on<K extends keyof Events>(k: K, fn: Listener<Events[K]>): () => void {
  listeners[k].add(fn as never);
  return () => listeners[k].delete(fn as never);
}
const emit = <K extends keyof Events>(k: K, m: Events[K]) => listeners[k].forEach((f) => (f as Listener<Events[K]>)(m));

let ws: WebSocket | null = null;
let code: string | null = null;
let version = -1;
let attempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let offset = 0;
const pending = new Map<string, { resolve: (v: void) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout>; msg: ClientMsg; retried: boolean }>();
const blobCache = new Map<string, unknown>();
/** the last shared-canvas snapshot per key (it can arrive before the game screen has mounted) */
export const lastSync = new Map<string, Stroke[]>();
let lastMsg = 0;
let watchdog: ReturnType<typeof setInterval> | null = null;

/** milliseconds to add to Date.now() to get server time */
export const serverNow = () => Date.now() + offset;

export function currentCode() {
  return code;
}

export class ActionError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export async function joinRoom(c: string) {
  if (code === c && ws && ws.readyState <= 1) return;
  leaveSocket();
  code = c;
  version = -1;
  attempt = 0;
  roomState.set(null);
  chatLines.set([]);
  blobCache.clear();
  lastSync.clear();
  localStorage.setItem('khabsa:room', c);
  open();
}

function open() {
  if (!code) return;
  netStatus.set(attempt === 0 ? 'connecting' : 'reconnecting');
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const sock = new WebSocket(`${proto}://${location.host}/ws/${code}`);
  ws = sock;
  let opened = false;
  sock.onopen = () => {
    opened = true;
    attempt = 0;
    // a restarted server may have an older version number: take whatever it sends first
    version = -1;
    lastMsg = Date.now();
    netStatus.set('open');
    // a socket that silently died (phone asleep, network switch) is closed so we reconnect
    watchdog && clearInterval(watchdog);
    watchdog = setInterval(() => {
      if (sock.readyState === 1 && Date.now() - lastMsg > 40_000) sock.close(4001, 'stale');
    }, 5000);
    pingTimer && clearInterval(pingTimer);
    pingTimer = setInterval(() => sock.readyState === 1 && sock.send('{"t":"ping"}'), 25_000);
    // actions sent while offline are retried with the same id (the server dedupes)
    for (const p of pending.values()) sock.send(JSON.stringify(p.msg));
  };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    let m: ServerMsg;
    try {
      m = JSON.parse(e.data);
    } catch {
      return;
    }
    handle(m);
  };
  sock.onclose = async (e) => {
    if (ws !== sock) return;
    pingTimer && clearInterval(pingTimer);
    watchdog && clearInterval(watchdog);
    ws = null;
    if (e.code === 4003) return end('kicked');
    if (e.code === 4000) return end('replaced');
    if (e.code === 1000 && e.reason === 'left') return end('left');
    if (e.code === 1000 && e.reason === 'room closed') return end('missing');
    if (!opened) {
      // the upgrade failed: does the room still exist (or are we banned / is it full)?
      try {
        const info = await api<{ exists: boolean; locked?: boolean; players?: number }>(`/rooms/${code}`);
        if (!info.exists) return end('missing');
      } catch {
        /* offline: keep retrying */
      }
      if (attempt >= 3) {
        const info = await api<{ exists: boolean; locked?: boolean; players?: number }>(`/rooms/${code}`).catch(() => null);
        if (info?.exists && (info.locked || (info.players ?? 0) >= 12)) return end('denied');
      }
    }
    attempt += 1;
    netStatus.set('reconnecting');
    const delay = Math.min(8000, 400 * 2 ** Math.min(attempt, 5)) * (0.75 + Math.random() * 0.5);
    retryTimer = setTimeout(open, document.hidden ? Math.max(delay, 3000) : delay);
  };
}

function end(s: NetStatus) {
  netStatus.set(s);
  if (s !== 'replaced') localStorage.removeItem('khabsa:room');
  for (const p of pending.values()) {
    clearTimeout(p.timer);
    p.reject(new ActionError('CLOSED', 'انقطع الاتصال بالغرفة.'));
  }
  pending.clear();
}

function handle(m: ServerMsg) {
  switch (m.t) {
    case 'state':
      if (m.v <= version && roomState.get()) return;
      version = m.v;
      offset = m.room.serverNow - Date.now();
      roomState.set(m.room);
      return;
    case 'ack': {
      const p = pending.get(m.id);
      if (!p) return;
      clearTimeout(p.timer);
      pending.delete(m.id);
      if (m.ok) p.resolve();
      else p.reject(new ActionError(m.code, m.msg));
      return;
    }
    case 'chat':
      chatLines.set((l) => [...l.slice(-59), m.m]);
      emit('chat', m.m);
      return;
    case 'draw':
      return emit('draw', m);
    case 'sync':
      lastSync.set(m.k, m.strokes);
      return emit('sync', m);
    case 'history':
      chatLines.set(m.lines);
      return;
    case 'rtc':
      return emit('rtc', m);
    case 'react':
      return emit('react', m);
    case 'blob':
      if (m.data != null) blobCache.set(m.id, m.data);
      return emit('blob', m);
    case 'bye':
      if (m.reason === 'kicked') end('kicked');
      else if (m.reason === 'replaced') end('replaced');
      return;
    case 'pong':
      return;
  }
}

function send(m: ClientMsg): boolean {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(m));
    return true;
  }
  return false;
}

/** Sends an action; resolves on server ack, rejects with ActionError. */
export function act(a: string, p?: unknown, k?: string): Promise<void> {
  const id = crypto.randomUUID();
  const msg: ClientMsg = { t: 'act', id, a, p, k };
  return new Promise((resolve, reject) => {
    const arm = (retried: boolean) =>
      setTimeout(() => {
        const e = pending.get(id);
        if (!e) return;
        if (!e.retried) {
          e.retried = true;
          send(msg);
          e.timer = arm(true);
        } else {
          pending.delete(id);
          reject(new ActionError('TIMEOUT', 'السيرفر ما رد. جرّب كمان مرة.'));
        }
      }, retried ? 8000 : 5000);
    pending.set(id, { resolve, reject, timer: arm(false), msg, retried: false });
    send(msg);
  });
}

export const sendChat = (text: string) => send({ t: 'chat', text });
export const sendReact = (r: string) => send({ t: 'react', r });
export const sendDraw = (k: string, s?: Stroke, op?: 'undo' | 'clear') => send({ t: 'draw', k, s, op });
export const sendRtc = (to: string, d: unknown) => send({ t: 'rtc', to, d });
export const sendVoice = (on: boolean, muted: boolean) => send({ t: 'voice', on, muted });

/** Fetches a drawing by id; retries while offline; resolves null if not allowed / gone. */
export function getBlob<T>(id: string): Promise<T | null> {
  if (blobCache.has(id)) return Promise.resolve(blobCache.get(id) as T);
  return new Promise((resolve) => {
    let tries = 0;
    const off = on('blob', (m) => {
      if (m.id !== id) return;
      off();
      clearInterval(t);
      resolve((m.data as T) ?? null);
    });
    const ask = () => {
      if (++tries > 15) {
        off();
        clearInterval(t);
        resolve(null);
      } else send({ t: 'blob', id });
    };
    const t = setInterval(ask, 2000);
    ask();
  });
}

function leaveSocket() {
  retryTimer && clearTimeout(retryTimer);
  pingTimer && clearInterval(pingTimer);
  if (ws) {
    const w = ws;
    ws = null;
    w.close(1000, 'bye');
  }
}

/** Leave for good (removes membership on the server). */
export async function leaveRoom() {
  try {
    await act('leave');
  } catch {
    /* closing anyway */
  }
  leaveSocket();
  code = null;
  roomState.set(null);
  netStatus.set('idle');
  localStorage.removeItem('khabsa:room');
}

/** Disconnect without leaving (navigating away inside the app keeps the seat). */
export function detach() {
  leaveSocket();
  code = null;
  roomState.set(null);
  netStatus.set('idle');
}

// reconnect immediately when the tab comes back or the network returns
window.addEventListener('online', () => code && !ws && (attempt = 0, retryTimer && clearTimeout(retryTimer), open()));
document.addEventListener('visibilitychange', () => {
  // back from the background: make sure the socket is really alive
  if (!document.hidden && ws && ws.readyState === 1) {
    const before = lastMsg;
    ws.send('{"t":"ping"}');
    setTimeout(() => ws && lastMsg === before && ws.close(4001, 'stale'), 5000);
  }
  if (!document.hidden && code && !ws && ['reconnecting'].includes(netStatus.get())) {
    retryTimer && clearTimeout(retryTimer);
    open();
  }
});
