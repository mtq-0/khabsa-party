# Voice chat

## Design
- WebRTC **mesh**: every voice participant connects to every other one. Signalling (offer/answer/ICE) is relayed by
  the room Durable Object over the existing WebSocket, only between members of the same room.
- Audio only, Opus, `echoCancellation`, `noiseSuppression`, `autoGainControl` on.
- Listen-only works (no mic permission needed to hear others). Mute = disabling the track (no renegotiation).
- Mic device switching via `replaceTrack`. Per-player volume. Speaking indicators are computed locally from audio
  levels (no extra network traffic). Failed connections retry with ICE restart (3×).
- Voice is independent from music/effects (separate path and volume).

## Why mesh, and its limits
A party room rarely has more than 6–8 people talking. Mesh needs no media server and is free. Each participant
uploads one Opus stream per other participant (~30–40 kbps each): fine up to ~8, heavy beyond. For bigger rooms an
SFU (Cloudflare Realtime SFU, LiveKit) is the right next step; the signalling layer is isolated in `voice/voice.ts`.

## STUN / TURN — honest status
- STUN (Cloudflare + Google public servers) is configured by default. It works when at least one side has a
  NAT that allows direct connections — typical home Wi‑Fi.
- **Symmetric NAT / some mobile carriers / strict corporate networks need a TURN relay.** Without it, some pairs will
  not connect. The UI shows "ما زبط الاتصال" for that peer and the game keeps working.
- To enable TURN: create a Cloudflare Realtime TURN key and set the secrets `TURN_KEY_ID` and `TURN_KEY_TOKEN`
  (`wrangler secret put …`). The Worker then mints short-lived (2 h) credentials at `/api/voice/ice`.
- Tested: see PROGRESS.md (two Chromium instances with fake media, same machine). Not tested across real
  networks or on physical iOS/Android devices.

## Mobile notes
- iOS Safari ignores per-element volume; the per-player slider has no effect there (system volume only).
- Browsers require a tap before playing audio; the panel shows a hint and resumes playback on the next tap.
