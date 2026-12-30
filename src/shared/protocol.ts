/** Wire protocol between the browser and a room (Durable Object). JSON over one WebSocket. */
import type { Avatar } from './characters.ts';
import type { GameId, GameSettings } from './games.ts';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const isRoomCode = (v: unknown): v is string => typeof v === 'string' && new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`).test(v);
export const MAX_ROOM_PLAYERS = 12;

/** Quantised drawing stroke: coordinates 0..1000, colour/size are palette indexes. */
export interface Stroke {
  /** colour index (DRAW_COLORS), -1 = eraser */
  c: number;
  /** size index (BRUSH_SIZES) */
  w: number;
  /** flat [x0,y0,x1,y1,...] */
  p: number[];
  /** stroke group (one pen-down → pen-up); live chunks of one line share it, undo removes a group */
  g?: number;
}
export const DRAW_COLORS = ['#1A1423', '#FFFFFF', '#FF5A36', '#FFB627', '#FFD23F', '#3DDC97', '#2EC4B6', '#49C6E5', '#5B8CFF', '#A47DFF', '#FF7AA2', '#8B5A2B'] as const;
export const BRUSH_SIZES = [4, 9, 16, 28, 44] as const;

export type ClientMsg =
  | { t: 'act'; id: string; a: string; p?: unknown; k?: string }
  | { t: 'chat'; text: string }
  | { t: 'react'; r: string }
  | { t: 'draw'; k: string; s?: Stroke; op?: 'undo' | 'clear'; live?: boolean }
  | { t: 'rtc'; to: string; d: unknown }
  | { t: 'voice'; on: boolean; muted: boolean }
  | { t: 'blob'; id: string }
  | { t: 'ping' };

export type ServerMsg =
  | { t: 'state'; v: number; room: RoomView }
  | { t: 'ack'; id: string; ok: true }
  | { t: 'ack'; id: string; ok: false; code: string; msg: string }
  | { t: 'chat'; m: ChatLine }
  | { t: 'react'; from: string; r: string }
  | { t: 'draw'; from: string; k: string; s?: Stroke; op?: 'undo' | 'clear'; live?: boolean }
  | { t: 'sync'; k: string; strokes: Stroke[] }
  | { t: 'rtc'; from: string; d: unknown }
  | { t: 'speaking'; from: string; on: boolean }
  | { t: 'bye'; reason: 'kicked' | 'closed' | 'replaced' }
  | { t: 'pong'; now: number }
  | { t: 'blob'; id: string; data: unknown }
  | { t: 'history'; lines: ChatLine[] };

export interface ChatLine {
  id: number;
  from: string;
  text: string;
  at: number;
  /** system line (joined, left, game events) */
  sys?: boolean;
}

export interface MemberView {
  id: string;
  name: string;
  avatar: Avatar;
  level: number;
  title: string | null;
  guest: boolean;
  connected: boolean;
  ready: boolean;
  host: boolean;
  voice: { on: boolean; muted: boolean };
  joinedAt: number;
}

export interface PartyConfig {
  /** explicit playlist; empty = random */
  playlist: GameId[];
  length: 'short' | 'long';
}

export interface PartyView {
  config: PartyConfig;
  /** index into `games` of the game currently being played */
  index: number;
  games: GameId[];
  scores: Record<string, number>;
  /** per finished game: placements → party points */
  history: { game: GameId; points: Record<string, number>; winners: string[] }[];
  finale: boolean;
  finished: boolean;
  stats: { title: string; playerId: string; detail: string }[] | null;
}

export interface FinalResults {
  ranking: { playerId: string; score: number; place: number }[];
  winners: string[];
  /** fun titles shown on the podium */
  awards?: { playerId: string; title: string }[];
  /** team games */
  teams?: { team: number; score: number; members: string[] }[];
  /** per-player counters for progression (not shown) */
  stats?: Record<string, Record<string, number>>;
}

export interface RoomView {
  code: string;
  me: string;
  hostId: string;
  members: MemberView[];
  /** lobby | countdown | playing | results */
  stage: 'lobby' | 'countdown' | 'playing' | 'results';
  countdownEnd: number | null;
  gameId: GameId | 'party';
  settings: GameSettings;
  party: PartyView | null;
  /** personalised projection of the running game (engine view) */
  game: Record<string, unknown> | null;
  results: (FinalResults & { gameId: GameId; xp?: Record<string, number>; names?: Record<string, string> }) | null;
  categories: Record<string, { slug: string; name: string }[]>;
  serverNow: number;
  chatOn: boolean;
  locked: boolean;
  /** increments with every game started in this room */
  match: number;
}

export const REACTIONS = ['laugh', 'suspicious', 'surprised', 'think', 'win', 'confused'] as const;
export type Reaction = (typeof REACTIONS)[number];
