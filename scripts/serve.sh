#!/bin/bash
# Starts the full local stack (wrangler dev) on :8787 in the background; prints its pid.
export XDG_CONFIG_HOME=/projects/sandbox/.cache/xdg WRANGLER_SEND_METRICS=false
cd "$(dirname "$0")/.."
npx wrangler dev --port 8787 --ip 127.0.0.1 > /projects/sandbox/wrangler.log 2>&1 &
echo $!
for i in $(seq 1 60); do curl -s localhost:8787/api/health >/dev/null && break; sleep 0.5; done
