#!/bin/bash
# usage: scripts/lab-shots.sh "query|name|w|h" ...
export PLAYWRIGHT_BROWSERS_PATH=/projects/sandbox/.cache/ms-playwright
npx vite --port 5174 --strictPort > /projects/sandbox/vite.log 2>&1 &
VP=$!
for i in $(seq 1 30); do curl -s localhost:5174 >/dev/null && break; sleep 0.3; done
for spec in "$@"; do
  IFS='|' read -r q name w h <<< "$spec"
  node scripts/shot.mjs "http://localhost:5174/$q" "/projects/sandbox/shots/$name.png" "${w:-1000}" "${h:-800}" 1 || echo "fail $name"
done
kill $VP
