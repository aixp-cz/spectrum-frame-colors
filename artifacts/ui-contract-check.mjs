import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html=await readFile(new URL('../docs/laborator.html',import.meta.url),'utf8');
class Ctx{
  constructor(){this.images=[];this.clears=0;}
  putImageData(im,x,y){assert.equal(im.data.length,im.width*im.height*4,'RGBA ImageData contract');this.images.push({image:im,x,y});}
  fillRect(){} fillText(){} drawImage(){} clearRect(){this.clears++;}
  getImageData(x,y,w,h){const data=new Uint8ClampedArray(w*h*4);for(let i=3;i<data.length;i+=4)data[i]=255;return{data};}
}
class ImageDataFake{constructor(data,width,height){assert.equal(data.length,width*height*4,'RGBA ImageData');this.data=data;this.width=width;this.height=height;}}
class El{
  constructor(a={}){Object.assign(this,a);this.listeners={};this.textContent='';this.value=this.value||'';this.disabled=false;this.hidden=false;this.className=this.className||'';this.dataset=this.dataset||{};this.attrs={};this.classList={toggle:(c,on)=>{let s=new Set(this.className.split(/\s+/).filter(Boolean));on?s.add(c):s.delete(c);this.className=[...s].join(' ');}};}
  addEventListener(t,f){(this.listeners[t]??=[]).push(f);} dispatch(t,e={}){for(const f of this.listeners[t]||[])f({target:this,...e});}
  setAttribute(k,v){this.attrs[k]=String(v);} getContext(){return this.ctx??=(new Ctx());} getBoundingClientRect(){return{left:0,top:0,width:256,height:192};} click(){this.clicked=true;}
}
const els=new Map(),extras=[];
for(const m of html.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)){
  const [,tag,a]=m,id=(a.match(/\bid="([^"]+)"/)||[])[1],cls=(a.match(/\bclass="([^"]*)"/)||[])[1]||'';if(!id&&!cls)continue;
  const dataset={};for(const d of a.matchAll(/\bdata-([\w-]+)="([^"]*)"/g))dataset[d[1].replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=d[2];
  const e=new El({id,tag,className:cls,dataset,value:(a.match(/\bvalue="([^"]*)"/)||[])[1]||''});if(id)els.set(id,e);else extras.push(e);
}
const qsa=s=>[...els.values(),...extras].filter(e=>e.className.split(/\s+/).includes(s.slice(1)));
globalThis.ImageData=ImageDataFake;globalThis.document={getElementById:id=>els.get(id)||null,querySelectorAll:qsa,createElement:tag=>new El({tag})};globalThis.window=globalThis;
globalThis.workers=[];
globalThis.Worker=class{
  constructor(url,opts){this.url=url;this.opts=opts;this.terminated=false;workers.push(this);}
  postMessage(message,transfer=[]){this.message=structuredClone(message,{transfer});}
  respond(){const fill=(n,v)=>new Uint8Array(n).fill(v),bitmap=fill(6144,0x80);const make=(base,a,b)=>({meanRGB:fill(256*192*3,base),frameA:fill(256*192*3,base+1),frameB:fill(256*192*3,base+2),bitmap:bitmap.slice(),attrsA:fill(768,a),attrsB:fill(768,b),metrics:{mse:.1,rmsError:.3162,rmsFlicker:.2}});this.onmessage?.({data:{id:this.message.id,type:'done',staticResult:make(20,2,2),temporal:make(40,2,4)}});}
  terminate(){this.terminated=true;}
};
globalThis.downloads=[];URL.createObjectURL=blob=>{downloads.push(blob);return'blob:fake';};URL.revokeObjectURL=()=>{};
await import('../docs/app.mjs');await new Promise(r=>setTimeout(r,10));workers[0].respond();await new Promise(r=>setTimeout(r,0));
assert.ok(els.get('status').textContent.startsWith('Hotovo'),els.get('status').textContent);for(const id of ['input-canvas','static-canvas','mean-canvas'])assert.ok(els.get(id).getContext().images.length>0,`${id} drew RGBA`);
assert.equal(workers[0].message.rgb.byteLength,256*192*3);
const btn=v=>qsa('.canvas-button').find(e=>e.dataset.inspect===v),frame=v=>qsa('.frame-button').find(e=>e.dataset.frame===v);
btn('input').dispatch('click',{clientX:4,clientY:12});assert.equal(els.get('cell-representation').textContent,'Vstupní RGB · bez atributů');assert.equal(els.get('cell-attrs').textContent,'Atributy: nejsou použity');
btn('static').dispatch('click',{clientX:4,clientY:12});let zoom=els.get('zoom-canvas').getContext('2d').images.at(-1).image.data;assert.equal(zoom[0],20);assert.equal(els.get('cell-representation').textContent,'Statické SCR · A = B');assert.match(els.get('cell-attrs').textContent,/A \$02 · B \$02/);
btn('mean').dispatch('click',{clientX:4,clientY:12});frame('a').dispatch('click');zoom=els.get('zoom-canvas').getContext('2d').images.at(-1).image.data;assert.equal(zoom[0],41,'frame selection refreshes zoom');assert.match(els.get('cell-representation').textContent,/Snímek A/);
els.get('phase').checked=true;els.get('phase').dispatch('change');zoom=els.get('zoom-canvas').getContext('2d').images.at(-1).image.data;assert.deepEqual([...zoom.slice(0,3)],[0,205,0],'checkerboard phase affects selected frame zoom');
els.get('export-a').dispatch('click');let scr=new Uint8Array(await downloads.at(-1).arrayBuffer());assert.equal(scr.length,6912);assert.equal(scr[6144+32],4,'A export honors phase');
els.get('export-b').dispatch('click');scr=new Uint8Array(await downloads.at(-1).arrayBuffer());assert.equal(scr[6144+32],2,'B export honors phase');

const old=workers[0],range=els.get('lambda-range');range.value='0.03';range.dispatch('input');assert.equal(els.get('export-a').disabled,true);assert.match(els.get('cell-attrs').textContent,/A — · B —/);
await new Promise(r=>setTimeout(r,150));const newest=workers.at(-1),clears=els.get('zoom-canvas').getContext('2d').clears,statusBefore=els.get('status').textContent;assert.notEqual(newest,old);old.respond();assert.ok(els.get('zoom-canvas').getContext('2d').clears>=clears);assert.equal(els.get('status').textContent,statusBefore,'stale worker response cannot change current status');newest.respond();await new Promise(r=>setTimeout(r,0));assert.equal(els.get('export-a').disabled,false,'current worker re-enables exports');
let resolveBitmap;globalThis.createImageBitmap=()=>new Promise(resolve=>{resolveBitmap=resolve;});const file=els.get('image-file');file.files=[{name:'stale.png'}];const imagePromise=file.listeners.change[0]({target:file});await Promise.resolve();
const preset=els.get('preset');preset.value='clash';preset.dispatch('change');await new Promise(r=>setTimeout(r,15));const count=workers.length;let closed=false;resolveBitmap({width:4,height:3,close(){closed=true;}});await imagePromise;assert.equal(workers.length,count,'stale image cannot schedule');assert.ok(closed,'stale image bitmap closed');
const result={ids:els.size,workerPosts:workers.length,transferredRGBBytes:workers.at(-1).message.rgb.byteLength,selectedFrameInspector:'A plus checkerboard phase',phaseSCRAttrs:[4,2],staleWorkerIgnored:true,staleImageIgnored:true,pendingInspectorCleared:true,note:'Fake DOM/canvas and fake worker outputs. No browser runtime, real Worker scheduling, layout, or visual QA.'};
console.log(JSON.stringify(result,null,2));
