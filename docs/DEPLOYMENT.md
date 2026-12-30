# Deployment (Cloudflare) — not performed, needs your account

1. `npm install && npm run build`
2. `npx wrangler login`
3. `npx wrangler d1 create khabsa` → put the returned `database_id` in `wrangler.jsonc`.
4. `npx wrangler d1 migrations apply khabsa --remote`
5. Optional voice relay: `npx wrangler secret put TURN_KEY_ID` and `TURN_KEY_TOKEN`.
6. `npx wrangler deploy`

Free plan notes: Durable Objects with SQLite storage are available on the free plan; D1 free tier is ample for this
app. The Workers free plan has a 10 ms CPU limit per request — PBKDF2 at 100k iterations may exceed it on login /
register. If logins fail with CPU limit errors, set `PBKDF2_ITERATIONS` lower (security trade-off) or use the paid
plan. Game traffic itself is light (small JSON messages, no media through Cloudflare).
