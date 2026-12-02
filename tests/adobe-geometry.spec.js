import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {djAnimation} from './fixtures/dj-animation.js';
const source=readFileSync('src/editors/sprites.js','utf8');
const registration=source.indexOf(']=')+2;
const code=JSON.parse(source.slice(registration).trim().replace(/;$/,'')).code;
const geometry=code.slice(code.indexOf('const ADOBE_KEYS='),code.indexOf('/* fotogramas sueltos (Sparrow'));
const api=new Function(geometry+';return {adobeNorm,adobeMatOf,adobeMul,adobeCollect,adobeAnimList,adobeTweenElems,adobeMissing,adobeQuadBB,flaModelFromAdobe};')();
const identity=[1,0,0,1,0,0];
function environment(raw=djAnimation){const data=api.adobeNorm(raw);const syms=Object.fromEntries(data.symbolDictionary.symbols.map(s=>[s.symbolName,s]));const sprites=Object.fromEntries(Array.from({length:19},(_,i)=>[String(i).padStart(4,'0'),{width:20,height:12}]));return {data,env:{syms,sprites}}}
function collect(env,tl,frame=0,m=identity){const draws=[];api.adobeCollect(env,tl,frame,m,[1,1,1,1,0,0,0,0],[],draws,0,0);return draws}

test('DJ bitmap offsets stay in parent axes, without a second rotation or scale',()=>{
 const {data,env}=environment();
 for(const frame of [0,2,4,6,8,13]){
  const input=api.adobeTweenElems(data.animation.timeline.layers[5],data.animation.timeline.layers[5].frames.find(k=>frame>=k.index&&frame<k.index+k.duration),frame)[0].symbolInstance;
  const drawing=collect(env,data.animation.timeline,frame).find(d=>d.n==='0003');
  expect(drawing.m).toEqual([input.matrix3D.m00,input.matrix3D.m01,input.matrix3D.m10,input.matrix3D.m11,input.matrix3D.m30+51,input.matrix3D.m31-36]);
 }
});

test('ASI position is preserved alongside a matrix, and TRP is not an extra translation',()=>{
 const value=api.adobeNorm({M3D:{m00:2,m01:0,m10:0,m11:.5,m30:-30,m31:12},POS:{x:7,y:-3},TRP:{x:300,y:400}});
 expect(api.adobeMatOf(value)).toEqual([2,0,0,.5,-23,9]);
});

test('the complete DJ timeline keeps its 14 frames and both mirrored disk instances',()=>{
 const {data,env}=environment();expect(api.adobeMissing(data,env.sprites,env.syms)).toEqual({miss:[],missSym:[]});
 const list=api.adobeAnimList(data.animation,env.syms);expect(list).toHaveLength(1);expect(list[0].end).toBe(14);
 const draws=collect(env,list[0].tl);expect(draws.filter(d=>d.n==='0018')).toHaveLength(2);
 expect(draws.filter(d=>d.n==='0018').map(d=>Math.sign(d.m[0]))).toEqual([1,-1]);
});

test('overlapping copies of the same symbol are not mistaken for a single animation',()=>{
 const {env}=environment();const anim=api.adobeNorm({N:'copies',TL:{L:[{FR:[{I:0,DU:4,E:[{SI:{SN:'spinning disk',MX:[1,0,0,1,0,0]}},{SI:{SN:'spinning disk',MX:[-1,0,0,1,100,0]}}]}]}]}});
 const list=api.adobeAnimList(anim,env.syms);expect(list).toHaveLength(1);expect(list[0].tl).toBe(anim.timeline);
 expect(collect(env,list[0].tl).filter(d=>d.n==='0018')).toHaveLength(2);
});

test('a repeated symbol retains its root translation and scale animation',()=>{
 const {env}=environment();const anim=api.adobeNorm({N:'root',TL:{L:[{FR:[{I:0,DU:2,E:[{SI:{SN:'spinning disk',MX:[1,0,0,1,10,20]}}]},{I:2,DU:2,E:[{SI:{SN:'spinning disk',MX:[2,0,0,.5,30,40]}}]}]}]}});
 const list=api.adobeAnimList(anim,env.syms);expect(list).toHaveLength(1);expect(list[0].tl).toBe(anim.timeline);
 expect(collect(env,list[0].tl,2).find(d=>d.n==='0018').m).toEqual([2,0,0,.5,42,39.5]);
});

test('nested bitmap POS is added before the parent transform, including reflection',()=>{
 const {data,env}=environment();const parent=[-2,0,0,.5,100,80];
 const drawing=collect(env,data.animation.timeline,0,parent).find(d=>d.n==='0003');
 expect(drawing.m).toEqual(api.adobeMul(parent,[.769958,-.532074,.568466,.822617,-165.2,-216.5]));
});

test('MX and M3D arrays preserve scale, shear, reflection and POS equivalently',()=>{
 const expected=[-.95,.016,.017,.978,-209.5,-88.95];
 for(const matrix of [{MX:[-.95,.016,.017,.978,-215.5,-87.95]},
  {M3D:[-.95,.016,0,0,.017,.978,0,0,0,0,1,0,-215.5,-87.95,0,1]}]){
  expect(api.adobeMatOf(api.adobeNorm({...matrix,POS:{x:6,y:-1}}))).toEqual(expected);
 }
});

