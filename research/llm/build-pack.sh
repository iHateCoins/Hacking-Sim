#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out="${1:-slm-dist}"
test ! -e "$out" || { echo "Output already exists"; exit 1; }
mkdir -p "$out/runtime" "$out/models/smollm2-135m/onnx"
cp research/llm/standalone/* "$out/"
cp assets/icon-192.png "$out/icon.png"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm pack @huggingface/transformers@3.8.1 --pack-destination "$tmp" >/dev/null
tar -xzf "$tmp"/huggingface-transformers-3.8.1.tgz -C "$tmp"
cp "$tmp/package/dist/transformers.web.min.js" "$tmp/package/dist/ort-wasm-simd-threaded.jsep.mjs" "$tmp/package/dist/ort-wasm-simd-threaded.jsep.wasm" "$out/runtime/"
cp "$tmp/package/LICENSE" "$out/runtime/LICENSE.txt"
model="$out/models/smollm2-135m"
revision=b8a5c0f183b78c55955a5364f610c36668b5e681
url="https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX/resolve/$revision"
for f in config.json generation_config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model_q4.onnx; do
 curl --fail --location --retry 3 --max-time 300 "$url/$f" -o "$model/$f"
done
echo "eb0d67c7e3b7d40f42d681b5f2eff4cef78968afe3f76c954f987dd870327a2a  $model/onnx/model_q4.onnx" | sha256sum -c -
curl --fail --location --retry 3 https://www.apache.org/licenses/LICENSE-2.0.txt -o "$model/LICENSE.txt"
cat > "$out/NOTICE.txt" <<'EOF'
Greyline experimental SLM lab.
SmolLM2-135M-Instruct: Hugging Face TB, Apache-2.0.
https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct
ONNX conversion: onnx-community/SmolLM2-135M-Instruct-ONNX, revision b8a5c0f183b78c55955a5364f610c36668b5e681.
Transformers.js 3.8.1 and included ONNX Runtime Web components: see runtime/LICENSE.txt and upstream distribution notices.
https://github.com/huggingface/transformers.js
https://github.com/microsoft/onnxruntime
Experimental redistribution; preserve upstream notices. Verify final release license inventory before public distribution.
EOF
python3 - "$out" <<'PY'
import pathlib,sys,hashlib,json
p=pathlib.Path(sys.argv[1])
def entry(f):
 return dict(path=f.relative_to(p).as_posix(),bytes=f.stat().st_size,sha256=hashlib.file_digest(f.open('rb'),'sha256').hexdigest())
items=[entry(f) for f in sorted(p.rglob('*')) if f.is_file()]
release=hashlib.sha256(json.dumps(items,sort_keys=True).encode()).hexdigest()
meta=dict(release=release,model='SmolLM2-135M-Instruct',revision='b8a5c0f183b78c55955a5364f610c36668b5e681',runtime='3.8.1',dtype='q4',bytes=sum(x['bytes'] for x in items))
(p/'metadata.json').write_text(json.dumps(meta,indent=2))
items.append(entry(p/'metadata.json'))
# pack.js itself is loaded as a service-worker import and managed by the browser.
(p/'pack.js').write_text('const PACK='+json.dumps(dict(release=release,files=items))+';\n')
(p/'.nojekyll').touch()
print(json.dumps(meta))
PY
