import { optimizeImage } from './core.mjs';

self.onmessage = event => {
  const { id, rgb, lambda } = event.data;
  try {
    const input = new Uint8Array(rgb);
    const staticResult = optimizeImage(input, { mode: 'static', onProgress: p => self.postMessage({ id, type: 'progress', mode: 'static', value: p * 0.35 }) });
    const temporal = optimizeImage(input, { mode: 'temporal', lambda, onProgress: p => self.postMessage({ id, type: 'progress', mode: 'temporal', value: 0.35 + p * 0.65 }) });
    const transfer = [staticResult.meanRGB.buffer, staticResult.bitmap.buffer, staticResult.attrsA.buffer,
      temporal.meanRGB.buffer, temporal.frameA.buffer, temporal.frameB.buffer, temporal.bitmap.buffer,
      temporal.attrsA.buffer, temporal.attrsB.buffer];
    self.postMessage({ id, type: 'done', staticResult, temporal }, transfer);
  } catch (error) {
    self.postMessage({ id, type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
