# HANDOFF T-102 · opencv-expert (Iris) · done

Files: `public/js/cv-pipeline.js` (classic script: initMats, processFrame, freeMats, pipelineStats), `knowledge/opencv-expert/tuning-notes.md` (measurements).

- diff: gray → blur → float → absdiff vs float running average (addWeighted) → threshold → zone cut → open → dilate → zone cut → external contours → area filter → boxes. Float background avoids 8-bit rounding (small light changes would otherwise persist as motion).
- mog2: RGBA→RGB → MOG2(500,16,true) → >127 (no shadows) → same tail; 15 warm-up frames. **threshold/blurSize/alpha are ignored in mog2** (binding exposes only constructor + apply).
- Illumination guard: >60 % of the full frame changed → re-seed, return `{boxes:[], ratio:0, warmup:true}`.
- Method change resets; frame-size change re-inits automatically. Settings clamped. Errors are `Error('cv-pipeline: …' | 'OpenCV: …')`.
- `pipelineStats()` → `{liveMats, frameMats}`: 13 long-lived while running, 0 per-frame between frames, 0 after freeMats.
- Focus Zone smaller than 8 processing px per side = no zone.

**Recommended defaults at procWidth 320 (adopted by orchestrator):** blurSize 11, alpha 0.05, dilateIterations 2, threshold 25 (sensitivity 80), minAreaRatio 0.005.

## Evidence (synthetic frames, Chromium, official opencv.js; 31/31 checks)
Static 0 boxes; moving square covered (diff and mog2); sensitivity: +18-level object detected at threshold 5–15, not at 25+; minArea filters as expected; zone excludes outside motion and scales ratio ×4 for a quarter-frame zone; mog2 ignores a 60-on-100 shadow; brightness steps/ramps → 0 boxes then detection resumes; 500 frames: liveMats 13, frameMats 0, heap 128 MB flat (diff, mog2, diff+zone), 50 init/free cycles flat; diff 5.5–6.5 ms, mog2 ≈4.8 ms at 320×240; garbage settings never throw; works in a classic worker.
Not run: real webcam / target laptop.
