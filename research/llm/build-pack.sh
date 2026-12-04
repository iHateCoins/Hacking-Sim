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
# The dev npm tarball lacks license documents and its source URLs returned 404.
# Use an immutable, checksum-verified official release wheel for reference
# notices only. Never install, import or execute its native binaries.
wheel="$tmp/ort-reference.whl"
curl --fail --location --retry 3 --max-time 120 "https://files.pythonhosted.org/packages/8c/60/16d219b8868cc8e8e51a68519873bdb9f5f24af080b62e917a13fff9989b/onnxruntime-1.22.0-cp312-cp312-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl" -o "$wheel"
echo "6964a975731afc19dc3418fad8d4e08c48920144ff590149429a5ebe0d15fb3c  $wheel" | sha256sum -c -
python3 - "$wheel" "$out/runtime" <<'PYNOTICE'
import pathlib,sys,zipfile
out=pathlib.Path(sys.argv[2])
with zipfile.ZipFile(sys.argv[1]) as z:
 for doc in ('LICENSE','ThirdPartyNotices.txt'):
  matches=[n for n in z.namelist() if pathlib.PurePosixPath(n).name.lower() in {doc.lower(),doc.lower()+'.txt'}]
  if not matches:
   raise SystemExit('Reference release missing '+doc+'; available notices: '+str([n for n in z.namelist() if 'license' in n.lower() or 'notice' in n.lower()]))
  chosen=sorted(matches,key=lambda n:(n.count('/'),n))[0]
  data=z.read(chosen)
  if not data: raise SystemExit('Empty document: '+chosen)
  (out/('ONNX-'+doc)).write_bytes(data)
  print('Reference notice:',chosen)
(out/'ONNX-notice-sources.txt').write_text('Reference only: official onnxruntime 1.22.0 Linux wheel, verified SHA-256 6964a975731afc19dc3418fad8d4e08c48920144ff590149429a5ebe0d15fb3c. Not the exact development WASM build; third-party notice inventory requires audit before production.\\n')
PYNOTICE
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
items=[entry(f) for f in sorted(p.rglob('*')) if f.is_file() and f.relative_to(p).as_posix() not in {'reset.html','reset.js'}]
release=hashlib.sha256(json.dumps(items,sort_keys=True).encode()).hexdigest()
meta=dict(release=release,model='SmolLM2-360M-Instruct',revision='fe7c7db4c8921c9e3fa1c65cfd296fb3b1b1a8f9',runtime='3.8.1',wasm_variant='non-JSEP CPU',dtype='q4',bytes=sum(x['bytes'] for x in items))
(p/'metadata.json').write_text(json.dumps(meta,indent=2))
items.append(entry(p/'metadata.json'))
# pack.js itself is loaded as a service-worker import and managed by the browser.
(p/'pack.js').write_text('const PACK='+json.dumps(dict(release=release,files=items))+';\n')
(p/'.nojekyll').touch()
print(json.dumps(meta))
PY
