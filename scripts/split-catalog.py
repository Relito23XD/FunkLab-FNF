"""Split the migrated game catalog into on-demand image scripts (file:// compatible)."""
from pathlib import Path
import json,gzip,base64,hashlib
root=Path(__file__).resolve().parent.parent
path=root/'src/editors/character-assets.js'
code=path.read_text();packed=json.loads(code[code.index('=')+1:].rstrip(';\n'))
data=json.loads(gzip.decompress(base64.b64decode(packed)))
resources=data['SLICE_RESOURCES']
if all(str(v).startswith('funklab:') for v in resources.values()):
 print('Catalog already split.');raise SystemExit
out=root/'src/editors/resources';out.mkdir(exist_ok=True)
for key,value in resources.items():
 ident=hashlib.sha256(key.encode()).hexdigest()[:16]
 # Store actual PNG base64, not an enormous eagerly parsed image dictionary.
 mime,encoded=value.split(',',1)
 (out/f'{ident}.js').write_text('window.FunkLabResourceChunks=window.FunkLabResourceChunks||{};window.FunkLabResourceChunks['+json.dumps(ident)+']='+json.dumps(encoded)+';\n')
 resources[key]='funklab:'+ident
payload=base64.b64encode(gzip.compress(json.dumps(data,separators=(',',':')).encode(),compresslevel=9)).decode()
path.write_text('window.FunkLabAssets='+json.dumps(payload)+';\n')
print('Split',len(resources),'resources; bootstrap bytes:',path.stat().st_size)
