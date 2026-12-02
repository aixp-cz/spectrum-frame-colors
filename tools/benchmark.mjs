import assert from 'node:assert/strict';
import { cpus, arch, platform, release, totalmem } from 'node:os';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { optimizeImage, encodeSCR, decodeSCR, srgbToLinear, linearToSrgb } from '../docs/core.mjs';
import { createTAP } from '../docs/tap.mjs';

const WIDTH = 256, HEIGHT = 192, CHANNELS = 3;
const PIXELS = WIDTH * HEIGHT;
const LAMBDAS = [0, 0.005, 0.02, 0.08, 0.25];
const OUT = new URL('../artifacts/benchmarks/', import.meta.url);
const photoDir = new URL('photo/', OUT);
await mkdir(OUT, { recursive: true });

function makeGradient() {
  const rgb = new Uint8Array(PIXELS * CHANNELS);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const o = (y * WIDTH + x) * 3;
    rgb[o] = Math.round(255 * x / (WIDTH - 1));
    rgb[o + 1] = Math.round(255 * y / (HEIGHT - 1));
    rgb[o + 2] = Math.round(255 * (0.2 + 0.8 * (x + y) / (WIDTH + HEIGHT - 2)));
  }
  return rgb;
}

function makeSunset() {
  const rgb = new Uint8Array(PIXELS * CHANNELS);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const o = (y * WIDTH + x) * 3;
    let c;
    if (y < 132) {
      const t = y / 132;
      c = [Math.round(34 + 221 * t), Math.round(24 + 74 * t), Math.round(92 + 26 * (1 - t))];
      const dx = x - 178, dy = y - 79;
      if (dx * dx + dy * dy <= 30 * 30) c = [255, 220, 115];
    } else {
      const wave = 144 + Math.round(5 * Math.sin(x / 18) + 3 * Math.sin(x / 7));
      c = y < wave ? [25, 50, 80] : [232, 127, 58];
      const ridge = 122 + Math.round(12 * Math.sin(x / 29) + 5 * Math.sin(x / 8));
      if (y >= ridge && y < wave) c = [28, 29, 48];
      if (y >= 177) c = [30, 25, 40];
    }
    rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
  }
  return rgb;
}

function makeNoise(seed = 0x5eed1234) {
  const rgb = new Uint8Array(PIXELS * CHANNELS);
  let state = seed >>> 0;
  for (let i = 0; i < rgb.length; i++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    rgb[i] = state & 0xff;
  }
  return rgb;
}

async function loadPhoto() {
  const raw = await readFile(new URL('photo/earthrise-photo.rgb', OUT));
  assert.equal(raw.length, PIXELS * CHANNELS, 'preprocessed Earthrise raw RGB is 256x192');
  return new Uint8Array(raw);
}

const inputs = [
  { id: 'gradient', label: 'Procedural RGB gradient', rgb: makeGradient(), formula: 'R=round(255*x/255), G=round(255*y/191), B=round(255*(0.2+0.8*(x+y)/446))' },
  { id: 'sunset', label: 'Synthetic sunset scene', rgb: makeSunset(), formula: 'Vertical sky interpolation; a radius-30 sun centered at (178,79); sine-defined ridge, waterline, and foreground; fixed RGB constants in tools/benchmark.mjs.' },
  { id: 'noise', label: 'Deterministic RGB noise', rgb: makeNoise(), formula: 'Xorshift32 stream, seed 0x5eed1234; low 8 bits per RGB channel.' },
  { id: 'photo', label: 'Earthrise (NASA/Bill Anders)', rgb: await loadPhoto(), formula: 'Source JPEG cropped to (0,150)-(1200,1050), resized 256x192 with Pillow LANCZOS; RGB.' },
];