test('ASI tween positions are not applied twice after interpolation',()=>{
 const l=api.adobeNorm({FR:[{I:0,DU:2,TWN:{TP:'MT'},E:[{ASI:{N:'0000',MX:[1,0,0,1,10,20],POS:{x:4,y:6}}}]},{I:2,DU:1,E:[{ASI:{N:'0000',MX:[1,0,0,1,30,40],POS:{x:4,y:6}}}]}]});
 const el=api.adobeTweenElems(l,l.frames[0],1)[0];
 expect(api.adobeMatOf(el.atlasSpriteInstance).map(v=>v===0?0:v)).toEqual([1,0,0,1,24,36]);
});

test('static one-frame wrappers can still expose labelled child animations',()=>{
 const child=api.adobeNorm({TL:{L:[{FR:[{I:0,DU:2,N:'idle',E:[{ASI:{N:'0000'}}]},{I:2,DU:2,N:'dance',E:[{ASI:{N:'0001'}}]}]}]}});
 const anim=api.adobeNorm({N:'container',TL:{L:[{FR:[{I:0,DU:1,E:[{SI:{SN:'child',MX:[2,0,0,.5,10,20]}}]}]}]}});
 const list=api.adobeAnimList(anim,{child});expect(list.map(a=>a.name)).toEqual(['idle','dance']);
 expect(list.every(a=>a.tl===child.timeline&&a.M[0]===2&&a.M[3]===.5)).toBe(true);
});

test('browser import preserves pixel dimensions, bitmap placement and Sparrow bounds',async({page})=>{
 await page.goto('/');await page.locator('[data-workspace-tab="sprites"]').click();
 const host=page.locator('funk-editor[data-editor="sprites"]');await expect(host.locator('#charName')).toBeVisible();
 const atlas=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=12;c.height=8;const ctx=c.getContext('2d');
  ctx.fillStyle='#ff0000';ctx.fillRect(0,0,4,8);ctx.fillStyle='#00ff00';ctx.fillRect(4,0,8,4);
  return c.toDataURL().split(',')[1];
 });
 // Parent scale must affect size, not multiply the cached bitmap POS again.
 // The second frame also verifies that the root's changing matrix is retained.
 const animation={AN:{N:'geometry',TL:{L:[{FR:[
  {I:0,DU:1,E:[{SI:{SN:'cached',MX:[2,0,0,.5,-30,-10],BM:{N:'0000',POS:{x:10,y:-4}}}},{ASI:{N:'0001',MX:[1,0,0,1,-8,-14]}}]},
  {I:1,DU:1,E:[{SI:{SN:'cached',MX:[1,0,0,1,-30,-10],BM:{N:'0000',POS:{x:10,y:-4}}}},{ASI:{N:'0001',MX:[1,0,0,1,-8,-14]}}]}
 ]}]}},SD:{S:[]},MD:{FRT:24}};
 const spritemap={ATLAS:{SPRITES:[{SPRITE:{name:'0000',x:0,y:0,w:4,h:8,rotated:false}},{SPRITE:{name:'0001',x:4,y:0,w:8,h:4,rotated:true}}]},meta:{image:'spritemap1.png'}};
 const file=(name,value)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
 await host.locator('#fileAtlas').setInputFiles([
  {name:'spritemap1.png',mimeType:'image/png',buffer:Buffer.from(atlas,'base64')},file('spritemap1.json',spritemap),file('Animation.json',animation)
 ]);
 await expect(host.locator('#statusText')).toContainText('2 fotogramas');
 await expect(host.locator('#grid .frame')).toHaveCount(2);
 const frames=await host.locator('#grid img').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
  await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
  const at=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
  return {w:c.width,h:c.height,red:at(0,0),gap:at(8,0),green:at(12,0)};
 })));
 expect(frames.map(f=>[f.w,f.h])).toEqual([[16,8],[16,8]]);
 for(const frame of frames){expect(frame.red).toEqual([255,0,0,255]);expect(frame.gap[3]).toBe(0);expect(frame.green).toEqual([0,255,0,255]);}
 const rows=host.locator('#xmlBody tr');await expect(rows).toHaveCount(2);
 await expect(rows.first().locator('[data-xf="frameW"]')).toHaveValue('16');
 await expect(rows.first().locator('[data-xf="frameH"]')).toHaveValue('8');
 await expect(host.locator('#animFps')).toHaveValue('24');
});


test('FLA export uses the same corrected bitmap geometry as raster rendering',()=>{
 const {data,env}=environment();const model=api.flaModelFromAdobe({animData:data,...env});
 const root=model.symbols.find(s=>s.root);expect(root).toBeTruthy();
 const bitmap=root.layers[5].frames[0].elements[0];
 expect(bitmap.kind).toBe('bmp');
 expect(bitmap.m).toEqual([.769958,-.532074,.568466,.822617,-165.2,-216.5]);
});

test('firstFrame, play-once and color effects prevent unsafe container flattening',()=>{
 const {env}=environment();
 for(const extra of [{FF:3},{LP:'PO'},{C:{M:'CA',AM:.5}},{ST:'B'}]){
  const anim=api.adobeNorm({N:'wrapper',TL:{L:[{FR:[{I:0,DU:1,E:[{SI:{SN:'spinning disk',...extra}}]}]}]}});
  const [item]=api.adobeAnimList(anim,env.syms);expect(item.tl).toBe(anim.timeline);expect(item.fixed).toBe(true);
 }
});
