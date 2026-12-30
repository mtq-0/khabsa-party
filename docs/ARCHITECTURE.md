# Architecture

```
Browser (React 19, Vite, plain CSS, SVG/Canvas art, Web Audio)      Cloudflare
 ┌─────────────────────────────┐   HTTPS JSON  ┌──────────────────────────────┐
 │ screens / games (lazy)      │──────────────▶│ Worker (src/worker/index.ts) │── D1 (users, sessions,
 │ net/room.ts  (1 WebSocket)  │               │  auth, profile, friends,     │   stats, matches, friends,
 │ voice/voice.ts (WebRTC mesh)│◀════ WSS ════▶│  rooms, ICE, reports         │   achievements, reports)
 │ audio/audio.ts (synth)      │               └──────────┬───────────────────┘
 └──────────────┬──────────────┘                          │ verified profile
                │ WebRTC audio (P2P, STUN/TURN)           ▼
                ▼                               RoomDO (1 Durable Object per room)
         other players                           └ RoomCore (pure TS) ─ engine modes (pure)
```

## Why this stack
- **One Durable Object per room** is the natural shape for a party game: single-threaded (no locks), lives next
  to its sockets, alarms give exact server-side timers, hibernating WebSockets make idle rooms cost nothing.
- **Pure core**: `src/room/core.ts` (rooms) and `src/engine/*` (games) have no Cloudflare APIs. They are unit tested
  in Node, and the DO (`src/worker/roomDO.ts`) only adapts sockets, storage and alarms.
- **D1** for durable player data; room state lives in the DO's storage (chunked snapshot, large drawings stored
  once as separate immutable entries).
- **No state library / CSS framework**: a 20-line store + `useSyncExternalStore`, hand-written CSS with tokens.
  Initial JS ≈ 100 KB gzip (React is 68 KB of it); every game screen is its own lazy chunk (1–6 KB).

## Source layout
```
src/shared/     protocol types, game catalogue + settings schema, characters/accessories, progression, Arabic text utils
src/engine/     kit.ts (Mode contract, helpers), content.ts (pickers, no-repeat), modes/*.ts (20 games), registry.ts
src/room/       core.ts — authoritative room state machine (+ party mode)
src/worker/     index.ts (HTTP + WS routing), roomDO.ts, auth.ts, users.ts (progression, friends), limiter.ts
src/client/     App, screens/, room/, games/, art/ (characters, logo, covers, skyline, scenes), audio/, voice/, net/, lib/, ui/
content/        JSON content banks (from KHABSA 1 + new original content)
tests/          vitest: engines + room lifecycle;   scripts/sim.mjs: bots over real sockets;   scripts/tour.mjs: screenshots
```

## Realtime protocol (`src/shared/protocol.ts`)
- Client → room: `act {id, a, p, k}` (every state change), `chat`, `react`, `draw` (live strokes), `rtc` (voice signalling relay), `voice` (mic status), `blob` (fetch a drawing), `ping`.
- Room → client: `state {v, room}` (personalised view), `ack {id, ok|code,msg}`, `chat`, `react`, `draw`, `sync`, `rtc`, `blob`, `bye`.
- **Authoritative**: clients send intents. Engines validate everything (phase, role, payload shape, ranges).
- **Privacy**: `Mode.view(state, viewer)` is the only path from state to a socket. Secrets are omitted, not hidden.
- **Idempotent**: action ids are remembered (300 per room); a retried action is acknowledged without re-applying.
- **Stale actions**: game actions carry the phase key the player saw; a late vote can't land in the next phase.
- **Clone → mutate → commit**: engines work on a `structuredClone`; a thrown error leaves state untouched.
- **Versioned state**: clients drop older versions.

## Rooms
Codes: 5 chars from an unambiguous alphabet. One live socket per member (a new tab replaces the old one).
Host migration after 20 s offline. Offline members: dropped from a running game after 2 min, from the lobby after
3 min, from the room after 10 min. Empty rooms close after 15 min (storage deleted). Kick = ban for that room.
Locking stops new joiners. Game switching, rematch and party playlists happen inside the same room.

## Game engine contract (`src/engine/kit.ts`)
`init`, `act`, `tick` (deadline reached), `view`, `leave`, optional `canvas` (who may stream strokes), `wake`
(extra broadcast times, e.g. hint letters), `blob` (on-demand drawings), `secrets` (masked in chat).
Adding a game: add the id + metadata in `shared/games.ts`, an engine in `engine/modes`, register it, add a screen
in `client/games` and a cover in `art/Covers.tsx`. The timer-only test automatically covers it.

## Party mode
`RoomCore` builds a playlist (host's or random, mixing game families), runs each game with shortened settings,
converts placements to party points (10/7/5/3/2/1, finale ×2), aggregates per-player stats for the funny awards,
and moves to the next game automatically after 20 s (or when the host presses next).

## Progression
XP per match (`shared/progression.ts → matchXp`) is bounded (time, room size, placement) so it can't be farmed by
spamming short games. Engines emit per-player stats (e.g. `fooled`, `caughtOutsider`); the DO records each match
exactly once in D1 (match id = idempotency key) and unlocks achievements → titles/accessories.
