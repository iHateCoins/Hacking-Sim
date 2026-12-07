#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="$1"
assets="$2"
edition="$3"
case "$edition" in production|preview) ;; *) echo 'Expected production or preview'; exit 1;; esac
test ! -e "$out" || { echo "Output already exists"; exit 1; }
python3 scripts/verify-local-model.py "$assets"
mkdir -p "$out"
cp -r index.html sw.js pwa.js model-cache.js manifest.webmanifest js css assets local-writing "$out/"
cp -r "$assets"/. "$out/local-writing/"
commit=$(git rev-parse HEAD)
printf '{"commit":"%s","edition":"%s"}\n' "$commit" "$edition" > "$out/build-info.json"
# Only deployment metadata is stamped; all game modules and HTML remain native.
python3 - "$out" "$commit" "$edition" <<'PY'
import pathlib,sys
p=pathlib.Path(sys.argv[1]);commit=sys.argv[2];edition=sys.argv[3]
sw=p/'sw.js'
s=sw.read_text()
import re
s,n=re.subn(r"const RELEASE='[^']+';",f"const RELEASE='v15-{commit}-{edition}';",s)
assert n==1
sw.write_text(s)
if edition=='preview':
 deployment=p/'js/deployment.js'
 source=deployment.read_text()
 assert source.count('export const developerBuild = false;')==1
 deployment.write_text(source.replace('export const developerBuild = false;', 'export const developerBuild = true;'))
assert sum(f.stat().st_size for f in p.rglob('*') if f.is_file())<=1_000_000_000
PY
touch "$out/.nojekyll"
