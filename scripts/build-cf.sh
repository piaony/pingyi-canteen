#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
if [ -d app/api ]; then mv app/api .api-tmp; fi
trap '[ -d .api-tmp ] && mv .api-tmp app/api' EXIT
node scripts/snapshot.mjs || true
rm -rf out .next
NEXT_OUTPUT=export pnpm next build
cp cf/worker.js out/_worker.js
echo "CF build done: out/"
