import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { decodeSCR, encodeSCR, linearToSrgb, srgbToLinear } from '../docs/core.mjs';
import { createTAP } from '../docs/tap.mjs';

const root = new URL('./benchmarks/photo/', import.meta.url);
const scrA = new Uint8Array(await readFile(new URL('frameA.scr', root)));
const scrB = new Uint8Array(await readFile(new URL('frameB.scr', root)));
const target = new Uint8Array(await readFile(new URL('input.rgb', root)));
assert.equal(scrA.length, 6912);
assert.equal(scrB.length, 6912);
assert.equal(target.length, 256 * 192 * 3);
assert.deepEqual(scrA.slice(0, 6144), scrB.slice(0, 6144), 'A/B SCRs share an identical bitmap');

const bitmap = scrA.slice(0, 6144);
const attrsA = scrA.slice(6144), attrsB = scrB.slice(6144);
const pixelsA = decodeSCR(scrA), pixelsB = decodeSCR(scrB);
const cellCount = 32 * 24;
const N = 256 * 192;
const startedAt = performance.now();

function pixelY(rgb, offset) {
  return 0.2126 * srgbToLinear(rgb[offset]) + 0.7152 * srgbToLinear(rgb[offset + 1]) + 0.0722 * srgbToLinear(rgb[offset + 2]);
}

function globalDeltaY(frameA, frameB) {
  let sum = 0;
  for (let p = 0; p < N; p++) {
    const o = p * 3;
    sum += pixelY(frameA, o) - pixelY(frameB, o);
  }
  return sum / N;
}

function pairMetrics(frameA, frameB) {
  let mse = 0, flickerEnergy = 0;
  const meanRGB = new Uint8Array(target.length);
  for (let i = 0; i < target.length; i++) {
    const la = srgbToLinear(frameA[i]), lb = srgbToLinear(frameB[i]);
    const mean = (la + lb) / 2;
    const error = srgbToLinear(target[i]) - mean;
    const difference = la - lb;
    mse += error * error;
    flickerEnergy += difference * difference;
    meanRGB[i] = linearToSrgb(mean);
  }
  return { mse: mse / target.length, rmsFlicker: Math.sqrt(flickerEnergy / target.length), meanRGB };
}

const cells = [];
for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) {
  let diff = 0;
  for (let y = cy * 8; y < cy * 8 + 8; y++) for (let x = cx * 8; x < cx * 8 + 8; x++) {
    const o = (y * 256 + x) * 3;
    diff += pixelY(pixelsA, o) - pixelY(pixelsB, o);
  }
  const index = cy * 32 + cx;
  cells.push({ index, cx, cy, diff, absDiff: Math.abs(diff) });
}

const order = [...cells].sort((a, b) => b.absDiff - a.absDiff || a.index - b.index);
const swapped = new Array(cellCount).fill(false);
let running = 0;
for (const cell of order) {
  const keep = running + cell.diff;
  const flip = running - cell.diff;
  if (Math.abs(flip) < Math.abs(keep)) {
    swapped[cell.index] = true;
    running = flip;
  } else {
    running = keep; // deterministic tie: keep the original A/B phase
  }
}

const greedyA = attrsA.slice(), greedyB = attrsB.slice();
for (let index = 0; index < cellCount; index++) if (swapped[index]) {
  [greedyA[index], greedyB[index]] = [greedyB[index], greedyA[index]];
}
const checkerA = attrsA.slice(), checkerB = attrsB.slice();
for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) if ((cx + cy) % 2 === 1) {
  const index = cy * 32 + cx;
  [checkerA[index], checkerB[index]] = [checkerB[index], checkerA[index]];
}

const assignments = {
  original: [attrsA, attrsB],
  checkerboard: [checkerA, checkerB],
  greedy: [greedyA, greedyB],
};
const outputs = {};
let sharedMetrics;
for (const [name, [a, b]] of Object.entries(assignments)) {
  const frameA = decodeSCR(encodeSCR(bitmap, a));
  const frameB = decodeSCR(encodeSCR(bitmap, b));
  const metrics = pairMetrics(frameA, frameB);
  if (!sharedMetrics) sharedMetrics = metrics;
  else {
    assert.deepEqual(metrics.meanRGB, sharedMetrics.meanRGB, `${name}: exact temporal mean image unchanged`);
    assert.ok(Math.abs(metrics.mse - sharedMetrics.mse) < 1e-15, `${name}: pixel-pair MSE unchanged`);
    assert.ok(Math.abs(metrics.rmsFlicker - sharedMetrics.rmsFlicker) < 1e-15, `${name}: RMS flicker unchanged`);
  }
  outputs[name] = {
    signedGlobalDeltaY: globalDeltaY(frameA, frameB),
    absGlobalDeltaY: Math.abs(globalDeltaY(frameA, frameB)),
    meanMse: metrics.mse,
    rmsFlicker: metrics.rmsFlicker,
  };
}

// Reconcile the greedy sum against rendered per-pixel luma measurements.
assert.ok(Math.abs(outputs.greedy.signedGlobalDeltaY - running / N) < 1e-14);
assert.ok(outputs.greedy.absGlobalDeltaY <= outputs.original.absGlobalDeltaY + 1e-14);

const tap = createTAP(bitmap, greedyA, greedyB, 'PHASEBAL');
await writeFile(new URL('phase-balanced.tap', import.meta.url), tap);
const report = {
  input: 'artifacts/benchmarks/photo/frameA.scr + frameB.scr; NASA/Bill Anders Earthrise crop',
  algorithm: 'Sort cells by descending absolute signed luminance difference, index ascending for ties. Starting at 0, retain or flip each whole cell to minimize absolute running signed sum; exact tie keeps original phase.',
  seed: null,
  cellCount,
  sharedBitmapVerified: true,
  luminance: { coefficients: [0.2126, 0.7152, 0.0722], transfer: 'sRGB to linear using docs/core.mjs EOTF', normalization: 'sum of per-pixel Y(A)-Y(B) divided by 49,152 pixels' },
  measurements: outputs,
  invariants: { exactTemporalMeanRGBUnchanged: true, meanMseAbsoluteDelta: 0, rmsFlickerAbsoluteDelta: 0, bitmapUnchanged: true },
  greedy: { swappedCellCount: swapped.filter(Boolean).length, remainingSignedWeight: running, pattern: swapped },
  order: 'descending |di|, then cell index ascending',
  runtime: { node: process.version, elapsedMilliseconds: performance.now() - startedAt },
  tap: { path: 'artifacts/phase-balanced.tap', bytes: tap.length, filename: 'PHASEBAL' },
};
await writeFile(new URL('phase-balance.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ measurements: outputs, swappedCellCount: report.greedy.swappedCellCount, tapBytes: tap.length }, null, 2));

