#!/bin/bash
# Browser test in Docker (nothing installed on the host). Needs internet the first time.
set -e
app="$(cd "$(dirname "$0")/../.." && pwd)"; mkdir -p /tmp/pw
[ -d /tmp/pw/node_modules/playwright ] || docker run --rm -v /tmp/pw:/w -w /w node:22-slim npm i --silent playwright@1.56.0
cp "$app"/tests/browser/*.mjs /tmp/pw/
for t in fresh bugs e2e monkey photos; do timeout 170 docker run --rm --init --ipc=host -e SEEDS -e SEED -v /tmp/pw:/w -v "$app":/app:ro -w /w mcr.microsoft.com/playwright:v1.56.0-noble node $t.mjs 2>&1 | cut -c1-400 | head -40; done
