import { PRESETS, makePreset } from './presets.mjs';
import { encodeSCR, bitmapOffset, paletteRGB, srgbToLinear } from './core.mjs';
import { createTAP } from './tap.mjs';

const $ = id => document.getElementById(id);
const canvas = { input: $('input-canvas'), static: $('static-canvas'), mean: $('mean-canvas') };
const context = Object.fromEntries(Object.entries(canvas).map(([k,c])=>[k,c.getContext('2d',{alpha:false})]));
const inputScratch=document.createElement('canvas');inputScratch.width=256;inputScratch.height=192;
const inputCtx=inputScratch.getContext('2d',{willReadFrequently:true});
const state={rgb:null,sourceName:'Barevné přechody',static:null,temporal:null,worker:null,job:0,sourceGeneration:0,lambda:.02,phase:false,frame:'mean',inspect:'mean',cellX:0,cellY:0};
const exportButtons=[$('export-static'),$('export-a'),$('export-b'),$('export-tap')];

function setStatus(message,kind='ready',percent=null){
  $('status').textContent=message;
  $('status-dot').className=`status-dot ${kind}`;
  const bar=$('progress');bar.hidden=percent===null;if(percent!==null)bar.value=Math.round(percent*100);
}
function pendingCanvas(ctx,label){ctx.fillStyle='#192327';ctx.fillRect(0,0,256,192);ctx.fillStyle='#a7b5b8';ctx.font='12px system-ui';ctx.textAlign='center';ctx.fillText(label,128,99);}
function putRGB(ctx,data){
  if(data.length!==256*192*3)throw new RangeError('Výstup nemá rozměr 256 × 192 RGB.');
  const rgba=new Uint8ClampedArray(256*192*4);
  for(let p=0;p<256*192;p++){const from=p*3,to=p*4;rgba[to]=data[from];rgba[to+1]=data[from+1];rgba[to+2]=data[from+2];rgba[to+3]=255;}
  ctx.putImageData(new ImageData(rgba,256,192),0,0);
}
function lambdaText(v){return Number(v).toLocaleString('cs-CZ',{minimumFractionDigits:3,maximumFractionDigits:3});}
function disableExports(disabled){for(const b of exportButtons)b.disabled=disabled;}
function invalidate(){state.static=null;state.temporal=null;disableExports(true);for(const key of ['static','mean'])pendingCanvas(context[key],'Čekám na nový výpočet…');$('static-mse').textContent='—';$('static-rms').textContent='—';$('mean-mse').textContent='—';$('mean-rms').textContent='—';$('flicker-rms').textContent='—';$('gain').textContent='Zlepšení MSE oproti statickému: —';$('phase-y').textContent='ΔY globálně —';clearInspector();}
function scheduleCompute(delay=0){
  if(state.worker){state.worker.terminate();state.worker=null;}
  if(!state.rgb)return;
  invalidate();const job=++state.job;
  setStatus('Připravuji výpočet…','working',0);
  window.clearTimeout(scheduleCompute.timer);
  scheduleCompute.timer=window.setTimeout(()=>runCompute(job),delay);
}
function beginSourceLoad(message='Načítám obrázek…'){
  state.sourceGeneration++;state.job++;
  if(state.worker){state.worker.terminate();state.worker=null;}
  window.clearTimeout(scheduleCompute.timer);state.rgb=null;invalidate();pendingCanvas(context.input,'Načítám nový vstup…');$('source-name').textContent='Načítání…';setStatus(message,'working',null);
  return state.sourceGeneration;
}
function runCompute(job){
  if(job!==state.job)return;
  let worker;
  try{worker=new Worker('./worker.mjs',{type:'module'});}catch(error){setStatus(`Worker se nepodařilo spustit: ${error.message}. Otevřete laboratoř přes localhost.`, 'error');return;}
  state.worker=worker;
  worker.onmessage=event=>{
    const data=event.data;if(data.id!==state.job||data.id!==job)return;
    if(data.type==='progress'){
      const stage=data.mode==='static'?'Statické optimum':'Časové řešení';
      setStatus(`${stage} · ${Math.round(data.value*100)} %`,'working',data.value);return;
    }
    if(data.type==='error'){worker.terminate();state.worker=null;setStatus(`Výpočet selhal: ${data.message}`,'error');return;}
    worker.terminate();state.worker=null;state.static=data.staticResult;state.temporal=data.temporal;
    putRGB(context.static,state.static.meanRGB);putRGB(context.mean,state.temporal.meanRGB);
    renderMetrics();renderFrame();renderInspector();disableExports(false);
    setStatus('Hotovo. Výstupy odpovídají aktuálnímu vstupu a hodnotě λ.','ready',null);
  };
  worker.onerror=event=>{if(job!==state.job)return;worker.terminate();state.worker=null;setStatus(`Chyba workeru: ${event.message||'neznámá chyba'}`,'error');};
  const copy=state.rgb.slice();worker.postMessage({id:job,rgb:copy.buffer,lambda:state.lambda},[copy.buffer]);
}
function renderMetrics(){
  const s=state.static.metrics,t=state.temporal.metrics;
  $('static-mse').textContent=s.mse.toFixed(5);$('static-rms').textContent=s.rmsError.toFixed(4);
  $('mean-mse').textContent=t.mse.toFixed(5);$('mean-rms').textContent=t.rmsError.toFixed(4);$('flicker-rms').textContent=t.rmsFlicker.toFixed(4);
  const gain=s.mse===0?'shoda se statickým řešením (jeho chyba je nulová)':`${((s.mse-t.mse)/s.mse*100).toFixed(1)} %`;
  $('gain').textContent=`Zlepšení MSE oproti statickému: ${gain}`;
  $('lambda-badge').textContent=lambdaText(state.lambda);
  renderPhaseMetric();
}
function effectiveAttrs(which){
  const values=(which==='a'?state.temporal.attrsA:state.temporal.attrsB).slice();
  if(state.phase)for(let y=0;y<24;y++)for(let x=0;x<32;x++)if((x+y)&1){const i=y*32+x;values[i]=which==='a'?state.temporal.attrsB[i]:state.temporal.attrsA[i];}
  return values;
}
function outputColor(attr,ink){const bright=attr&64?8:0,index=bright|(ink?attr&7:(attr>>3)&7);return paletteRGB(index).map(srgbToLinear);}
function renderPhaseMetric(){
  if(!state.temporal){$('phase-y').textContent='ΔY globálně —';return;}
  const aa=effectiveAttrs('a'),bb=effectiveAttrs('b'),bitmap=state.temporal.bitmap;
  let sumA=0,sumB=0;
  for(let y=0;y<192;y++)for(let x=0;x<256;x++){
    const cell=(y>>3)*32+(x>>3),bit=(bitmap[bitmapOffset(x,y)]>>(7-(x&7)))&1;
    const ca=outputColor(aa[cell],bit),cb=outputColor(bb[cell],bit);
    sumA+=.2126*ca[0]+.7152*ca[1]+.0722*ca[2];sumB+=.2126*cb[0]+.7152*cb[1]+.0722*cb[2];
  }
  const value=Math.abs(sumA-sumB)/(256*192);
  $('phase-y').textContent=`ΔY globálně ${value.toFixed(6)}${state.phase?' · šachovnicová fáze':''}`;
}
function renderFrame(){
  if(!state.temporal)return;
  if(state.frame==='mean'){putRGB(context.mean,state.temporal.meanRGB);return;}
  const source=state.frame==='a'?state.temporal.frameA:state.temporal.frameB;
  if(!state.phase){putRGB(context.mean,source);return;}
  const attrs=effectiveAttrs(state.frame),out=new Uint8ClampedArray(source.length);
  for(let y=0;y<192;y++)for(let x=0;x<256;x++){
    const cell=(y>>3)*32+(x>>3),bit=(state.temporal.bitmap[bitmapOffset(x,y)]>>(7-(x&7)))&1,code=attrs[cell],idx=(code&64?8:0)|(bit?code&7:(code>>3)&7),color=paletteRGB(idx),p=(y*256+x)*3;
    out[p]=color[0];out[p+1]=color[1];out[p+2]=color[2];
  }
  putRGB(context.mean,out);
}
function setFrame(frame){state.frame=frame;for(const b of document.querySelectorAll('.frame-button')){const active=b.dataset.frame===frame;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}renderFrame();renderInspector();}
function describeColor(attr,ink){const index=(attr&64?8:0)|(ink?attr&7:(attr>>3)&7),rgb=paletteRGB(index);return `#${rgb.map(v=>v.toString(16).padStart(2,'0')).join('')}`;}
function clearInspector(message='Výsledek není k dispozici'){
  const zoom=$('zoom-canvas').getContext('2d');zoom.clearRect(0,0,8,8);
  $('cell-representation').textContent=message;$('cell-attrs').textContent='A — · B —';$('cell-bitmap').textContent='Bitmapa: —';
  $('endpoint-a').textContent='Inkoust — · papír —';$('endpoint-b').textContent='Inkoust — · papír —';
}
function renderInspector(){
  const x=state.cellX,y=state.cellY;$('cell-label').textContent=`Buňka ${x}, ${y}`;
  const zoom=$('zoom-canvas').getContext('2d');zoom.imageSmoothingEnabled=false;
  if(state.inspect==='input'){
    if(!state.rgb){clearInspector('Vstup se načítá…');return;}
    drawInspectorZoom(state.rgb,x,y);$('cell-representation').textContent='Vstupní RGB · bez atributů';
    $('cell-attrs').textContent='Atributy: nejsou použity';$('cell-bitmap').textContent='Bitmapa: není použita';
    $('endpoint-a').textContent='Vstupní barvy RGB';$('endpoint-b').textContent='Bez snímků A/B';return;
  }
  const isStatic=state.inspect==='static',result=isStatic?state.static:state.temporal;
  if(!result){clearInspector(isStatic?'Statický výstup se přepočítává…':'Časový výstup se přepočítává…');return;}
  let src=isStatic?result.meanRGB:result.meanRGB;
  if(!isStatic&&state.frame!=='mean'){
    src=state.frame==='a'?result.frameA:result.frameB;
    if(state.phase){const attrs=effectiveAttrs(state.frame),zoomRGB=new Uint8Array(8*8*3);for(let py=0;py<8;py++)for(let px=0;px<8;px++){const cell=(y*32+x),bit=(result.bitmap[bitmapOffset(x*8+px,y*8+py)]>>(7-((x*8+px)&7)))&1,code=attrs[cell],idx=(code&64?8:0)|(bit?code&7:(code>>3)&7),rgb=paletteRGB(idx),p=(py*8+px)*3;zoomRGB[p]=rgb[0];zoomRGB[p+1]=rgb[1];zoomRGB[p+2]=rgb[2];}drawInspectorZoom(zoomRGB,0,0,true);}
  }
  if(!(state.phase&&!isStatic&&state.frame!=='mean'))drawInspectorZoom(src,x,y);
  const i=y*32+x,a=isStatic?result.attrsA[i]:effectiveAttrs('a')[i],b=isStatic?result.attrsA[i]:effectiveAttrs('b')[i],bitmap=result.bitmap,bytes=[];
  $('cell-representation').textContent=isStatic?'Statické SCR · A = B':state.frame==='mean'?'Časový průměr · atributy řešení A/B':`Snímek ${state.frame.toUpperCase()} · fáze ${state.phase?'šachovnicová':'standardní'}`;
  for(let py=0;py<8;py++)bytes.push(bitmap[bitmapOffset(x*8,y*8+py)].toString(16).padStart(2,'0').toUpperCase());
  $('cell-attrs').textContent=`A $${a.toString(16).padStart(2,'0').toUpperCase()} · B $${b.toString(16).padStart(2,'0').toUpperCase()}`;
  $('cell-bitmap').textContent=`Bitmapa: ${bytes.join(' ')}`;
  $('endpoint-a').textContent=`Inkoust ${describeColor(a,true)} · papír ${describeColor(a,false)}`;
  $('endpoint-b').textContent=`Inkoust ${describeColor(b,true)} · papír ${describeColor(b,false)}`;
}
function drawInspectorZoom(rgb,x,y,smallOnly=false){
  const small=smallOnly?new Uint8ClampedArray(8*8*4):new Uint8ClampedArray(8*8*4);
  for(let py=0;py<8;py++)for(let px=0;px<8;px++){const from=smallOnly?(py*8+px)*3:((y*8+py)*256+x*8+px)*3,to=(py*8+px)*4;small[to]=rgb[from];small[to+1]=rgb[from+1];small[to+2]=rgb[from+2];small[to+3]=255;}
  $('zoom-canvas').getContext('2d').putImageData(new ImageData(small,8,8),0,0);
}
function setCell(x,y){state.cellX=Math.max(0,Math.min(31,Math.trunc(Number(x)||0)));state.cellY=Math.max(0,Math.min(23,Math.trunc(Number(y)||0)));$('cell-x').value=state.cellX;$('cell-y').value=state.cellY;renderInspector();}
function selectCanvasView(view){state.inspect=view;document.querySelectorAll('.canvas-button').forEach(button=>button.classList.toggle('selected',button.dataset.inspect===view));renderInspector();}
function download(bytes,name,mime='application/octet-stream'){
  const url=URL.createObjectURL(new Blob([bytes],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function exportSCR(which){
  if(which==='static')download(encodeSCR(state.static.bitmap,state.static.attrsA),'barva-static.scr');
  else {const attrs=effectiveAttrs(which);download(encodeSCR(state.temporal.bitmap,attrs),`barva-${which.toUpperCase()}.scr`);}
}
function compositeImage(img,name,sourceToken=state.sourceGeneration){
  if(sourceToken!==state.sourceGeneration)return;
  const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;if(!sw||!sh)throw new Error('Obrázek nemá platné rozměry.');
  const aspect=4/3;let sx=0,sy=0,cw=sw,ch=sh;
  if(sw/sh>aspect){cw=Math.round(sh*aspect);sx=Math.floor((sw-cw)/2);}else{ch=Math.round(sw/aspect);sy=Math.floor((sh-ch)/2);}
  inputCtx.fillStyle='#000';inputCtx.fillRect(0,0,256,192);inputCtx.drawImage(img,sx,sy,cw,ch,0,0,256,192);
  const data=inputCtx.getImageData(0,0,256,192).data,rgb=new Uint8Array(256*192*3);
  for(let p=0;p<256*192;p++){const i=p*4,o=p*3,a=data[i+3]/255;rgb[o]=Math.round(data[i]*a);rgb[o+1]=Math.round(data[i+1]*a);rgb[o+2]=Math.round(data[i+2]*a);}
  state.rgb=rgb;state.sourceName=name;$('source-name').textContent=name;putRGB(context.input,rgb);scheduleCompute();
}
function usePreset(name){
  const sourceToken=beginSourceLoad('Připravuji nový vstup…');
  if(name==='earthrise'){
    setStatus('Načítám místní fotografii Earthrise…','working',null);
    const img=new Image();img.onload=()=>{if(sourceToken!==state.sourceGeneration)return;try{compositeImage(img,'Earthrise · NASA / Bill Anders',sourceToken);}catch(e){setStatus(`Fotografii se nepodařilo zpracovat: ${e.message}`,'error');}};img.onerror=()=>{if(sourceToken===state.sourceGeneration)setStatus('Místní soubor Earthrise se nepodařilo načíst. Vyberte jiný motiv.','error');};img.src='./assets/earthrise-nasa.jpg';return;
  }
  const preset=PRESETS.find(p=>p.id===name);if(!preset)return;
  state.rgb=makePreset(name);state.sourceName=preset.label;$('source-name').textContent=preset.label;putRGB(context.input,state.rgb);scheduleCompute();
}

for(const view of document.querySelectorAll('.canvas-button')){
  view.addEventListener('click',event=>{const box=view.getBoundingClientRect(),x=Math.floor((event.clientX-box.left)/box.width*256),y=Math.floor((event.clientY-box.top)/box.height*192);setCell(Math.floor(x/8),Math.floor(y/8));selectCanvasView(view.dataset.inspect);});
}
document.querySelectorAll('.frame-button').forEach(b=>b.addEventListener('click',()=>setFrame(b.dataset.frame)));
$('preset').addEventListener('change',e=>usePreset(e.target.value));
$('image-file').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  const sourceToken=beginSourceLoad('Načítám místní obrázek…');
  try{const img=await createImageBitmap(file);if(sourceToken!==state.sourceGeneration){img.close?.();return;}compositeImage(img,file.name,sourceToken);img.close?.();$('preset').value='local';}
  catch(error){if(sourceToken===state.sourceGeneration)setStatus(`Obrázek nelze otevřít: ${error.message}`,'error');}finally{e.target.value='';}
});
$('lambda-preset').addEventListener('change',e=>{if(e.target.value==='custom')return;state.lambda=Number(e.target.value);$('lambda-range').value=String(state.lambda);$('lambda-value').textContent=lambdaText(state.lambda);scheduleCompute(80);});
$('lambda-range').addEventListener('input',e=>{state.lambda=Number(e.target.value);$('lambda-preset').value='custom';$('lambda-value').textContent=lambdaText(state.lambda);scheduleCompute(120);});
$('phase').addEventListener('change',e=>{state.phase=e.target.checked;renderPhaseMetric();renderFrame();renderInspector();});
$('inspect-cell').addEventListener('click',()=>setCell($('cell-x').value,$('cell-y').value));
for(const id of ['cell-x','cell-y'])$(id).addEventListener('change',()=>setCell($('cell-x').value,$('cell-y').value));
$('export-static').addEventListener('click',()=>exportSCR('static'));
$('export-a').addEventListener('click',()=>exportSCR('a'));
$('export-b').addEventListener('click',()=>exportSCR('b'));
$('export-tap').addEventListener('click',()=>{if(state.temporal)download(createTAP(state.temporal.bitmap,effectiveAttrs('a'),effectiveAttrs('b')),'barva-ab.tap');});

for(const c of Object.values(context))pendingCanvas(c,'Připravuji vstup…');
$('lambda-value').textContent=lambdaText(state.lambda);
usePreset('gradient');
