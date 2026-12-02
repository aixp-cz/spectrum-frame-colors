# Core optimizer independent verification

## Method

Ran `node artifacts/core-audit-run.mjs` against `docs/core.mjs`. The verifier contains its own nominal palette construction and sRGB EOTF implementation; it does not import the optimizer's palette or color conversion helpers. For each tested cell it exhaustively enumerates all 128 × 128 raw ordered attribute pairs, computes the legal ink/paper pair costs for every pixel, and minimizes each pixel's bitmap choice independently. It also recomputes the returned bitmap's MSE, flicker, and objective from its returned attributes.

The audit covered 12 deterministic LCG-seeded 8×8 RGB cells and six pathological cells (uniform gray 150, uniform black tie, saturated-color stripes, black/white checkerboard, a vertical black/white edge, and alternating palette-midpoint colors). The randomized cases span λ = 0, 0.005, 0.02, 0.08, and 0.2499. It also swept four cells over nine λ values from 0 to 1e6, independently checked the static threshold at 0.25, 0.5, 1e6, and `Number.MAX_VALUE`, rejected NaN and ±Infinity λ, and checked A/B swap invariance.

## Results

- 18/18 tested cells matched the raw-attribute oracle within 1e-12. Maximum absolute objective difference: **2.78e-17**. The slowest independent oracle batch (all 18 cases) took **342 ms**.
- Returned metrics matched recomputation from the actual returned attributes and bitmap within **7.50e-16**. Swapping the two frame attributes for a cell left objective/MSE/flicker unchanged exactly in all cases.
- All four λ sweeps had nonincreasing flicker and nondecreasing MSE within 1e-12. At λ ≥ 0.25 the optimizer returned a static cell with zero flicker; the static solution matched the independent static oracle at λ = 0.25, 0.5, 1e6, and `Number.MAX_VALUE` (maximum error 0).
- Invalid λ values NaN and ±Infinity were rejected.
- Independent enumeration confirmed **27 / 64 / 27** distinct linear-light mean vectors for brightness classes 00 / 01 / 11, and **102** distinct vectors in their union.

Illustrative temporal gains against the static optimum for the same target: uniform gray 150 at λ=0.08 had objective **0.0298165** versus static MSE **0.0930173**; a seeded random cell at λ=0.02 had **0.0674064** versus static **0.0881725**; saturated stripes at λ=0.08 had **0.175536** versus static **0.199302**. The black/white checkerboard and vertical edge were represented exactly by a static cell, with zero flicker.

Detailed per-case inputs, objectives, errors, sweeps, and counts are in [core-audit.json](../artifacts/core-audit.json). The independent verifier is [core-audit-run.mjs](../artifacts/core-audit-run.mjs).

## Limits

This verifies the declared nominal linear-light mathematical model and cell-level optimizer. It does not characterize a particular ULA, video path, display, temporal response, or human perception, and it does not measure full-image browser runtime.
