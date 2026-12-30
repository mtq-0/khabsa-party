# KHABSA 2.0 — Progress

Living log. Newest status first. See docs/ for architecture, rules and deployment.

## Status
- Stage: core build done; visual QA + polish in progress.

## Done
- Reference analysis of the original KHABSA (read-only clone, never modified): 8 modes, ~6,600 content items, 225 licensed photo pairs extracted to `content/` + `public/photos/`.
- Architecture: Cloudflare Worker + one Durable Object per room (hibernating WebSockets, alarms = authoritative timers) + D1 + static assets. React 19 + Vite client, no state library.
- Engine kit + 20 server-authoritative modes (8 classic, 10 expansion, 2 originals) in `src/engine/modes`.
- RoomCore (pure, testable): rooms, host controls, ready, kick+ban, lock, host migration, refresh recovery, offline drop, expiry, dedupe, stale-phase rejection, chat with secret masking, reactions, drawing relay, WebRTC signalling relay, party playlist mode.
- Auth (guest → registered upgrade, PBKDF2, HttpOnly cookie, CSRF header + origin checks), progression (XP, levels, 20 achievements, titles, stats, history), friends, leaderboards, reports.
- Art: logo (HarfBuzz-shaped Marhey outlines restyled), brand mark, 12 characters × 10 expressions, 20 accessories, 20 game covers, Amman rooftop skyline, procedural scenes.
- Audio: synthesised SFX + 5 maqam-flavoured music loops, separate volumes.
- Voice: WebRTC mesh over room signalling, mute, per-player volume, device switch, speaking indicators, optional TURN.
- Client screens: intro, onboarding, home, games gallery, studio, profile/account, friends, leaderboard, settings, room (lobby, countdown, game intro, 20 game screens, results, party standings).

## Test results (latest)
- `npm test` (vitest): 55/55 — engines (all 20 modes finish on timers, JSON persistence) + room lifecycle.
- `node scripts/sim.mjs` against `wrangler dev`: 5 independent WebSocket players played all 20 modes to results; refresh mid-game; anonymous + cross-origin sockets rejected; non-host start rejected; matches recorded in D1.

## Remaining
- Browser e2e (Playwright, multiple contexts) + screenshots of all screens, visual review and fixes.
- Party-mode browser run; voice test with fake media between two browsers.
- Performance measurement (bundle, Lighthouse-style metrics, FPS on draw screen).
- Docs: ARCHITECTURE, GAME_RULES (differences from original), VOICE, DEPLOYMENT, SECURITY.

## Blockers / needs owner
- Deployment needs your Cloudflare account (not done, by request).
- TURN relay for voice on restrictive networks needs a Cloudflare Realtime TURN key (optional).