const rows = [];
const compact = [];
let phaseExperiment;
for (const input of inputs) {
  const dir = new URL(`${input.id}/`, OUT);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL('input.rgb', dir), input.rgb);
  const staticStart = performance.now();
  const baseline = optimizeImage(input.rgb, { mode: 'static', lambda: 0 });
  const staticMs = performance.now() - staticStart;
  const baselineRow = { input: input.id, mode: 'static', lambda: null, ...baseline.metrics, relativeMseGainPercent: 0, durationMs: staticMs };
  rows.push(baselineRow);
  const series = [];
  for (const lambda of LAMBDAS) {
    const start = performance.now();
    const result = optimizeImage(input.rgb, { mode: 'temporal', lambda });
    const durationMs = performance.now() - start;
    const relativeMseGainPercent = baseline.metrics.mse === 0 ? 0 : (baseline.metrics.mse - result.metrics.mse) / baseline.metrics.mse * 100;
    const row = { input: input.id, mode: 'temporal', lambda, ...result.metrics, relativeMseGainPercent, durationMs };
    rows.push(row); series.push(row);
    if (lambda === 0.02) {
      for (const [name, data] of Object.entries({ static: baseline.meanRGB, mean: result.meanRGB, frameA: result.frameA, frameB: result.frameB })) {
        await writeFile(new URL(`${name}.rgb`, dir), data);
      }
      await writeFile(new URL('frameA.scr', dir), encodeSCR(result.bitmap, result.attrsA));
      await writeFile(new URL('frameB.scr', dir), encodeSCR(result.bitmap, result.attrsB));
      await writeFile(new URL('player.tap', dir), createTAP(result.bitmap, result.attrsA, result.attrsB, input.id));
      if (input.id === 'photo') {
        const phasedA = result.attrsA.slice(), phasedB = result.attrsB.slice();
        for (let cy = 0; cy < 24; cy++) for (let cx = 0; cx < 32; cx++) {
          if ((cx + cy) % 2 === 1) {
            const cell = cy * 32 + cx;
            [phasedA[cell], phasedB[cell]] = [phasedB[cell], phasedA[cell]];
          }
        }
        const origA = decodeSCR(encodeSCR(result.bitmap, result.attrsA));
        const origB = decodeSCR(encodeSCR(result.bitmap, result.attrsB));
        const phaseA = decodeSCR(encodeSCR(result.bitmap, phasedA));
        const phaseB = decodeSCR(encodeSCR(result.bitmap, phasedB));
        const mean = (a, b) => {
          const out = new Uint8Array(a.length);
          for (let i = 0; i < a.length; i++) out[i] = linearToSrgb((srgbToLinear(a[i]) + srgbToLinear(b[i])) / 2);
          return out;
        };
        const pairedMetrics = (a, b) => {
          let mse = 0, flicker = 0;
          for (let i = 0; i < a.length; i++) {
            const la = srgbToLinear(a[i]), lb = srgbToLinear(b[i]);
            const d = srgbToLinear(input.rgb[i]) - (la + lb) / 2;
            mse += d * d;
            flicker += (la - lb) ** 2;
          }
          return { mse: mse / a.length, flicker: flicker / a.length, rmsFlicker: Math.sqrt(flicker / a.length) };
        };
        const originalMean = mean(origA, origB), phasedMean = mean(phaseA, phaseB);
        const origMetrics = pairedMetrics(origA, origB), phaseMetrics = pairedMetrics(phaseA, phaseB);
        const globalMeanY = rgb => {
          let sum = 0;
          for (let i = 0; i < rgb.length; i += 3) {
            sum += 0.2126 * srgbToLinear(rgb[i]) + 0.7152 * srgbToLinear(rgb[i + 1]) + 0.0722 * srgbToLinear(rgb[i + 2]);
          }
          return sum / PIXELS;
        };
        const meanYBefore = globalMeanY(originalMean), meanYAfter = globalMeanY(phasedMean);
        const frameAYBefore = globalMeanY(origA), frameBYBefore = globalMeanY(origB);
        const frameAYAfter = globalMeanY(phaseA), frameBYAfter = globalMeanY(phaseB);
        const deltaYBefore = frameAYBefore - frameBYBefore;
        const deltaYAfter = frameAYAfter - frameBYAfter;
        assert.deepEqual(phasedMean, originalMean, 'cellwise phase flip leaves temporal mean RGB unchanged');
        assert.ok(Math.abs(phaseMetrics.mse - origMetrics.mse) < 1e-15, 'cellwise phase flip leaves pairwise pixel MSE unchanged');
        assert.ok(Math.abs(phaseMetrics.flicker - origMetrics.flicker) < 1e-15, 'cellwise phase flip leaves pairwise flicker unchanged');
        assert.ok(Math.abs(meanYAfter - meanYBefore) < 1e-15, 'cellwise phase flip leaves average temporal linear luminance unchanged');
        await writeFile(new URL('checkerboard-phase-frameA.rgb', dir), phaseA);
        await writeFile(new URL('checkerboard-phase-frameB.rgb', dir), phaseB);
        await writeFile(new URL('checkerboard-phase.tap', dir), createTAP(result.bitmap, phasedA, phasedB, 'EARTHRISE'));
        phaseExperiment = { fixture: 'photo', lambda: 0.02, cellPattern: '(cellX+cellY)%2 swaps A/B', exactMeanRGBUnchanged: true, exactMeanMSE: origMetrics.mse, phasedMeanMSE: phaseMetrics.mse, meanMSEAbsoluteDelta: Math.abs(phaseMetrics.mse - origMetrics.mse), exactRmsFlicker: origMetrics.rmsFlicker, phasedRmsFlicker: phaseMetrics.rmsFlicker, rmsFlickerAbsoluteDelta: Math.abs(phaseMetrics.rmsFlicker - origMetrics.rmsFlicker), temporalMeanLuminanceYBefore: meanYBefore, temporalMeanLuminanceYAfter: meanYAfter, frameAYBefore, frameBYBefore, frameAYAfter, frameBYAfter, globalFrameDeltaYBefore: deltaYBefore, globalFrameDeltaYAfter: deltaYAfter, globalFrameDeltaYAbsBefore: Math.abs(deltaYBefore), globalFrameDeltaYAbsAfter: Math.abs(deltaYAfter), luminanceFormula: 'linear sRGB Y=0.2126R+0.7152G+0.0722B; each frame Y is sum across pixels divided by N; ΔY=frame A minus frame B', exportedTAP: 'photo/checkerboard-phase.tap' };
      }
    }
    if (input.id === 'photo' && lambda === 0) {
      await writeFile(new URL('lambda-0-frameA.scr', dir), encodeSCR(result.bitmap, result.attrsA));
      await writeFile(new URL('lambda-0-frameB.scr', dir), encodeSCR(result.bitmap, result.attrsB));
      await writeFile(new URL('lambda-0-player.tap', dir), createTAP(result.bitmap, result.attrsA, result.attrsB, input.id));
    }
  }
  assert.ok(series[0].mse <= baseline.metrics.mse + 1e-12, `${input.id}: lambda 0 MSE <= static`);
  for (let i = 1; i < series.length; i++) {
    assert.ok(series[i].mse + 1e-12 >= series[i - 1].mse, `${input.id}: MSE is nondecreasing with lambda`);
    assert.ok(series[i].flicker <= series[i - 1].flicker + 1e-12, `${input.id}: flicker is nonincreasing with lambda`);
  }
  const last = series.at(-1);
  assert.ok(Math.abs(last.mse - baseline.metrics.mse) < 1e-12, `${input.id}: lambda 0.25 MSE equals static`);
  assert.ok(last.flicker < 1e-12, `${input.id}: lambda 0.25 has zero flicker`);
  compact.push({ id: input.id, label: input.label, formula: input.formula, static: baselineRow, temporal: series });
  console.log(`${input.id}: static ${baselineRow.mse.toFixed(6)}, lambda=.02 mse ${series[2].mse.toFixed(6)}, flicker ${series[2].flicker.toFixed(6)}`);
}

