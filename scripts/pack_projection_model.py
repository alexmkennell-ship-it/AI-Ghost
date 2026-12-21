"""Losslessly compress the browser GLB into small same-origin static files."""
import gzip, hashlib, json, sys
from pathlib import Path
repo=Path(__file__).resolve().parents[1]
raw=Path(sys.argv[1]) if len(sys.argv)>1 else repo/'models/bob-projection.glb'
data=raw.read_bytes()
assert data[:4]==b'glTF'
compressed=gzip.compress(data,compresslevel=6,mtime=0)
# Balance parts and limit each to <9 MiB for repository transfers.
n=(len(compressed)+9*1024*1024-1)//(9*1024*1024)
step=(len(compressed)+n-1)//n
parts=[]
for old in (repo/'models').glob('bob-projection.glb.gz.part*'):old.unlink()
for i,off in enumerate(range(0,len(compressed),step)):
    part=compressed[off:off+step];name=f'bob-projection.glb.gz.part{i+1:02d}'
    (repo/'models'/name).write_bytes(part);parts.append({'name':name,'bytes':len(part)})
manifest={'parts':parts,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'compressedBytes':len(compressed)}
(repo/'src'/'rig-package.js').write_text('export default '+json.dumps(manifest,indent=2)+';\n')
assert gzip.decompress(b''.join((repo/'models'/p['name']).read_bytes() for p in parts))==data
print('Verified lossless package:',len(data),'->',len(compressed),'bytes in',len(parts),'parts')
