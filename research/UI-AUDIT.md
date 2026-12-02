# UI contract and source audit

## Specification findings

The first Node API-stub import exposed a startup blocker: the default gradient generated `u=1` at the rightmost pixel, then indexed a nonexistent `stops[7]`. The UI agent clamped the segment to 5 while keeping the endpoint interpolation at `t=1`; the preset regression test now covers the right edge, and the fake DOM import smoke passes.

The inspector initially mixed a static zoom with temporal A/B attributes and kept old inspector values visible during invalidation. The UI agent updated the representation contract: input view has no Spectrum attributes, static view shows its own SCR with A=B, temporal view follows the currently displayed mean/A/B and checkerboard phase, and pending results clear the old zoom/readouts. Frame changes refresh the inspector. My fake DOM/canvas smoke checks those cases, integer cell coordinates, RGBA pixel buffers, phase-aware A/B SCR exports, stale worker rejection, and stale local-image rejection.

Source review also caught a false user instruction that BREAK stops the TAP player. The player does not poll BREAK and its specification requires reset to stop; the UI now says it runs until reset and does not return to BASIC.

## Verification

- `node artifacts/ui-contract-check.mjs` passes. It imports the real app module with fake DOM/canvas APIs and deterministic fake Worker outputs. It verifies all visible canvas writes use RGBA ImageData, source transfer length, input/static/temporal inspector consistency, frame/phase updates, A/B SCR phase attributes, pending inspector clearing, and stale worker/image guards.
- The fake Worker test is a UI contract smoke only. It does not execute the real worker's full image optimizer or browser Worker scheduling, and does not check layout or visual appearance.
- Direct local HTTP requests to the running server at `127.0.0.1:64045` returned 200 with correct MIME types: HTML `text/html`; `app.mjs`, `core.mjs`, `tap.mjs`, `worker.mjs`, `presets.mjs` all `text/javascript`; stylesheet `text/css`. The custom `tools/serve.py` handler was separately instantiated in-process and returned the same expected MIME types.
- Source review confirms new input/λ changes terminate the prior worker and invalidate results/exports; responses are guarded by job ID; file and Earthrise callbacks are guarded by source generation. Input processing uses a centered 4:3 crop, composites transparency over black, and produces a 256×192 RGB buffer. The phase toggle swaps A/B attributes per checkerboard cell; temporal mean and objective metrics remain based on the unchanged per-cell pairs. SCR A/B and TAP export use phase-adjusted attribute arrays with the shared bitmap.

## Limits

No browser control, Playwright, or visual QA was available or attempted. The API stub does not prove CSS layout, browser image decoding, module execution in every browser, or actual Worker timing. The HTTP check verifies response status and MIME headers, not successful visual rendering in a browser.
