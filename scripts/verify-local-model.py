"""Revalidate cached production assets, including the full reconstructed GGUF."""
import hashlib,json,pathlib,sys
p=pathlib.Path(sys.argv[1]).resolve()
m=json.loads((p/'model-pack.json').read_text())
sha='bb741ebb106d543e9de114b843a3d3d73d51c74b5801e69da2abde821a0cb3e1'
assert m['id']=='lfm25-qad-q4_0-wllama-2.3.7-4.0.0'
assert m['modelSha256']==sha and m['modelBytes']==695755488
assert m['revision']=='430bea1a9fa4d973ce789c15f15e9ed214846f4f'
paths=set()
for f in m['files']:
 path=(p/f['path']).resolve()
 assert path.is_relative_to(p) and f['path'] not in paths
 paths.add(f['path'])
 assert path.stat().st_size==f['bytes'],f['path']
 with path.open('rb') as data: assert hashlib.file_digest(data,'sha256').hexdigest()==f['sha256'],f['path']
assert paths=={f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and f.name!='model-pack.json'}
assert sum(f['bytes'] for f in m['files'])==m['bytes']<=900_000_000
h=hashlib.sha256();total=0
for i in range(42):
 f=p/'models'/f'chunk-{i:03d}.bin'
 assert f.stat().st_size==min(16*1024*1024,695755488-i*16*1024*1024)
 with f.open('rb') as data:
  while chunk:=data.read(1024*1024):h.update(chunk);total+=len(chunk)
assert total==695755488 and h.hexdigest()==sha
assert 'LFM Open License v1.0' in (p/'models/LICENSE.txt').read_text()
assert (p/'NOTICE.txt').is_file()
print('Verified full pinned GGUF and all model/runtime files:',m['bytes'],'bytes')
