# Security

| Threat | Mitigation |
|---|---|
| Session theft via XSS | Session token in `HttpOnly; Secure; SameSite=Lax` cookie; React escaping; strict CSP (`script-src 'self'`). Only SHA-256 of tokens stored. |
| CSRF | State-changing API calls require `X-Khabsa: 1` (forces CORS preflight; no CORS allowed) and same Origin. |
| Cross-site WebSocket hijacking | `/ws/:code` rejects foreign `Origin`; requires a valid session. |
| Password attacks | PBKDF2-SHA256 (100k iterations default, per-user salt), constant-time compare, dummy hash for unknown users, per-IP rate limit on auth (10/min). |
| Cheating / unauthorised actions | Server-authoritative engines: every action validated (phase, role, membership, payload shape and ranges). Host-only actions checked in the room. Scores, timers and roles are server-side only. |
| Secret leaks | Personalised views; secrets never serialised for players who may not see them (tested on the wire by `scripts/sim.mjs`). Chat masks secret words. Drawings fetched by id are permission-checked. |
| Replay / double submit | Action ids de-duplicated; stale phase keys rejected; taboo card indices. |
| Flooding | Per-socket token buckets (actions, chat, drawing, signalling), message size cap (100 KB), canvas ink cap, abuse strikes close the socket. Per-IP HTTP limits via a limiter Durable Object. |
| Injection | All D1 queries are parameterised. Stat keys are whitelisted by regex. |
| Abuse in UGC | Length limits, control/bidi stripping, profanity mask, reports, kick + room ban, chat toggle, room lock. |
| Spoofed identity in rooms | Durable Objects are not reachable from the internet; the Worker forwards the profile it verified from D1. Avatars are re-validated against unlocks. |
| Secrets in code | None. TURN credentials are Worker secrets; D1 id is a binding. |

Known gaps: no email verification or password reset (no mail provider); the profanity list is short and
Arabic-dialect abuse is broad — reports are the backstop; rate limiter state is per-IP in memory (fails open).
