# خبصة 2.0 | KHABSA 2.0

Arabic-first multiplayer party game in the browser: 20 games, original characters, voice chat, party playlists.
See `PROGRESS.md` and `docs/`.

```bash
npm install
npx wrangler d1 migrations apply khabsa --local
npm run build && npx wrangler dev        # http://localhost:8787
npm test                                 # unit + room tests
node scripts/sim.mjs http://127.0.0.1:8787 5   # bots play every mode over real sockets
```
