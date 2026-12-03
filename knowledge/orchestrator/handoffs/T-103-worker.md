# HANDOFF T-103 · wasm-worker-expert (Wren) · done

Files: `public/vendor/opencv-4.13.0/opencv.js` (official, sha256 verified) + `SOURCE.md`, `public/js/cv-worker.js` (classic worker), `public/js/detector.js` (ES module). Tested against Iris's real `cv-pipeline.js`, with and without the real CSP, and under `scripts/serve-local.py`.

## API for the UI
```js
import { createDetector } from './detector.js';
const det = createDetector({            // workerUrl defaults to ./cv-worker.js
  onReady(info) {},      // {build, version, heapMB, loadMs, restarted}; fires again after each restart
  onResult(r) {},        // {boxes:[{x,y,w,h}] processing px, ratio, ms, t, warmup}
  onError(e) {},         // {message, code, t?} non-fatal
  onFatal(f) {},         // {stage:'load'|'init'|'worker'|'watchdog', message}; state 'failed'
  onStatus(s, detail) {} // 'ready'|'running'|'stopped'|'restarting'|'restarted'|'failed'
});
det.start(w, h, settings); const ok = det.submit(imageData, settings);
det.stop(); await det.requestStats(); det.restart(); det.destroy();
det.state; det.busy; det.metrics; // {fps, avgMs, dropped, restarts}
```
- Enable Start after `onReady`. Submit every tick; ignore `false`; never queue; never reuse an accepted ImageData (detached).
- `restarting`: show COPY.status.workerRestarting, keep the camera; detection resumes itself (don't call start). `onFatal`: show workerFailed + "Try again" → `det.restart()`.
- `requestStats()` may reject (not ready / 2 s timeout): catch; poll ~1 s. Skip `warmup:true` for events. `det.destroy()` on `pagehide`.

## Evidence (headless Chromium 158)
Ready 448–560 ms under CSP (heap 128 MB); fatal paths for missing opencv.js/pipeline/worker and for CSP without 'unsafe-eval'; transfer 307200 → 0 bytes; busy submit false; 50 frames → 50 results in order; watchdog restart at 5001 ms and recovery; 3-restart budget then failed; injected Wasm abort → restart. Soak 500 frames diff and mog2: worker mean 7.3 / 5.3 ms, p95 10.9 / 7.8 ms, rAF gaps max 16.8 ms, no long tasks, liveMats 13 constant, heap 128 MB constant, 20 start/stop cycles → liveMats 0 after stop. No off-origin requests.
Not run: 10-minute soak in the integrated app (Quinn), Firefox/Safari, real OOM.
