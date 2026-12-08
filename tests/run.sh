#!/usr/bin/env bash
# Bad Connection regression runner. Requires Node 18+. No browser or network needed.
set -e
cd "$(dirname "$0")/.."
node tests/m24.5-a.mjs
node tests/m24.5-b.mjs
node tests/m24.5-c.mjs
node tests/m24.5-d.mjs
node tests/profile-backup.mjs
node tests/m24.5-f.mjs
node tests/m24.6.mjs
node tests/m25-a.mjs
node tests/m25-b.mjs
node tests/m24.mjs
node tests/m17.mjs
node tests/balance.mjs
node tests/wifi.mjs
node tests/m18.mjs
node tests/m18-focused.mjs
node tests/m18-performance.mjs
node tests/m18-system.mjs
node tests/m19.mjs
node tests/m20.mjs
node tests/m20.5.mjs
node tests/m21.7.mjs
node tests/m21.mjs
node tests/m22.mjs
node tests/regression.mjs
