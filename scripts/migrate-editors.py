"""Extract existing editing engines into native FunkLab components (run once)."""
from pathlib import Path
import re,json,gzip,base64,io,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parent.parent
out=root/'src/editors'
for key,name in [('character','Character Editor.html'),('notes','NoteSkin Editor.html'),('sprites','Spritesheet-XML-Atlas.html')]:
 text=(root/'Editores Web FNF'/name).read_text()
 scripts=[code for code in re.findall(r'<script[^>]*>(.*?)</script>',text,re.S) if 'challenge-platform' not in code]
 styles='\n'.join(re.findall(r'<style[^>]*>(.*?)</style>',text,re.S))
 body=re.search(r'<body[^>]*>(.*?)</body>',text,re.S).group(1)
 body=re.sub(r'<script[^>]*>.*?</script>','',body,flags=re.S)
 data={}
 if key=='character':
  code=scripts[-1]
  for field in ['SLICE_CATALOG','SLICE_ASSETS','SLICE_RESOURCES']:
   m=re.search(r'window\.'+field+'=',code); start=m.end();value,end=json.JSONDecoder().raw_decode(code[start:]);data[field]=value;code=code[start+end:].lstrip(';')
  engines=('\n'.join(scripts[:-1])+ '\n'+code).replace('new JSZip()', 'new window.JSZip()')
  # Real in-game sprites, cropped from the bundled Sparrow atlases.
  from PIL import Image
  catalog=data['SLICE_CATALOG'];resources=data['SLICE_RESOURCES'];assets=data['SLICE_ASSETS']
  for charid in ['bf','gf','dad','pico']:
   c=next(c for c in catalog['characters'] if c['id']==charid)
   print(charid,c['data'].get('image'))
   res=catalog['resources'].get(c['data'].get('image','').split(',')[0]);print(str(res)[:250])
   if not res:continue
   png=resources.get(res['png']);xml=assets.get(res.get('metadata'))
   if not png or not xml:continue
   image=Image.open(io.BytesIO(base64.b64decode(png.split(',')[1])))
   frames=ET.fromstring(xml).findall('SubTexture');prefix=c['data']['animations'][0]['name'];f=next((f for f in frames if f.get('name','').startswith(prefix)),frames[0]);a=f.attrib;x,y,w,h=[int(a[z]) for z in ['x','y','width','height']]
   cropped=image.crop((x,y,x+w,y+h));
   if a.get('rotated')=='true': cropped=cropped.transpose(Image.Transpose.ROTATE_90)
   cropped.thumbnail((600,600));cropped.save(root/'public/fnf'/f'{charid}.png')
 elif key=='notes':
  # Note data is already compact and self-contained; preserve original art.
  engines='\n'.join(scripts)
 else:
  engines='\n'.join(scripts)
  engines=re.sub(r'async function saveToWorkspace\(name, content, binary\)\{.*?\n\}', 'async function saveToWorkspace(name, content, binary) { /* Local downloads only. */ }', engines, count=1, flags=re.S)
 payload=base64.b64encode(gzip.compress(json.dumps(data,separators=(',',':')).encode(),compresslevel=9)).decode() if data else ''
 if payload:(out/f'{key}-assets.js').write_text('window.FunkLabAssets='+json.dumps(payload)+';\n')
 if key=='character':
  engines=engines.replace('function loadImage(src){src=window.SLICE_ASSETS?.[src]||src;', 'async function loadImage(src){src=await window.FunkLabLoadResource(window.SLICE_ASSETS?.[src]||src);').replace('async function toDataURL(src){src=window.SLICE_ASSETS?.[src]||src;', 'async function toDataURL(src){src=await window.FunkLabLoadResource(window.SLICE_ASSETS?.[src]||src);')
 meta={'body':body,'css':styles,'code':engines}
 (out/f'{key}.js').write_text('window.FunkLabEditors=window.FunkLabEditors||{};window.FunkLabEditors['+json.dumps(key)+']='+json.dumps(meta,ensure_ascii=False)+';\n')
 print(key,'engine',len(engines),'payload',len(payload))
