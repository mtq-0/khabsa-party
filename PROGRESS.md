# KHABSA 2.0 — Progress

Living log. Newest status first. See docs/ for architecture, rules and deployment.

## Status
- Stage: feature-complete build, tested locally; ready for your review and a Cloudflare deployment.

## Live
- https://khabsa.mtq974410.workers.dev (Cloudflare Workers, deployed 2026-12-30). Verified live: home, room links, photos, security headers, guest + account registration, and `scripts/sim.mjs` (4 bots: outsider, most-likely, speed-quiz, a 3-game party) passed against it.

## Review pass (2026-12-30)
Two independent code reviews (server + client) found 45 issues; all confirmed ones are fixed, each with a regression
test in `tests/regressions.test.ts` (96 tests total pass). Highlights:
- Rooms: 50 ms alarm loop when an empty room's host was offline (would burn free-plan quotas); members left "online"
  forever after a server restart; hint letters not broadcast; games starting with too few players after someone left
  in the countdown (also inside parties); host skip double-taps skipping two phases (host actions now carry the phase key).
- Progression: no XP for solo or skipped-through games (< 1 min); match recording is one transaction.
- Engines: make-laugh bonus rule, who's-with-me ending early, draw & guess double turns, jury-less court, five-seconds
  stall, same-brain chained merges, cursed-word chat masking and void reports, taboo spectators, believe-lie house lies.
- Client: crash after a player left (plus an error boundary around every game screen), blank draw & guess canvas after a
  refresh, chat history on reconnect, voice silently dropping after a reconnect, double voice join, double-sent
  answers, spectators getting buttons that always fail, names of players who left, RTL hint letters, drawing limits,
  dead-socket detection on phones, stale versions after a server restart.

## Done
- Reference analysis of the original KHABSA (read-only clone, never modified): 8 modes, ~6,600 content items, 225 licensed photo pairs extracted to `content/` + `public/photos/`.
- Architecture: Cloudflare Worker + one Durable Object per room (hibernating WebSockets, alarms = authoritative timers) + D1 + static assets. React 19 + Vite client, no state library.
- Engine kit + 20 server-authoritative modes (8 classic, 10 expansion, 2 originals) in `src/engine/modes`.
- RoomCore (pure, testable): rooms, host controls, ready, kick+ban, lock, host migration, refresh recovery, offline drop, expiry, dedupe, stale-phase rejection, chat with secret masking, reactions, drawing relay, WebRTC signalling relay, party playlist mode.
- Auth (guest → registered upgrade, PBKDF2, HttpOnly cookie, CSRF header + origin checks), progression (XP, levels, 20 achievements, titles, stats, history), friends, leaderboards, reports.
- TMDB: posters for 338 movie/TV/cartoon words + 65 still-image pairs for the picture game (see docs/GAME_RULES.md).
- Art: logo (HarfBuzz-shaped Marhey outlines restyled), brand mark, 12 characters × 10 expressions, 20 accessories, 20 game covers, Amman rooftop skyline, procedural scenes.
- Audio: synthesised SFX + 5 maqam-flavoured music loops, separate volumes.
- Voice: WebRTC mesh over room signalling, mute, per-player volume, device switch, speaking indicators, optional TURN.
- Client screens: intro, onboarding, home, games gallery, studio, profile/account, friends, leaderboard, settings, room (lobby, countdown, game intro, 20 game screens, results, party standings).

## Test results (2026-12-30, this sandbox: Linux, Node 24, Chromium headless 161, wrangler 4.177 local workerd + D1)
| Suite | Result |
|---|---|
| `npm run typecheck` | PASSED |
| `npm test` (vitest, 80 tests: all 20 modes finish on timers + survive JSON persistence, room lifecycle, scoring rules, view privacy per mode, Arabic matching, profanity, avatars, XP) | PASSED 80/80 |
| `node scripts/sim.mjs` (5 independent WebSocket players, all 20 modes to results, refresh mid-game, anonymous socket → 401, foreign Origin → 403, non-host start rejected, wire-level secret checks, D1 history/XP/achievements) | PASSED |
| `node scripts/sim.mjs … party` (3-game playlist in one room, auto scoring, funny stats) | PASSED |
| `node scripts/voice-test.mjs` (two Chromium players, fake mics, same machine: peers `connected`, remote speech detected, mute shown) | PASSED |
| `node scripts/tour.mjs` (host in a real browser at 390×844 and 1280×800 + socket bots; ~190 screenshots of every menu and every game phase; zero page errors) | PASSED, screenshots reviewed, issues fixed (minus/skip icons, onboarding sheet, podium names, suspect screen, draw-guess wait state, eyewitness scale, desktop canvas size) |

## Performance (measured with scripts/perf.mjs, headless Chromium, so GPU numbers are indicative only)
- Initial transfer: JS 117 KB, CSS 11 KB, fonts 121 KB (Arabic + Latin subsets, woff2). Game screens are lazy chunks of 1–6 KB.
- Home interactive: 205 ms unthrottled; 1.39 s with CPU ×4 slowdown + 1.6 Mbps / 150 ms RTT.
- JS heap on home: 9.5 MB. Idle animated home: 60 fps (also under CPU ×4).
- Not measured: real devices, Lighthouse scores, long-session memory.

## Not done / known gaps
- UI strings are inline Arabic in components (game texts in `shared/games.ts`); no extracted i18n catalogue yet — needed before adding another language.
- Not tested: Firefox, WebKit/Safari, physical iOS/Android phones, voice across different networks / TURN, production Cloudflare, load testing.
- No admin/moderation dashboard: reports are stored in D1 `reports` and must be read with `wrangler d1 execute`.
- No email verification / password reset (no mail provider).

## Blockers / needs owner
- TURN relay for voice on restrictive networks needs a Cloudflare Realtime TURN key (optional).
