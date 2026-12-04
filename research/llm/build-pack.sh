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
# Preserve the ESM layout, including local imports. Omit the unused multi-thread WASM.
cp -R "$tmp/package/esm/." "$out/runtime/esm/"
rm -rf "$out/runtime/esm/multi-thread"
find "$out/runtime/esm" -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.ts.map' \) -delete
# Preserve the actual package's license(s) rather than substitute another version.
python3 - "$tmp/package" "$out/runtime" <<'PYLICENSE'
import pathlib,sys,shutil
p=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2])
docs=[f for f in p.iterdir() if f.is_file() and f.name.lower().startswith(('license','licence','notice','copying'))]
if not docs: raise SystemExit('Wllama package lacks top-level license; inspect upstream before publishing')
for f in docs: shutil.copyfile(f,out/f.name)
PYLICENSE
model="$out/models/smollm2-360m-q4_k_m.gguf"
revision=ab928a97ee49f3a015f35194879f68211291d6ca
curl --fail --location --retry 3 --max-time 300 "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/$revision/SmolLM2-360M-Instruct-Q4_K_M.gguf" -o "$model"
echo "2fa3f013dcdd7b99f9b237717fa0b12d75bbb89984cc1274be1471a465bac9c2  $model" | sha256sum -c -
curl --fail --location --retry 3 https://www.apache.org/licenses/LICENSE-2.0.txt -o "$out/models/LICENSE.txt"
cat > "$out/NOTICE.txt" <<'EOF'
Greyline experimental SLM lab.
SmolLM2-360M-Instruct: Hugging Face TB, Apache-2.0.
https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct
GGUF quantization: bartowski/SmolLM2-360M-Instruct-GGUF, revision ab928a97ee49f3a015f35194879f68211291d6ca.
Wllama 2.3.7 (llama.cpp WASM): see runtime package license files.
https://github.com/ngxson/wllama
https://github.com/ggml-org/llama.cpp
Verify full embedded third-party notice inventory before production distribution.
EOF
python3 - "$out" <<'PY'
import pathlib,sys,hashlib,json
p=pathlib.Path(sys.argv[1])
def entry(f):
 return dict(path=f.relative_to(p).as_posix(),bytes=f.stat().st_size,sha256=hashlib.file_digest(f.open('rb'),'sha256').hexdigest())
items=[entry(f) for f in sorted(p.rglob('*')) if f.is_file() and f.relative_to(p).as_posix() not in {'reset.html','reset.js'}]
release=hashlib.sha256(json.dumps(items,sort_keys=True).encode()).hexdigest()
meta=dict(release=release,model='SmolLM2-360M-Instruct',revision='ab928a97ee49f3a015f35194879f68211291d6ca',runtime='Wllama 2.3.7',wasm_variant='single-thread',context_tokens=512,dtype='Q4_K_M',bytes=sum(x['bytes'] for x in items))
(p/'metadata.json').write_text(json.dumps(meta,indent=2))
items.append(entry(p/'metadata.json'))
# pack.js itself is loaded as a service-worker import and managed by the browser.
(p/'pack.js').write_text('const PACK='+json.dumps(dict(release=release,files=items))+';\n')
(p/'.nojekyll').touch()
print(json.dumps(meta))
PY
