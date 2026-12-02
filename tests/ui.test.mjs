import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSCR, encodeSCR } from '../docs/core.mjs';
import { PRESETS, makePreset } from '../docs/presets.mjs';

test('procedural presets return finite RGB buffers including the rightmost gradient edge', () => {
  for (const preset of PRESETS) {
    const rgb=makePreset(preset.id);
    assert.ok(rgb instanceof Uint8Array);assert.equal(rgb.length,256*192*3);
    for (const channel of [rgb[(255)*3],rgb[(255)*3+1],rgb[(255)*3+2]]) assert.ok(Number.isInteger(channel)&&channel>=0&&channel<=255);
  }
});

test('module worker returns transferable static and temporal outputs and reports invalid input', async () => {
  const messages=[];
  globalThis.self={postMessage(message,transfer=[]){messages.push(structuredClone(message,{transfer}));}};
  await import('../docs/worker.mjs');
  const rgb=new Uint8Array(256*192*3);
  for(let p=0;p<256*192;p++){rgb[p*3]=p%256;rgb[p*3+1]=(p*7)%256;rgb[p*3+2]=(p*19)%256;}
  await globalThis.self.onmessage({data:{id:17,rgb:rgb.buffer,lambda:.02}});
  const done=messages.find(message=>message.type==='done');
  assert.ok(done);assert.equal(done.id,17);
  assert.equal(done.staticResult.meanRGB.length,256*192*3);
  assert.equal(done.temporal.meanRGB.length,256*192*3);
  assert.equal(done.temporal.frameA.length,256*192*3);
  assert.equal(done.temporal.frameB.length,256*192*3);
  assert.equal(done.temporal.bitmap.length,6144);
  assert.equal(done.temporal.attrsA.length,768);assert.equal(done.temporal.attrsB.length,768);
  const decodedA=decodeSCR(encodeSCR(done.temporal.bitmap,done.temporal.attrsA));
  assert.deepEqual(decodedA,done.temporal.frameA);
  assert.ok(messages.some(message=>message.type==='progress'&&message.id===17));
  await globalThis.self.onmessage({data:{id:18,rgb:new Uint8Array(3).buffer,lambda:.02}});
  assert.equal(messages.at(-1).type,'error');assert.equal(messages.at(-1).id,18);
  delete globalThis.self;
});
