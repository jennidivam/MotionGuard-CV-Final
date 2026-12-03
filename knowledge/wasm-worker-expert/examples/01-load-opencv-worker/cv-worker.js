/* Classic worker that loads OpenCV.js 4.13.0 and reports `ready` or `fatal`.
 * Load order matters: `Module` must exist BEFORE importScripts, because the
 * UMD wrapper calls `cv(Module)` (modules/js/src/make_umd.py). */

// Report anything that escapes our own try/catch blocks (e.g. a CSP EvalError).
self.addEventListener('error', (e) =>
  postMessage({ type: 'fatal', stage: 'global-error', message: e.message }));
self.addEventListener('unhandledrejection', (e) =>
  postMessage({ type: 'fatal', stage: 'rejection', message: String(e.reason) }));

let resolveRuntime;
const runtimeReady = new Promise((r) => (resolveRuntime = r));
var Module = { onRuntimeInitialized() { resolveRuntime(); } };

const t0 = performance.now();
let loaded = false;
try {
  importScripts('opencv.js'); // path is relative to THIS worker script's URL
  loaded = true;
} catch (e) {
  // NetworkError (404, wrong path) or a script error thrown while evaluating
  postMessage({ type: 'fatal', stage: 'load', message: String(e) });
}

if (loaded) {
  (async () => {
    try {
      // NEVER `await cv`: in the official 4.13.0 build `cv` is the Emscripten Module, a
      // thenable that resolves to itself, so `await cv` never settles (observed, Chromium 158).
      // `cv instanceof Promise` is false, so the tutorial's unwrap leaves cv uninitialised.
      // Wait for Module.onRuntimeInitialized instead (or `cv.then(() => resolve())`).
      if (!cv.Mat) await runtimeReady;

      // Smoke test: allocate and free one Mat.
      const m = new cv.Mat(2, 2, cv.CV_8UC1);
      const ok = m.rows === 2 && m.cols === 2;
      m.delete();

      // getBuildInformation() is exported (modules/js/src/core_bindings.cpp).
      const info = cv.getBuildInformation();
      const version = (info.match(/General configuration for OpenCV ([\d.]+)/) || [])[1];
      postMessage({
        type: 'ready',
        ok,
        version,
        heapMB: cv.HEAPU8 ? cv.HEAPU8.length / 2 ** 20 : null,
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      postMessage({ type: 'fatal', stage: 'init', message: String(e) });
    }
  })();
}
