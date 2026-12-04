#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out="${1:-slm-dist}"
test ! -e "$out" || { echo "Output already exists"; exit 1; }
mkdir -p "$out/runtime" "$out/models/smollm2-360m/onnx"
cp research/llm/standalone/* "$out/"
cp assets/icon-192.png "$out/icon.png"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm pack @huggingface/transformers@3.8.1 --pack-destination "$tmp" >/dev/null
tar -xzf "$tmp"/huggingface-transformers-3.8.1.tgz -C "$tmp"
cp "$tmp/package/dist/transformers.min.js" "$out/runtime/"
# Match the ONNX runtime dependency of the pinned Transformers.js bundle.
ort_version=$(node -p "require(process.argv[1]).dependencies['onnxruntime-web']" "$tmp/package/package.json")
test "$ort_version" = "1.22.0-dev.20250409-89f8206ba4"
mkdir "$tmp/ort"
npm pack "onnxruntime-web@$ort_version" --pack-destination "$tmp/ort" >/dev/null
tar -xzf "$tmp/ort"/onnxruntime-web-*.tgz -C "$tmp/ort"
cp "$tmp/ort/package/dist/ort-wasm-simd-threaded.mjs" "$tmp/ort/package/dist/ort-wasm-simd-threaded.wasm" "$out/runtime/"
# This dev npm tarball omits license documents. Prefer its exact source
# revision; the v1.22.0 release documents are a provisional fallback
# and require a redistribution audit before production.
ort_source=$(npm view "onnxruntime-web@$ort_version" gitHead 2>/dev/null || true)
if ! [[ "$ort_source" =~ ^[0-9a-f]{40}$ ]]; then ort_source=89f8206ba4; fi
for doc in LICENSE ThirdPartyNotices.txt; do
 target="$out/runtime/ONNX-$doc"
 if test -f "$tmp/ort/package/$doc"; then
  cp "$tmp/ort/package/$doc" "$target"
  printf '%s: npm tarball %s\n' "$doc" "$ort_version" >> "$out/runtime/ONNX-notice-sources.txt"
 elif curl --fail --location --retry 2 --max-time 30 "https://raw.githubusercontent.com/microsoft/onnxruntime/$ort_source/$doc" -o "$target"; then
  printf '%s: upstream %s\n' "$doc" "$ort_source" >> "$out/runtime/ONNX-notice-sources.txt"
 else
  curl --fail --location --retry 2 --max-time 30 "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/$doc" -o "$target"
  printf '%s: v1.22.0 release reference only; exact dev-build notices require audit\n' "$doc" >> "$out/runtime/ONNX-notice-sources.txt"
 fi
 test -s "$target"
done
cp "$tmp/package/LICENSE" "$out/runtime/LICENSE.txt"
model="$out/models/smollm2-360m"
revision=fe7c7db4c8921c9e3fa1c65cfd296fb3b1b1a8f9
url="https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX/resolve/$revision"
for f in config.json generation_config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model_q4.onnx; do
 curl --fail --location --retry 3 --max-time 300 "$url/$f" -o "$model/$f"
done
echo "77b81bc8d2cb60c23a3399acba67dfa241d073764a4d1bdcce479747fb794aa6  $model/onnx/model_q4.onnx" | sha256sum -c -
curl --fail --location --retry 3 https://www.apache.org/licenses/LICENSE-2.0.txt -o "$model/LICENSE.txt"
cat > "$out/NOTICE.txt" <<'EOF'
Greyline experimental SLM lab.
SmolLM2-360M-Instruct: Hugging Face TB, Apache-2.0.
https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct
ONNX conversion: onnx-community/SmolLM2-360M-Instruct-ONNX, revision fe7c7db4c8921c9e3fa1c65cfd296fb3b1b1a8f9.
Transformers.js 3.8.1 and included ONNX Runtime Web components: see runtime/LICENSE.txt, runtime/ONNX-LICENSE, runtime/ONNX-ThirdPartyNotices.txt and runtime/ONNX-notice-sources.txt. Exact development-build notice coverage requires review.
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
meta=dict(release=release,model='SmolLM2-360M-Instruct',revision='fe7c7db4c8921c9e3fa1c65cfd296fb3b1b1a8f9',runtime='3.8.1',wasm_variant='non-JSEP CPU',dtype='q4',bytes=sum(x['bytes'] for x in items))
(p/'metadata.json').write_text(json.dumps(meta,indent=2))
items.append(entry(p/'metadata.json'))
# pack.js itself is loaded as a service-worker import and managed by the browser.
(p/'pack.js').write_text('const PACK='+json.dumps(dict(release=release,files=items))+';\n')
(p/'.nojekyll').touch()
print(json.dumps(meta))
PY
