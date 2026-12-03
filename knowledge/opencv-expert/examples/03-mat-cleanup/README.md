# 03 · cv.Mat cleanup

Same per-frame work on 640×480 frames, once deleting every per-frame Mat (`src`, `contours`, each `contours.get(i)`) in `finally`, once leaking them. Heap size from `cv.HEAPU8.length`. The correct version runs first because Wasm memory never shrinks.

**Test status: Passed** 2026-12-03, headless Chromium 158 (Playwright), official opencv.js 4.13.0.
Observed: correct 300 frames 128 → 128 MB; leaky 150 frames 128 → 256 MB.
Notes: [../../docs/mat-cleanup.md](../../docs/mat-cleanup.md)
