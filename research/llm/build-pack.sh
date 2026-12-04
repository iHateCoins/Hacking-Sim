#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out="${1:-slm-dist}"
test ! -e "$out" || { echo "Output already exists"; exit 1; }
mkdir -p "$out/runtime/esm" "$out/models"
cp research/llm/standalone/* "$out/"
# The previous ONNX outer worker remains in history, not in this release.
rm -f "$out/inference.js"
cp assets/icon-192.png "$out/icon.png"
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
model="$out/models/qwen2.5-1.5b-instruct-q4_k_m.gguf"
revision=ec7a7a1a4d6ff0f562a01d41672912bacd9a56b3
curl --fail --location --retry 3 --max-time 900 "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/$revision/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf" -o "$model"
test "$(wc -c < "$model")" -eq 986048768
echo "1adf0b11065d8ad2e8123ea110d1ec956dab4ab038eab665614adba04b6c3370  $model" | sha256sum -c -
curl --fail --location --retry 3 https://www.apache.org/licenses/LICENSE-2.0.txt -o "$out/models/LICENSE.txt"
cat > "$out/NOTICE.txt" <<'EOF'
Greyline experimental SLM lab.
Qwen2.5-1.5B-Instruct: Qwen, Alibaba Cloud, Apache-2.0.
https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct
GGUF quantization: bartowski/Qwen2.5-1.5B-Instruct-GGUF, revision ec7a7a1a4d6ff0f562a01d41672912bacd9a56b3.
Wllama 2.3.7 (llama.cpp WASM): see runtime package license files.
https://github.com/ngxson/wllama
https://github.com/ggml-org/llama.cpp
Verify full embedded third-party notice inventory before production distribution.
EOF
python3 - "$out" <<'PY'
import pathlib,sys,hashlib,json
p=pathlib.Path(sys.argv[1])
# Verify the original GGUF above, then package ordered transport chunks.
model=p/'models/qwen2.5-1.5b-instruct-q4_k_m.gguf'
chunks=[]
with model.open('rb') as src:
 while data:=src.read(16*1024*1024):
  path=p/'models'/f'chunk-{len(chunks):03d}.bin'
  path.write_bytes(data)
  chunks.append(dict(path=path.relative_to(p).as_posix(),bytes=len(data)))
assert sum(x['bytes'] for x in chunks)==986048768
model.unlink()
(p/'models/chunks.json').write_text(json.dumps(dict(bytes=986048768,chunks=chunks)))
def entry(f):
 return dict(path=f.relative_to(p).as_posix(),bytes=f.stat().st_size,sha256=hashlib.file_digest(f.open('rb'),'sha256').hexdigest())
items=[entry(f) for f in sorted(p.rglob('*')) if f.is_file() and f.relative_to(p).as_posix() not in {'reset.html','reset.js'}]
release=hashlib.sha256(json.dumps(items,sort_keys=True).encode()).hexdigest()
meta=dict(release=release,model='Qwen2.5-1.5B-Instruct',revision='ec7a7a1a4d6ff0f562a01d41672912bacd9a56b3',runtime='Wllama 2.3.7',model_source='bartowski/Qwen2.5-1.5B-Instruct-GGUF',model_sha256='1adf0b11065d8ad2e8123ea110d1ec956dab4ab038eab665614adba04b6c3370',wasm_variant='single-and-multi-thread',context_tokens=512,context_options=[512,1024,2048,4096,8192,16384,32768],model_transport='16MiB chunks',dtype='Q4_K_M',bytes=sum(x['bytes'] for x in items))
(p/'metadata.json').write_text(json.dumps(meta,indent=2))
items.append(entry(p/'metadata.json'))
# pack.js itself is loaded as a service-worker import and managed by the browser.
(p/'pack.js').write_text('const PACK='+json.dumps(dict(release=release,files=items))+';\n')
(p/'.nojekyll').touch()
total=sum(f.stat().st_size for f in p.rglob('*') if f.is_file())
if total>1_000_000_000: raise SystemExit(f'Pack exceeds conservative 1 GB Pages limit: {total} bytes')
print(json.dumps(meta))
print(f'Full Pages site: {total} bytes; {len(chunks)} model chunks')
PY
