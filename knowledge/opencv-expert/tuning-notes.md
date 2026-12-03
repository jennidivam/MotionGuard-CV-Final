# Tuning notes for `public/js/cv-pipeline.js` (Iris, T-102)

**Measured 2026-12-03**, headless Chromium (Playwright), official opencv.js 4.13.0, **synthetic frames only** (flat gray background + seeded uniform noise, rectangles as objects), 320×240 unless stated. Timings are from this build VM: treat them as relative. *(Verify: repeat on a real webcam and the target laptop.)*

## Recommended defaults at procWidth 320 (Design choice, from the tables below)
| Setting | Default | Range | Observed effect |
|---|---|---|---|
| `method` | `diff` | `diff` / `mog2` | `mog2` drops shadows and ignores `threshold`, `blurSize`, `alpha` |
| `threshold` | 25 | 5–100 | lower = more sensitive. +18 gray-level object: found at 5/10/15, missed at 25+ |
| `minAreaRatio` | 0.005 | 0.0005–0.1 | 0.01 drops a 10×10 blob, 0.03 also drops the 40×40 square's edge blobs |
| `blurSize` | **11** | odd 3–31 | bigger = fewer noise specks at very high sensitivity, but misses small/faint objects and costs time |
| `alpha` | 0.05 | 0.01–1 | bigger = background forgets faster (shorter ghost, but slow movers vanish at ≥ 0.5) |
| `dilateIterations` | 2 | 0–5 | 2 is the smallest value that gave one box per "person" at every alpha |

## Blur size
Static scene, frames with a false box out of 100 (`minAreaRatio` 0.0005, the worst case):
| noise ± | blur 3 | 5 | 7 | 11 | 15 | 21 |
|---|---|---|---|---|---|---|
| 6, any threshold | 0 | 0 | 0 | 0 | 0 | 0 |
| 12, threshold 5 | 8 | 7 | 4 | 1 | 0 | 0 |
| 20, threshold 5 | 92 | 96 | 93 | 67 | 25 | 4 |
| 12 or 20, threshold 10 and 25 | 0 | 0 | 0 | 0 | 0 | 0 |

Detection of a square moving 4 px/frame (threshold 25, minAreaRatio 0.005; frames with a box out of 20): 24 px square at +30 contrast: blur ≤ 15 → 20/20, blur 21 → 3/20, blur 31 → 0/20. 16 px at +60: 20/20 at every blur. 12 px at +140: 2/20 (blur 3), 18/20 (blur 5), 20/20 (blur ≥ 7). 8 px: never (below the 384 px² minimum area).
Median ms per frame: blur 3–5: 3.3–3.6 · 7: 4.5–4.9 · 11: 5.4–5.9 · 15: 6.4–6.6 · 21: 8.0–8.2 · 31: 10.2–10.7.
→ 11 keeps faint mid-size motion that 21 loses, costs a third less, and is noise-free at threshold ≥ 10. Noise specks only appear at threshold 5 with heavy noise (dark rooms).

## Dilate iterations ("person" = head + torso + two legs with 6 px gaps, +80 contrast, 5 px/frame)
| alpha | 0 | 1 | 2 | 3–5 |
|---|---|---|---|---|
| 0.05 | 2 boxes | 1 | 1 | 1 |
| 0.3 | 2.3 | 3 | 1 | 1 |
| 1 | 0 (edges below min area) | 2.35 | 1 | 1 |
Each iteration grows the box by about 2 px per side.

## Alpha (12 fps → 12 frames ≈ 1 s)
| alpha | stopped object still boxed (frames) | ghost after an object leaves (frames) | 1 px/frame mover boxed (of 60) |
|---|---|---|---|
| 0.01 | 114 | 118 | 60 |
| 0.02 | 56 | 59 | 60 |
| 0.05 | 21 | 23 | 60 |
| 0.1 | 10 | 12 | 60 |
| 0.2 | 4 | 6 | 60 |
| 0.5 | 1 | 2 | 2 |
| 1 | 0 | 1 | 1 |

## MOG2 (history 500, varThreshold 16, shadows on, RGB input, mask > 127)
- Static scene noise ±6/±12/±20: 0 false boxes in 120 frames.
- Shadow (60 on 100): not boxed by `mog2`; boxed by `diff`.
- A stopped object is absorbed after 6 frames when it stops 40 frames after start, and after 54 frames when it stops at frame 700 (automatic learning rate ≈ 1/min(frames, 500)).
- Median 4.7–4.9 ms at 320×240, i.e. **not** slower than `diff` with blur 11 on this machine. *(Verify on real hardware.)*

## Timing and memory
| Run (500 frames, moving objects) | median ms | p95 ms | heap | liveMats |
|---|---|---|---|---|
| diff, blur 11 | 5.5–6.5 | 6.2–11 | 128 → 128 MB | 13 constant |
| mog2 | 4.7–4.9 | 6.5–6.6 | 128 → 128 MB | 13 constant |
| diff + Focus Zone | 5.7–6.0 | 9.6–10.8 | 128 → 128 MB | 13 constant |
640×480: diff 22.8 ms median, mog2 20 ms. 50 init/free cycles and 400 frames flipping method every 16 frames: heap stays 128 MB.

## Illumination guard
If more than 60 % of the **full frame** (thresholded mask, before Focus Zone and dilation) changes in one frame, the background is re-seeded and the frame returns `{boxes: [], ratio: 0, warmup: true}`. Step 100→160 and a 6-frame ramp: 0 boxes afterwards with both methods (2 warm-up frames for diff, 16 for mog2), and a later moving object is detected again. A darkening step (160→90) gives 0 boxes too; MOG2 classifies it as shadow without a reset.
Not covered: a lighting change on **part** of the frame. +8 levels on 45 % of the frame at threshold 5 produced 10 frames with boxes, then was absorbed (13 frames). The background is kept in 32-bit float so such a change is absorbed at all: an 8-bit `addWeighted` rounds 0.05 × 8 = 0.4 down to 0 and never catches up.

## Harness
Kept outside the repo (scratchpad `iris/`): `site/index.html` + `site/harness.js` (scene generator), `run-tests.js` (31 checks), `tune.js` (the sweeps above), `site/worker-test.js` (classic-worker run).
