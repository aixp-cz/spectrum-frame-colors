import { optimizeCell } from '../docs/core.mjs';

const decodeSrgb = b => {
  const x = b / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const rgbForCode = i => {
  const scale = i & 8 ? 1 : 205 / 255;
  return [1, 2, 0].map(bit => i & (1 << bit) ? scale : 0);
};
const palette = Array.from({ length: 16 }, (_, i) => rgbForCode(i));
const linearPalette = palette.map(c => c.map(v => decodeSrgb(v * 255)));
const attrs = Array.from({ length: 128 }, (_, a) => {
  const bright = a & 64 ? 8 : 0;
  return [linearPalette[(a & 7) | bright], linearPalette[((a >> 3) & 7) | bright]];
});

function objectiveFrom(cell, result, lambda, swap = false) {
  let e = 0, m = 0, f = 0;
  const aa = attrs[swap ? result.attrB : result.attrA];
  const ab = attrs[swap ? result.attrA : result.attrB];
  for (let p = 0; p < 64; p++) {
    const colorIndex = (result.bitmap >> BigInt(63 - p)) & 1n ? 0 : 1;
    for (let c = 0; c < 3; c++) {
      const t = decodeSrgb(cell[p * 3 + c]);
      const x = aa[colorIndex][c], y = ab[colorIndex][c], d = t - (x + y) / 2, df = x - y;
      m += d * d; f += df * df; e += d * d + lambda * df * df;
    }
  }
  return { mse: m / 192, flicker: f / 192, objective: e / 192 };
}

function rawOracle(cell, lambda, staticOnly = false) {
  const target = Array.from({ length: 64 }, (_, p) => [0, 1, 2].map(c => decodeSrgb(cell[p * 3 + c])));
  let best = Infinity;
  for (let a = 0; a < 128; a++) for (let b = 0; b < 128; b++) {
    if (staticOnly && a !== b) continue;
    let score = 0;
    for (let p = 0; p < 64; p++) {
      let ink = 0, paper = 0;
      for (let c = 0; c < 3; c++) {
        let d = target[p][c] - (attrs[a][0][c] + attrs[b][0][c]) / 2;
        let q = attrs[a][0][c] - attrs[b][0][c]; ink += d * d + lambda * q * q;
        d = target[p][c] - (attrs[a][1][c] + attrs[b][1][c]) / 2;
        q = attrs[a][1][c] - attrs[b][1][c]; paper += d * d + lambda * q * q;
      }
      score += Math.min(ink, paper);
    }
    best = Math.min(best, score / 192);
  }
  return best;
}

function seededCell(seed) {
  const out = new Uint8Array(192); let x = seed >>> 0;
  for (let i = 0; i < out.length; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; out[i] = x >>> 24; }
  return out;
}
function fill(rgb) { const out = new Uint8Array(192); for (let p = 0; p < 64; p++) out.set(rgb, p * 3); return out; }
function checker(a, b) { const out = new Uint8Array(192); for (let p = 0; p < 64; p++) out.set(((p % 8 + (p >> 3)) & 1) ? a : b, p * 3); return out; }
function patternCells() {
  const gray150 = fill([150, 150, 150]);
  const tie = fill([0, 0, 0]);
  const saturated = new Uint8Array(192);
  const cols = [[255,0,0],[0,255,0],[0,0,255],[255,255,0],[0,255,255],[255,0,255]];
  for (let p=0;p<64;p++) saturated.set(cols[p%cols.length],p*3);
  const edge = new Uint8Array(192);
  for (let p=0;p<64;p++) edge.set(p%8<4?[0,0,0]:[255,255,255],p*3);
  const paletteMid = new Uint8Array(192);
  for (let p=0;p<64;p++) paletteMid.set(p&1?[128,128,128]:[205,0,0],p*3);
  return [['uniform-gray150',gray150],['uniform-black-tie',tie],['saturated-colors',saturated],['checkerboard',checker([255,255,255],[0,0,0])],['vertical-edge',edge],['palette-midpoint-tie',paletteMid]];
}

function temporalPairMeanCounts() {
  const groups = [];
  for (const [ba, bb] of [[0,0],[0,8],[8,8]]) {
    const set = new Set();
    for (let u=0;u<8;u++) for(let v=0;v<8;v++) {
      const a=linearPalette[u|ba], b=linearPalette[v|bb];
      const mean=a.map((x,c)=>(x+b[c])/2);
      set.add(mean.join(','));
    }
    groups.push(set);
  }
  const union = new Set(groups.flatMap(s=>[...s]));
  return { byBrightness: groups.map(s=>s.size), distinctMeans: union.size };
}

const lambdas = [0, 0.005, 0.02, 0.08, 0.2499];
const cases = [];
for (let i=0;i<12;i++) cases.push({name:`seed-${i+1}`,seed:i+1,cell:seededCell(0x71a39+i*7919),lambda:lambdas[i%lambdas.length]});
for (const [name,cell] of patternCells()) cases.push({name,cell,lambda:0.08});
let maxOracleError=0,maxMetricError=0,maxSwapError=0,totalOracleMs=0;
const evidence=[];
for (const c of cases) {
  const start=performance.now();
  const expected=rawOracle(c.cell,c.lambda,false);
  totalOracleMs+=performance.now()-start;
  const got=optimizeCell(c.cell,{lambda:c.lambda});
  const actual=objectiveFrom(c.cell,got,c.lambda);
  const swapped=objectiveFrom(c.cell,got,c.lambda,true);
  const oracleError=Math.abs(got.objective-expected);
  const metricError=Math.max(Math.abs(got.objective-actual.objective),Math.abs(got.mse-actual.mse),Math.abs(got.flicker-actual.flicker));
  const swapError=Math.max(Math.abs(actual.objective-swapped.objective),Math.abs(actual.mse-swapped.mse),Math.abs(actual.flicker-swapped.flicker));
  maxOracleError=Math.max(maxOracleError,oracleError); maxMetricError=Math.max(maxMetricError,metricError); maxSwapError=Math.max(maxSwapError,swapError);
  if (oracleError>1e-12 || metricError>1e-12 || swapError>1e-14) throw new Error(`verification failed ${c.name}: oracle=${oracleError}, metric=${metricError}, swap=${swapError}`);
  evidence.push({name:c.name,lambda:c.lambda,oracleObjective:expected,optimizedObjective:got.objective,mse:got.mse,flicker:got.flicker,oracleError,metricError,swapError});
}

const sweepCells=[['sweep-seed-3',seededCell(0x71a39+2*7919)],['sweep-gray150',fill([150,150,150])],['sweep-saturated',patternCells()[2][1]],['sweep-checker',checker([255,255,255],[0,0,0])]];
const sweepLambdas=[0,0.001,0.005,0.02,0.08,0.2499,0.25,0.5,1e6];
const sweeps=[];
for(const [name,cell] of sweepCells){
  const points=sweepLambdas.map(lambda=>{const r=optimizeCell(cell,{lambda});return{lambda,mse:r.mse,flicker:r.flicker,objective:r.objective,static:r.attrA===r.attrB};});
  for(let i=1;i<points.length;i++) if(points[i].flicker>points[i-1].flicker+1e-12 || points[i].mse<points[i-1].mse-1e-12) throw new Error(`monotonicity failed ${name}: ${JSON.stringify(points[i-1])} => ${JSON.stringify(points[i])}`);
  sweeps.push({name,points});
}

const maxStaticOracleError={};
const staticCell=seededCell(0xdeadbeef);
for(const lambda of [0.25,0.5,1e6,Number.MAX_VALUE]){
  const got=optimizeCell(staticCell,{lambda});
  const expected=rawOracle(staticCell,lambda,true);
  const actual=objectiveFrom(staticCell,got,lambda);
  const err=Math.abs(got.objective-expected);
  if(got.attrA!==got.attrB||got.flicker!==0||err>1e-12||Math.abs(actual.objective-got.objective)>1e-12) throw new Error(`static threshold failed lambda=${lambda} err=${err}`);
  maxStaticOracleError[String(lambda)]=err;
}
for(const lambda of [NaN,Infinity,-Infinity]){
  let threw=false;try{optimizeCell(staticCell,{lambda});}catch(e){threw=e instanceof RangeError;}
  if(!threw)throw new Error(`invalid lambda accepted: ${lambda}`);
}

const means=temporalPairMeanCounts();
if(JSON.stringify(means.byBrightness)!==JSON.stringify([27,64,27])||means.distinctMeans!==102) throw new Error(`candidate mean count mismatch: ${JSON.stringify(means)}`);
console.log(JSON.stringify({caseCount:cases.length,seededCases:12,pathologicalCases:patternCells().length,lambdas:[...new Set(cases.map(c=>c.lambda))],maxOracleError,maxMetricError,maxSwapError,totalOracleMs:Math.round(totalOracleMs),sweeps,maxStaticOracleError,invalidLambdaRejected:true,means,evidence},null,2));
