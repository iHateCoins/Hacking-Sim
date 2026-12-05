#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
out="${1:-slm-dist}"
test ! -e "$out" || { echo "Output already exists"; exit 1; }
mkdir -p "$out/runtime/esm" "$out/models"
cp research/llm/standalone/* "$out/"
# V12 uses the production modules, copied unchanged into the isolated offline lab.
mkdir -p "$out/sim-game"
cp js/*.js "$out/sim-game/"

# V14 playable edition shares the verified model pack but has an isolated save database.
# Do not register a second, overlapping service worker. The lab controls the entire pack.
mkdir -p "$out/game"
cp -r index.html js css assets "$out/game/"
python3 - "$out/game" "$(git rev-parse HEAD)" <<'PYGAME'
import pathlib,sys,json
p=pathlib.Path(sys.argv[1])
def replace(path, pairs):
 f=p/path
 s=f.read_text()
 for old,new in pairs:
  if s.count(old)!=1: raise SystemExit(f'Unexpected V14 integration anchor: {path} {old[:80]}')
  s=s.replace(old,new)
 f.write_text(s)
replace('js/storage.js',[("const DB='greyline.profiles'","const DB='greyline.research.v14.profiles'")])
replace('js/main.js',[
 ("const game = Game.newGame(h);","const game = Game.newGame(h);\n    seedDigitalHistory(game, v14fs);") ])
main=p/'js/main.js'
with main.open('a') as f:
 f.write("""
import * as v14fs from './fs.js';
import {NPC_PACKAGES as v14packages} from './software.js';
import {PARTS as v14parts} from './rig.js';
import {hostingStatus as v14hosting} from './hosting-status.js';
import {publishResidentWriting as v14social} from './social.js';
import {seedDigitalHistory} from '../../v14-content.js';
import {installLiveWriting} from '../../v14-live.js';
installLiveWriting({getGame:()=>mode==='play'?g:null,fs:v14fs,sources:{packages:v14packages,parts:v14parts,hostingStatus:v14hosting,publishResidentWriting:v14social},save:()=>saveCurrent()});
// The HTML may be parsed well before its module graph has executed.
document.getElementById('new-profile').dataset.ready='true';
document.getElementById('new-profile').querySelector('button[type=submit]').disabled=false;
""")
replace('index.html',[
 ('<title>Greyline</title>','<title>Greyline — V14.3.1 research</title>'),
 ('<link rel="manifest" href="manifest.webmanifest">','<link rel="manifest" href="../manifest.webmanifest">'),
 ('<h1 id="login-title">Welcome to GreyOS</h1>','<h1 id="login-title">GreyOS — V14.3.1 research</h1>'),
 ('<button type="submit" class="login-primary">Create profile</button>','<button type="submit" class="login-primary" disabled>Create profile</button>'),
 ('<p class="login-sub">Select a local profile to sign in.</p>','<p class="login-sub">Separate research saves. Start a new city or import a backup. Local model installation is optional.</p><p><a href="../index.html">Research lab / install local model</a></p>'),
 ('Checking offline installation…','Use the research lab to install or update the shared offline pack.'),
 ('<button class="login-primary" type="button" id="offline-check">Check offline files</button>',''),
 ('<button class="login-primary" type="button" id="offline-protect">Protect local storage</button>',''),
 ('<p id="start-error" role="status"></p>','<label class="touch-setting"><input type="checkbox" id="v14-enable" disabled> Enhanced NPC writing</label><label class="touch-setting" for="v14-threads">Local model threads<select id="v14-threads"><option>1</option><option selected>2</option><option>3</option><option>4</option><option>6</option></select></label><label class="touch-setting">Inference backend<select id="v14-backend"><option value="auto" selected>Auto (GPU then CPU)</option><option value="wasm">CPU (proven)</option><option value="wasm4">CPU V4 (experimental)</option><option value="webgpu">WebGPU V4</option></select></label><label class="touch-setting">Active inference budget<select id="v14-budget"><option value="0" selected>Adaptive (recommended)</option><option value="25">25%</option><option value="50">50%</option><option value="75">75%</option><option value="100">100%</option></select></label><p id="v14-status" role="status">Local writing off.</p><button id="v14-export">Export coverage diagnostics</button><p id="start-error" role="status"></p>'),
 ('<script type="module" src="pwa.js"></script>','')
 ])
(p/'build-info.json').write_text(json.dumps({'commit':sys.argv[2]}))
PYGAME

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
Greyline experimental SLM lab.
LFM2.5-1.2B-Instruct: Liquid AI, Inc., LFM Open License v1.0 (models/LICENSE.txt).
https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct
Official quantization-aware distilled GGUF: LiquidAI/LFM2.5-1.2B-Instruct-GGUF, revision 430bea1a9fa4d973ce789c15f15e9ed214846f4f.
Weights unchanged; transport split into chunks, reconstructed byte-for-byte.
Commercial use subject to LFM Open License v1.0 revenue limitation.
Wllama 2.3.7 and experimental Wllama 4.0.0 (llama.cpp WASM): see runtime package license files.
https://github.com/ngxson/wllama
https://github.com/ggml-org/llama.cpp
Verify full embedded third-party notice inventory before production distribution.
EOF
python3 - "$out" <<'PY'
import pathlib,sys,hashlib,json
p=pathlib.Path(sys.argv[1])
# Verify the original GGUF above, then package ordered transport chunks.
model=p/'models/lfm2.5-1.2b-instruct-qad-q4_0.gguf'
chunks=[]
with model.open('rb') as src:
 while data:=src.read(16*1024*1024):
  path=p/'models'/f'chunk-{len(chunks):03d}.bin'
  path.write_bytes(data)
  chunks.append(dict(path=path.relative_to(p).as_posix(),bytes=len(data)))
assert sum(x['bytes'] for x in chunks)==695755488
model.unlink()
(p/'models/chunks.json').write_text(json.dumps(dict(bytes=695755488,chunks=chunks)))
def entry(f):
 return dict(path=f.relative_to(p).as_posix(),bytes=f.stat().st_size,sha256=hashlib.file_digest(f.open('rb'),'sha256').hexdigest())
items=[entry(f) for f in sorted(p.rglob('*')) if f.is_file() and f.relative_to(p).as_posix() not in {'reset.html','reset.js'}]
release=hashlib.sha256(json.dumps(items,sort_keys=True).encode()).hexdigest()
meta=dict(release=release,model='LFM2.5-1.2B-Instruct',revision='430bea1a9fa4d973ce789c15f15e9ed214846f4f',runtime='Wllama 2.3.7',experimental_runtime='Wllama 4.0.0',model_source='LiquidAI/LFM2.5-1.2B-Instruct-GGUF',model_sha256='bb741ebb106d543e9de114b843a3d3d73d51c74b5801e69da2abde821a0cb3e1',wasm_variant='single-and-multi-thread',context_tokens=512,context_options=[512,1024,2048,4096,8192,16384,32768],model_transport='16MiB chunks',dtype='QAD-Q4_0',bytes=sum(x['bytes'] for x in items))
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
