import test from 'node:test';
import assert from 'node:assert/strict';
import { WIDTH, HEIGHT, paletteRGB, bitmapOffset, encodeSCR, decodeSCR, srgbToLinear, linearToSrgb, optimizeImage, optimizeCell } from '../docs/core.mjs';

const referenceLinear = v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const referencePalette = i => [1, 2, 0].map(bit => (i & (1 << bit)) ? ((i & 8) ? 1 : 205 / 255) : 0);

test('Spectrum bitmap offsets cover the interleaved bitmap in order', () => {
  assert.equal(bitmapOffset(0, 0), 0);
  assert.equal(bitmapOffset(0, 1), 256);
  assert.equal(bitmapOffset(0, 8), 32);
  assert.equal(bitmapOffset(255, 191), 6143);
  const offsets = new Set();
  for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) offsets.add(bitmapOffset(x, y));
  assert.equal(offsets.size, 6144);
});

test('palette uses black zero and nominal normal/bright levels', () => {
  assert.deepEqual(paletteRGB(0), [0, 0, 0]);
  assert.deepEqual(paletteRGB(2), [205, 0, 0]);
  assert.deepEqual(paletteRGB(10), [255, 0, 0]);
  assert.deepEqual(paletteRGB(15), [255, 255, 255]);
  assert.equal(srgbToLinear(0), 0);
  assert.ok(Math.abs(srgbToLinear(128) - 0.21586050011389926) < 1e-15);
  assert.equal(linearToSrgb(1), 255);
});

test('SCR encode/decode respects bitmap and attribute blocks', () => {
  const bitmap = new Uint8Array(6144), attrs = new Uint8Array(768);
  bitmap[0] = 0x80; bitmap[32] = 0x80; attrs.fill(56); attrs[0] = 2;
  const scr = encodeSCR(bitmap, attrs);
  assert.equal(scr.length, 6912);
  assert.equal(scr[32], 0x80); assert.equal(scr[6144], 2); assert.equal(scr[6911], 56);
  const rgb = decodeSCR(scr);
  assert.equal(rgb.length, WIDTH * HEIGHT * 3);
  assert.deepEqual([...rgb.slice(0, 3)], [205, 0, 0]);
  assert.deepEqual([...rgb.slice(8 * 3, 8 * 3 + 3)], [205, 205, 205]);
});

test('linear sRGB conversion preserves endpoints and is monotonic', () => {
  assert.equal(linearToSrgb(srgbToLinear(0)), 0);
  assert.equal(linearToSrgb(srgbToLinear(255)), 255);
  for (let i = 1; i <= 255; i++) assert.ok(srgbToLinear(i) > srgbToLinear(i - 1));
});

test('uniform black target is reconstructed exactly with legal attributes', () => {
  const rgb = new Uint8Array(WIDTH * HEIGHT * 3);
  const result = optimizeImage(rgb, { lambda: 0.25 });
  assert.equal(result.metrics.mse, 0);
  assert.equal(result.metrics.flicker, 0);
  assert.equal(result.attrsA.length, 768); assert.equal(result.attrsB.length, 768);
  for (const a of result.attrsA) assert.equal(a & 0x80, 0);
  for (const b of result.attrsB) assert.equal(b & 0x80, 0);
});

