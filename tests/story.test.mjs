import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('docs/index.html', root), 'utf8');
const dataMatch = html.match(/<script\s+id="story-data"\s+type="application\/json">([\s\S]*?)<\/script>/i);
const logicMatch = html.match(/<script\s+id="story-logic">([\s\S]*?)<\/script>/i);
assert.ok(dataMatch, 'page embeds its binary demo inputs as JSON');
assert.ok(logicMatch, 'page contains pure demo logic');
const embedded = JSON.parse(dataMatch[1]);
const sandbox = { Uint8Array, Uint8ClampedArray, Float64Array, Map, Math, Array, Object, Number, String, Boolean };
vm.runInNewContext(logicMatch[1], sandbox, { filename: 'story-logic.js' });
const story = sandbox.SpectrumStory;
const toBytes = b64 => new Uint8Array(Buffer.from(b64, 'base64'));

test('phase demo recomputes all three Earthrise arrangements from embedded SCR data', async () => {
  assert.equal(embedded.width, 256); assert.equal(embedded.height, 192);
  const result = story.calculate({ inputRGB: toBytes(embedded.inputRGB), scrA: toBytes(embedded.scrA), scrB: toBytes(embedded.scrB) });
  const reference = JSON.parse(await readFile(new URL('docs/podklady/phase-balance.json', root), 'utf8'));
  assert.equal(result.original.meanRGB.length, 256 * 192 * 3);
  for (const mode of ['original', 'checkerboard', 'greedy']) {
    const actual = result[mode].metrics, expected = reference.measurements[mode];
    assert.ok(Math.abs(actual.mse - expected.meanMse) < 1e-12, `${mode} MSE`);
    assert.ok(Math.abs(actual.rmsFrame - expected.rmsFlicker) < 1e-12, `${mode} frame RMS`);
    assert.ok(Math.abs(actual.absDeltaY - expected.absGlobalDeltaY) < 1e-12, `${mode} global Y`);
    assert.deepEqual(Buffer.from(result[mode].meanRGB), Buffer.from(result.original.meanRGB), `${mode} exact mean image`);
    assert.ok(Math.abs(actual.mse - result.original.metrics.mse) < 1e-15, `${mode} invariant MSE`);
    assert.ok(Math.abs(actual.rmsFrame - result.original.metrics.rmsFrame) < 1e-15, `${mode} invariant RMS`);
  }
  assert.equal(result.greedy.swappedCount, reference.greedy.swappedCellCount);
  assert.equal(result.greedy.swappedCount, 58);
});

test('article includes factual, accessible demo and local sources', async () => {
  assert.match(html, /href="https:\/\/aixp\.cz"[^>]*>Domů</);
  assert.match(html, /id="phase-controls"/);
  assert.match(html, /prefers-reduced-motion/);
  assert.match(html, /podklady\/phase-balance\.json/);
  assert.match(html, /přesná verze neuvedena/i);
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet/i);
  assert.doesNotMatch(html, /<script[^>]+type=["']module/i);
  assert.doesNotMatch(logicMatch[1], /\bfetch\s*\(/);
  const externalScripts = [...html.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["'][^>]*><\/script>/gi)].map(match=>match[2]);
  assert.deepEqual(externalScripts, ['//gc.zgo.at/count.js']);
});
