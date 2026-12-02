# Whole-cell phase balance experiment

## Question and method

The Earthrise λ=0.02 A/B screen files from `artifacts/benchmarks/photo/` share one bitmap. This experiment keeps those bitmap bytes and every within-cell ink/paper bit unchanged. It can only swap the complete A and B attribute bytes for an 8×8 cell.

For each cell, compute `di = Σ(Y(A)-Y(B))` over its 64 pixels, where each channel is converted from sRGB to linear with `docs/core.mjs` and `Y = 0.2126R + 0.7152G + 0.0722B`. Sort cells by descending `|di|`, with ascending cell index as the deterministic tie-break. Starting with signed sum zero, choose to keep or swap each cell so the new running sum has smaller absolute value; an exact tie keeps the original phase. There is no random seed.

This is a greedy signed-partition/discrepancy balancing heuristic over the cell luminance differences. It is not a proof of an optimum. Reducing the whole-frame luminance difference may weaken spatial coherence or make local contrast less pleasing, so it is not evidence of perceptual improvement.

## Result

The deterministic run swapped 58 of 768 cells. Signed global frame luminance difference, normalized by 49,152 pixels, was:

| Assignment | ΔY (frame A − frame B) | Mean MSE | RMS flicker |
| --- | ---: | ---: | ---: |
| Original phase | −0.0664316498441 | 0.000788578950546 | 0.208327600223 |
| Checkerboard phase | +0.00379082325694 | 0.000788578950546 | 0.208327600223 |
| Greedy whole-cell phase | +0.00000365498926 | 0.000788578950546 | 0.208327600223 |

The greedy assignment reduced absolute global ΔY by about 99.995% from the original phase and about 99.904% from checkerboard. The decoded temporal mean RGB image, pairwise pixel MSE, and RMS flicker remained identical across all three assignments; only the A/B phase label changed per cell. The bitmap bytes were verified equal in both input SCRs and are unchanged in the exported TAP.

The run used Node v24.20.0 and took about 30 ms on the same machine recorded in `artifacts/benchmarks/results.json`. The full 768-cell boolean swap pattern, measurements, and runtime are in `artifacts/phase-balance.json`; the self-contained run script is `artifacts/phase-balance-run.mjs`. It writes the resulting four-block tape to `artifacts/phase-balanced.tap` using the repaired TAP builder.
