# 01 · Frame differencing

Files: `motion-pipeline.js` (reusable, no DOM, works in a classic worker via `importScripts`), `index.html` (test page).

Checks: static noisy scene → 0 boxes; running average (α 0.05) and previous-frame (α 1) runs over 12 frames → the boxes cover the moving square; first frame is warm-up.

**Test status: Passed** 2026-12-03, headless Chromium 158 (Playwright), official opencv.js 4.13.0.
Observed: static 0 boxes; running average 1 box 141×54 (square + trail), ratio 0.087; previous frame 2 boxes 22×52 (edges), ratio 0.027; no console errors.
Notes: [../../docs/frame-differencing.md](../../docs/frame-differencing.md)
