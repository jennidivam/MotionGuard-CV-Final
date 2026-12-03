# 01 · Load OpenCV.js in a classic Web Worker

**Purpose:** the minimal, robust loader MotionGuard's `cv-worker.js` is based on. It reports exactly one of:

- `{type:'ready', ok, version, heapMB, ms}`: runtime initialised, a Mat was created and deleted;
- `{type:'fatal', stage, message}`: `stage` is `load` (importScripts failed: 404, CSP EvalError…), `init`, `global-error`, `rejection`, `worker.onerror`, `messageerror` or `timeout` (main thread gave up after 30 s).

**Key points (see `../../docs/01-loading-opencv-js.md`):** `var Module = { onRuntimeInitialized }` is defined *before* `importScripts`. The worker waits for that callback and **never `await cv`**: in the 4.13.0 build `cv` is the Emscripten Module, a thenable that resolves to itself, so `await cv` hangs (observed). `importScripts` paths resolve relative to the worker script.

**Files:** `index.html`, `main.js` (main thread), `cv-worker.js` (worker). Add `opencv.js` (official 4.13.0) to this folder.

**Run:** `python3 -m http.server 8080` in this folder → open `http://localhost:8080`.

**Test status (observed 2026-12-03, headless Chromium 158.0.8127.36, Playwright 1.63.0; all three cases re-run after the readiness fix):**
- With `opencv.js` present: `{"type":"ready","ok":true,"version":"4.13.0","heapMB":128,"ms":813}` (667 ms in an earlier run).
- Without `opencv.js`: `{"type":"fatal","stage":"load","message":"NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope': The script at '…/opencv.js' failed to load."}`.
- Served with `Content-Security-Policy: … script-src 'self' 'wasm-unsafe-eval'`: `{"type":"fatal","stage":"load","message":"EvalError: Evaluating a string as JavaScript violates the following Content Security Policy directive because 'unsafe-eval' is not an allowed source of script …"}` (reported within 5 s instead of hanging).
- Probe (same day, same browser, not shipped): right after `importScripts`, `cv instanceof Promise === false`, `typeof cv.then === 'function'`, `cv === Module`, `typeof cv.Mat === 'undefined'`. A worker that ran `await cv` posted nothing within 8 s.
