#!/usr/bin/env bash
# Greyline regression runner. Requires Node 18+. No browser or network needed.
set -e
cd "$(dirname "$0")/.."
node tests/regression.mjs
