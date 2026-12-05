#!/usr/bin/env bash
set -euo pipefail
# Extract the exact pinned V14.3.2 model/runtime assets. No game source injection.
out="$1"
test -n "$out"
test ! -e "$out" || { echo "Output already exists"; exit 1; }
mkdir -p "$out/runtime/esm" "$out/models"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm pack @wllama/wllama@2.3.7 --pack-destination "$tmp" >/dev/null
tar -xzf "$tmp"/wllama-wllama-2.3.7.tgz -C "$tmp"
test -s "$tmp/package/esm/index.js"
test -s "$tmp/package/esm/single-thread/wllama.wasm"
# Preserve both WASM builds and the ESM layout.
cp -R "$tmp/package/esm/." "$out/runtime/esm/"
test -s "$out/runtime/esm/multi-thread/wllama.wasm"
find "$out/runtime/esm" -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.ts.map' \) -delete
# Preserve the actual package's license(s) rather than substitute another version.
python3 - "$tmp/package" "$out/runtime" <<'PYLICENSE'
import pathlib,sys,shutil
p=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2])
docs=[f for f in p.iterdir() if f.is_file() and f.name.lower().startswith(('license','licence','notice','copying'))]
if not docs: raise SystemExit('Wllama package lacks top-level license; inspect upstream before publishing')
for f in docs: shutil.copyfile(f,out/f.name)
PYLICENSE
# V14.1: ship the new runtime alongside the known CPU engine, not a second model.
mkdir -p "$tmp/v4" "$tmp/compat" "$out/runtime-v4/esm/wasm" "$out/runtime-v4/compat"
npm pack @wllama/wllama@4.0.0 --pack-destination "$tmp/v4" >/dev/null
npm pack @wllama/wllama-compat@4.0.0 --pack-destination "$tmp/compat" >/dev/null
tar -xzf "$tmp/v4/wllama-wllama-4.0.0.tgz" -C "$tmp/v4"
tar -xzf "$tmp/compat/wllama-wllama-compat-4.0.0.tgz" -C "$tmp/compat"
cp "$tmp/v4/package/esm/index.js" "$out/runtime-v4/esm/"
cp "$tmp/v4/package/esm/wasm/wllama.wasm" "$out/runtime-v4/esm/wasm/"
cp "$tmp/compat/package/wasm/wllama.wasm" "$out/runtime-v4/compat/"
python3 - "$tmp/v4/package" "$tmp/compat/package" "$out/runtime-v4" <<'PYV4LICENSE'
import pathlib,sys,shutil
out=pathlib.Path(sys.argv[3])
for label,root in zip(('main','compat'),sys.argv[1:3]):
 p=pathlib.Path(root)
 docs=[f for f in p.iterdir() if f.is_file() and f.name.lower().startswith(('license','licence','notice','copying'))]
 if not docs and label=='main': raise SystemExit('V4 license missing')
 for f in docs: shutil.copyfile(f,out/(label+'-'+f.name))
PYV4LICENSE

model="$out/models/lfm2.5-1.2b-instruct-qad-q4_0.gguf"
revision=430bea1a9fa4d973ce789c15f15e9ed214846f4f
curl --fail --location --retry 3 --max-time 900 "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/$revision/LFM2.5-1.2B-Instruct-QAD-Q4_0.gguf" -o "$model"
test "$(wc -c < "$model")" -eq 695755488
echo "bb741ebb106d543e9de114b843a3d3d73d51c74b5801e69da2abde821a0cb3e1  $model" | sha256sum -c -
curl --fail --location --retry 3 "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/$revision/LICENSE" -o "$out/models/LICENSE.txt"
grep -F 'LFM Open License v1.0' "$out/models/LICENSE.txt"
cat > "$out/NOTICE.txt" <<'EOF'
Greyline local NPC writing component.
LFM2.5-1.2B-Instruct: Liquid AI, Inc., LFM Open License v1.0 (models/LICENSE.txt).
https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct
Official quantization-aware distilled GGUF: LiquidAI/LFM2.5-1.2B-Instruct-GGUF, revision 430bea1a9fa4d973ce789c15f15e9ed214846f4f.
Weights unchanged; transport split into chunks, reconstructed byte-for-byte.
Commercial use subject to LFM Open License v1.0 revenue limitation.
Wllama 2.3.7 and experimental Wllama 4.0.0 (llama.cpp WASM): see runtime package license files.
https://github.com/ngxson/wllama
https://github.com/ggml-org/llama.cpp
Runtime notices and licenses are included as distributed in the pinned npm packages; model license is the original pinned license.
EOF
python3 - "$out" <<'PY'
import pathlib,sys,hashlib,json
p=pathlib.Path(sys.argv[1])
model=p/'models/lfm2.5-1.2b-instruct-qad-q4_0.gguf'
chunks=[]
with model.open('rb') as src:
 while data:=src.read(16*1024*1024):
  path=p/'models'/f'chunk-{len(chunks):03d}.bin'
  path.write_bytes(data)
  chunks.append(dict(path=path.relative_to(p).as_posix(),bytes=len(data)))
assert len(chunks)==42 and sum(x['bytes'] for x in chunks)==695755488
model.unlink()
(p/'models/chunks.json').write_text(json.dumps(dict(bytes=695755488,chunks=chunks)))
def entry(f):
 return dict(path=f.relative_to(p).as_posix(),bytes=f.stat().st_size,sha256=hashlib.file_digest(f.open('rb'),'sha256').hexdigest())
files=[entry(f) for f in sorted(p.rglob('*')) if f.is_file()]
m=dict(id='lfm25-qad-q4_0-wllama-2.3.7-4.0.0',modelSha256='bb741ebb106d543e9de114b843a3d3d73d51c74b5801e69da2abde821a0cb3e1',modelBytes=695755488,revision='430bea1a9fa4d973ce789c15f15e9ed214846f4f',bytes=sum(x['bytes'] for x in files),files=files)
assert m['bytes']<=900_000_000
(p/'model-pack.json').write_text(json.dumps(m,separators=(',',':')))
print(f"Verified local model assets: {m['bytes']} bytes, {len(files)} files")
PY