function csvEscape(v) { return typeof v === 'string' && /[,"\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : String(v ?? ''); }
const fields = ['input', 'mode', 'lambda', 'mse', 'flicker', 'objective', 'rmsError', 'rmsFlicker', 'relativeMseGainPercent', 'durationMs'];
const csv = [fields.join(','), ...rows.map(row => fields.map(field => csvEscape(row[field])).join(','))].join('\n') + '\n';
await writeFile(new URL('metrics.csv', OUT), csv);
const report = {
  methodology: 'Each 256x192 RGB fixture was optimized independently with exact static mode and temporal mode at each listed lambda. Error and flicker are mean squared linear-light sRGB units across all channels; objective = MSE + lambda*flicker. Relative gain compares MSE against the static baseline only.',
  dimensions: { width: 256, height: 192, channels: 3 },
  lambdas: LAMBDAS,
  runtime: { node: process.version, platform: platform(), arch: arch(), osRelease: release(), logicalCPUs: cpus().length, cpuModel: cpus()[0]?.model, totalMemoryBytes: totalmem() },
  photoCredit: { author: 'NASA / Bill Anders', mission: 'Apollo 8', source: 'artifacts/sources/earthrise-nasa.jpg', crop: { x: 0, y: 150, width: 1200, height: 900 }, resize: '256x192 Pillow LANCZOS, RGB' },
  phaseExperiment,
  inputs: compact,
};
await writeFile(new URL('results.json', OUT), `${JSON.stringify(report, null, 2)}\n`);
const docsReport = { dimensions: report.dimensions, lambdas: report.lambdas, metricUnits: 'linear-light sRGB squared per channel', relativeGainDefinition: '(static MSE - temporal MSE) / static MSE * 100', phaseExperiment, inputs: compact.map(({ id, label, formula, static: s, temporal }) => ({ id, label, formula, static: s, temporal })) };
await writeFile(new URL('../docs/results.json', import.meta.url), `${JSON.stringify(docsReport)}\n`);
