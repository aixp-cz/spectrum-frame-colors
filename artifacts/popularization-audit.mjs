import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html=await readFile(new URL('../docs/index.html',import.meta.url),'utf8');
const storyData=html.match(/<script id="story-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
const logic=html.match(/<script id="story-logic">([\s\S]*?)<\/script>/)?.[1];
assert.ok(storyData&&logic,'inline calculation payload and logic are present');
const payload=JSON.parse(storyData);
const bytes=s=>new Uint8Array(Buffer.from(s,'base64'));
new Function(logic)();
const calculate=globalThis.SpectrumStory.calculate;
const result=calculate({inputRGB:bytes(payload.inputRGB),scrA:bytes(payload.scrA),scrB:bytes(payload.scrB)});
const expected={original:{signedDeltaY:-0.06643164984414898,absDeltaY:0.06643164984414898,mse:0.0007885789505463666,rmsFrame:0.20832760022256694},checkerboard:{signedDeltaY:0.003790823256936277,absDeltaY:0.003790823256936277,mse:0.0007885789505463666,rmsFrame:0.20832760022256694},greedy:{signedDeltaY:0.000003654989257962356,absDeltaY:0.000003654989257962356,mse:0.0007885789505463666,rmsFrame:0.20832760022256694,swappedCount:58}};
for(const name of Object.keys(expected)){
  const got=result[name],want=expected[name];
  for(const key of ['signedDeltaY','absDeltaY','mse','rmsFrame'])assert.ok(Math.abs(got.metrics[key]-want[key])<1e-12,`${name}.${key}: ${got.metrics[key]} != ${want[key]}`);
  if(want.swappedCount!==undefined)assert.equal(got.swappedCount,want.swappedCount);
}
for(const name of ['checkerboard','greedy']){
  assert.deepEqual(result[name].meanRGB,result.original.meanRGB,`${name} exact output mean RGB`);
  assert.deepEqual(result[name].bitmap,result.original.bitmap,`${name} shared bitmap`);
  assert.equal(result[name].metrics.mse,result.original.metrics.mse);
  assert.equal(result[name].metrics.rmsFrame,result.original.metrics.rmsFrame);
}
assert.equal(payload.width,256);assert.equal(payload.height,192);
assert.equal(bytes(payload.scrA).length,6912);assert.equal(bytes(payload.scrB).length,6912);assert.equal(bytes(payload.inputRGB).length,256*192*3);
const boxCount=(html.match(/class="box"/g)||[]).length;
assert.ok(boxCount>=3&&boxCount<=6,`expected 3-6 explanatory boxes, found ${boxCount}`);
const goat=(html.match(/<script data-goatcounter="https:\/\/aixp\.goatcounter\.com\/count" async src="\/\/gc\.zgo\.at\/count\.js"><\/script>/g)||[]).length;
assert.equal(goat,1,'required analytics tag appears once');
assert.ok(!/<script[^>]+(?:src="(?!\/\/gc\.zgo\.at)|type="module")/i.test(html),'article has no external script/module imports');
assert.ok(!/\b(?:fetch|import\s*\()/i.test(logic),'standalone script uses no fetch or dynamic import');
console.log(JSON.stringify({payloadBytes:{inputRGB:bytes(payload.inputRGB).length,scrA:bytes(payload.scrA).length,scrB:bytes(payload.scrB).length},boxCount,results:Object.fromEntries(Object.entries(result).map(([k,v])=>[k,{...v.metrics,swappedCount:v.swappedCount}])),embeddedLogicVerified:true,standaloneScript:true},null,2));
