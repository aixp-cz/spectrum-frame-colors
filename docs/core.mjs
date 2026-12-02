export const WIDTH = 256, HEIGHT = 192;
const PIXELS = WIDTH * HEIGHT;
const paletteCache = Array.from({ length: 16 }, (_, i) => {
  const bright = (i >> 3) & 1, bits = i & 7;
  return [2, 4, 1].map(bit => bits & bit ? (bright ? 255 : 205) : 0);
});
export function paletteRGB(index) {
  if (!Number.isInteger(index) || index < 0 || index > 15) throw new RangeError('palette index must be 0..15');
  return paletteCache[index].slice();
}
export function srgbToLinear(v) {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}
export function linearToSrgb(v) {
  const x = Math.max(0, Math.min(1, v));
  return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
}
export function bitmapOffset(x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) throw new RangeError('pixel outside screen');
  return ((y & 0xc0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | (x >> 3);
}
function checkBytes(a, n, name) { if (!(a instanceof Uint8Array) || a.length !== n) throw new TypeError(`${name} must be a Uint8Array of length ${n}`); }
export function encodeSCR(bitmap, attrs) {
  checkBytes(bitmap, 6144, 'bitmap'); checkBytes(attrs, 768, 'attrs');
  const out = new Uint8Array(6912); out.set(bitmap); out.set(attrs, 6144); return out;
}
export function decodeSCR(scr) {
  checkBytes(scr, 6912, 'scr'); const out = new Uint8Array(PIXELS * 3);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const attr = scr[6144 + (y >> 3) * 32 + (x >> 3)], bright = attr & 0x40 ? 8 : 0;
    const bit = (scr[bitmapOffset(x, y)] >> (7 - (x & 7))) & 1;
    const idx = bright | (bit ? attr & 7 : (attr >> 3) & 7);
    const p = paletteCache[idx], o = (y * WIDTH + x) * 3; out[o] = p[0]; out[o + 1] = p[1]; out[o + 2] = p[2];
  }
  return out;
}
const linPalette = paletteCache.map(p => p.map(srgbToLinear));
const attrColors = Array.from({ length: 128 }, (_, a) => {
  const bright = a & 0x40 ? 8 : 0;
  return [linPalette[bright | (a & 7)], linPalette[bright | ((a >> 3) & 7)]];
});
export function optimizeCell(rgb, { lambda = 0, mode = 'temporal' } = {}) {
  checkBytes(rgb, 192, 'cell rgb');
  if (!Number.isFinite(lambda) || lambda < 0) throw new RangeError('lambda must be finite and >= 0');
  if (mode !== 'static' && mode !== 'temporal') throw new RangeError('mode must be temporal or static');
  if (mode === 'temporal' && lambda >= 0.25) mode = 'static';
  const targets = new Float64Array(192);
  for (let i=0;i<192;i++) targets[i]=srgbToLinear(rgb[i]);
  if(mode==='temporal') {
    let best=Infinity,bestF=Infinity,bestRank=Infinity,winInk=null,winPaper=null;
    let rank=0;
    for(const [brightA,brightB] of [[0,0],[0,8],[8,8]]) {
      const byKey=new Map();
      for(let u=0;u<8;u++) for(let v=0;v<8;v++) {
        const ca=linPalette[u|brightA],cb=linPalette[v|brightB];
        const mean=ca.map((x,c)=>(x+cb[c])/2),delta=ca.reduce((s,x,c)=>s+(x-cb[c])**2,0);
        const key=mean.join(',')+'|'+delta;
        if(byKey.has(key)) continue;
        const costs=new Float64Array(64);
        for(let p=0;p<64;p++){let d=0;for(let c=0;c<3;c++)d+=(targets[p*3+c]-mean[c])**2;costs[p]=d+lambda*delta;}
        byKey.set(key,{u,v,mean,delta,costs,brightA,brightB});
      }
      const colors=[...byKey.values()];
      for(let i=0;i<colors.length;i++) for(let j=i;j<colors.length;j++) {
        const ink=colors[i],paper=colors[j];let score=0,flick=0;
        for(let p=0;p<64;p++){if(ink.costs[p]<paper.costs[p]||(ink.costs[p]===paper.costs[p]&&ink.delta<=paper.delta)){score+=ink.costs[p];flick+=ink.delta;}else{score+=paper.costs[p];flick+=paper.delta;}}
        const obj=score/192, f=flick/192;
        if(obj<best-1e-14||(Math.abs(obj-best)<=1e-14&&(f<bestF-1e-14||(Math.abs(f-bestF)<=1e-14&&rank<bestRank)))) {best=obj;bestF=f;bestRank=rank;winInk=ink;winPaper=paper;}
        rank++;
      }
    }
    const attrsA=winInk.u|(winPaper.u<<3)|(winInk.brightA?64:0);
    const attrsB=winInk.v|(winPaper.v<<3)|(winInk.brightB?64:0);
    const ca=attrColors[attrsA],cb=attrColors[attrsB];let mask=0n,dist=0,fl=0;
    for(let p=0;p<64;p++){let ci=0,cp=0;for(let c=0;c<3;c++){let d=targets[p*3+c]-(ca[0][c]+cb[0][c])/2;ci+=d*d;d=targets[p*3+c]-(ca[1][c]+cb[1][c])/2;cp+=d*d;}const fi=winInk.delta,fp=winPaper.delta;if(ci+lambda*fi<cp+lambda*fp||(ci+lambda*fi===cp+lambda*fp&&fi<=fp)){mask|=1n<<BigInt(63-p);dist+=ci;fl+=fi;}else{dist+=cp;fl+=fp;}}
    const mse=dist/192,flicker=fl/192;
    return {attrA:attrsA,attrB:attrsB,bitmap:mask,objective:mse+lambda*flicker,mse,flicker};
  }
  let best=Infinity, bestF=Infinity, ba=0,bb=0;
  for(let a=0;a<128;a++) for(let b=a;b<128;b++) {
    if(mode==='static' && b!==a) continue;
    const ac=attrColors[a],bc=attrColors[b]; let score=0,flick=0;
    for(let p=0;p<64;p++) {
      let ci=0,cp=0;
      for(let c=0;c<3;c++) {
        const t=targets[p*3+c], ia=ac[0][c],ib=bc[0][c],pa=ac[1][c],pb=bc[1][c];
        let d=t-(ia+ib)/2; ci+=d*d+lambda*(ia-ib)*(ia-ib);
        d=t-(pa+pb)/2; cp+=d*d+lambda*(pa-pb)*(pa-pb);
      }
      if(ci<=cp) {score+=ci;for(let c=0;c<3;c++)flick+=(ac[0][c]-bc[0][c])**2;} else {score+=cp;for(let c=0;c<3;c++)flick+=(ac[1][c]-bc[1][c])**2;}
    }
    const f=flick/192, obj=score/192;
    if(obj<best-1e-14 || (Math.abs(obj-best)<=1e-14 && (f<bestF-1e-14 || (Math.abs(f-bestF)<=1e-14 && (a<ba || (a===ba&&b<bb)))))) {best=obj;bestF=f;ba=a;bb=b;}
  }
  // Recover the bitmap by nearest endpoint-mean colors, after choosing attributes.
  let mask=0n,dist=0,fl=0; const ac=attrColors[ba],bc=attrColors[mode==='static'?ba:bb];
  for(let p=0;p<64;p++){let ci=0,cp=0;for(let c=0;c<3;c++){const t=targets[p*3+c];let d=t-(ac[0][c]+bc[0][c])/2;ci+=d*d;d=t-(ac[1][c]+bc[1][c])/2;cp+=d*d;}if(ci<=cp){mask|=1n<<BigInt(63-p);dist+=ci;for(let c=0;c<3;c++)fl+=(ac[0][c]-bc[0][c])**2;}else{dist+=cp;for(let c=0;c<3;c++)fl+=(ac[1][c]-bc[1][c])**2;}}
  const mse=dist/192, flicker=fl/192;
  return { attrA:ba,attrB:mode==='static'?ba:bb,bitmap:mask,objective:mse+lambda*flicker,mse,flicker };
}
export function optimizeImage(rgb, { lambda = 0, mode = 'temporal', onProgress } = {}) {
  checkBytes(rgb, PIXELS * 3, 'rgb');
  if (!Number.isFinite(lambda) || lambda < 0) throw new RangeError('lambda must be finite and >= 0');
  if (mode !== 'static' && mode !== 'temporal') throw new RangeError('mode must be temporal or static');
  const bitmap = new Uint8Array(6144), attrsA = new Uint8Array(768), attrsB = new Uint8Array(768);
  const meanRGB = new Uint8Array(rgb.length), frameA = new Uint8Array(rgb.length), frameB = new Uint8Array(rgb.length);
  let err=0, flick=0;
  const cellMode = mode === 'static' || lambda >= 0.25 ? 'static' : 'temporal';
  for(let cy=0;cy<24;cy++) for(let cx=0;cx<32;cx++) {
    const cell=new Uint8Array(192);
    for(let y=0;y<8;y++) for(let x=0;x<8;x++) { const src=((cy*8+y)*WIDTH+cx*8+x)*3, dst=(y*8+x)*3; cell.set(rgb.subarray(src,src+3),dst); }
    const r=optimizeCell(cell,{lambda,mode:cellMode}), ci=cy*32+cx; attrsA[ci]=r.attrA; attrsB[ci]=r.attrB;
    for(let y=0;y<8;y++) { let byte=0; for(let x=0;x<8;x++) if((r.bitmap >> BigInt(63-(y*8+x)))&1n) byte|=1<<(7-x); bitmap[bitmapOffset(cx*8,cy*8+y)]=byte; }
    for(let y=0;y<8;y++) for(let x=0;x<8;x++) {
      const p=y*8+x, src=((cy*8+y)*WIDTH+cx*8+x)*3, ink=(Number((r.bitmap>>BigInt(63-p))&1n)===1);
      const aa=attrColors[r.attrA][ink?0:1], ab=attrColors[r.attrB][ink?0:1];
      for(let c=0;c<3;c++) { const la=aa[c],lb=ab[c], lm=(la+lb)/2,t=srgbToLinear(rgb[src+c]), d=t-lm,f=la-lb; err+=d*d; flick+=f*f; frameA[src+c]=linearToSrgb(la); frameB[src+c]=linearToSrgb(lb); meanRGB[src+c]=linearToSrgb(lm); }
    }
    if(onProgress && cx===31) onProgress((cy+1)/24);
  }
  const denom=PIXELS*3,mse=err/denom,fl=flick/denom;
  return {bitmap,attrsA,attrsB,meanRGB,frameA,frameB,metrics:{mse,flicker:fl,objective:mse+lambda*fl,rmsError:Math.sqrt(mse),rmsFlicker:Math.sqrt(fl)},cells:undefined};
}