test('cell optimizer matches independent exhaustive attribute-pair enumeration', () => {
  const cell = new Uint8Array(64 * 3);
  let seed = 193;
  for (let i = 0; i < cell.length; i++) { seed = (seed * 16807) % 2147483647; cell[i] = seed & 255; }
  const lambda = 0.03;
  const got = optimizeCell(cell, { lambda });
  const pal = Array.from({ length: 16 }, (_, i) => referencePalette(i).map(v => referenceLinear(v * 255)));
  let best = Infinity;
  for (let a = 0; a < 128; a++) for (let b = 0; b < 128; b++) {
    if ((a & 0x80) || (b & 0x80)) continue;
    const brightA = (a & 64) ? 8 : 0, brightB = (b & 64) ? 8 : 0;
    const colors = [[pal[(a & 7) | brightA], pal[(b & 7) | brightB]], [pal[((a >> 3) & 7) | brightA], pal[((b >> 3) & 7) | brightB]]];
    let score = 0;
    for (let p = 0; p < 64; p++) {
      const target = [0, 1, 2].map(c => referenceLinear(cell[p * 3 + c]));
      const cost = colors.map(pair => {
        let s = 0;
        for (let c = 0; c < 3; c++) { const mean = (pair[0][c] + pair[1][c]) / 2; const d = target[c] - mean; const f = pair[0][c] - pair[1][c]; s += d * d + lambda * f * f; }
        return s;
      });
      score += Math.min(...cost);
    }
    best = Math.min(best, score);
  }
  assert.ok(Math.abs(got.objective - best / (64 * 3)) < 1e-12);
});

test('static optimization is the temporal optimizer restricted to no flicker', () => {
  const cell = new Uint8Array(192);
  for (let p = 0; p < 64; p++) { cell[p * 3] = p * 3; cell[p * 3 + 1] = (p * 7) & 255; cell[p * 3 + 2] = (p * 19) & 255; }
  const temporal = optimizeCell(cell, { lambda: 0 });
  const stat = optimizeCell(cell, { mode: 'static' });
  assert.ok(temporal.mse <= stat.mse + 1e-12);
  assert.equal(stat.flicker, 0);
  assert.equal(stat.attrA, stat.attrB);
});

test('lambda at or above one quarter selects the exact static optimum', () => {
  const cell = new Uint8Array(192);
  for (let p = 0; p < 64; p++) { cell[p * 3] = p * 3; cell[p * 3 + 1] = (p * 7) & 255; cell[p * 3 + 2] = (p * 19) & 255; }
  const staticResult = optimizeCell(cell, { mode: 'static' });
  const boundary = optimizeCell(cell, { lambda: 0.25 });
  assert.equal(boundary.mse, staticResult.mse);
  assert.equal(boundary.flicker, 0);
  assert.equal(boundary.attrA, boundary.attrB);
});

test('returned cell bitmap and metrics reconstruct the chosen temporal pixels', () => {
  const cell = new Uint8Array(192);
  let seed = 71;
  for (let i = 0; i < cell.length; i++) { seed = (seed * 48271) % 2147483647; cell[i] = seed & 255; }
  const result = optimizeCell(cell, { lambda: 0.03 });
  const attrColors = (a) => {
    const bright = a & 64 ? 8 : 0;
    return [referencePalette((a & 7) | bright), referencePalette(((a >> 3) & 7) | bright)].map(color => color.map(v => referenceLinear(v * 255)));
  };
  const a = attrColors(result.attrA), b = attrColors(result.attrB);
  let error = 0, flicker = 0;
  for (let p = 0; p < 64; p++) {
    const ink = Boolean((result.bitmap >> BigInt(63 - p)) & 1n), color = ink ? 0 : 1;
    for (let c = 0; c < 3; c++) {
      const target = referenceLinear(cell[p * 3 + c]), mean = (a[color][c] + b[color][c]) / 2;
      const d = target - mean, f = a[color][c] - b[color][c];
      error += d * d; flicker += f * f;
    }
  }
  assert.ok(Math.abs(result.mse - error / 192) < 1e-12);
  assert.ok(Math.abs(result.flicker - flicker / 192) < 1e-12);
  assert.ok(Math.abs(result.objective - (error + 0.03 * flicker) / 192) < 1e-12);
});

test('rejects invalid image dimensions, lambda, and mode', () => {
  assert.throws(() => optimizeImage(new Uint8Array(3)), /length/);
  const rgb = new Uint8Array(WIDTH * HEIGHT * 3);
  assert.throws(() => optimizeImage(rgb, { lambda: -1 }), /lambda/);
  assert.throws(() => optimizeImage(rgb, { mode: 'other' }), /mode/);
});
