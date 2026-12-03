# 01 · Loading OpenCV.js 4.13.0 in a Web Worker

Labels: **Sourced** = stated by the linked official source; **Observed** = we ran it (date and browser given); **Design choice** = MotionGuard decision; **Verify** = not yet confirmed.

## 1. Getting the official file

- **Sourced / Observed:** the official 4.13.0 release publishes a docs bundle that contains the prebuilt `opencv.js`:
  `https://github.com/opencv/opencv/releases/download/4.13.0/opencv-4.13.0-docs.zip` → `js/bin/opencv.js`.
- **Observed (2026-12-03):** the file is **10,964,323 bytes**, sha256 `63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0`.
- **Observed:** it is a **single-file build**. The Wasm binary is embedded as base64, so there is **no separate `.wasm` file** to serve. An `application/wasm` MIME rule is harmless but not needed for this file.
- **Design choice:** vendor it as `public/vendor/opencv-4.13.0/opencv.js`, verify the sha256 after download, and record it in `opencv-vendor.md`. Never load it from a CDN (privacy constraint). Do not commit it to `knowledge/`.

```bash
curl -LO https://github.com/opencv/opencv/releases/download/4.13.0/opencv-4.13.0-docs.zip
unzip -j opencv-4.13.0-docs.zip 'js/bin/opencv.js' -d public/vendor/opencv-4.13.0/
sha256sum public/vendor/opencv-4.13.0/opencv.js   # expect 63366510…ca8aa0
```

## 2. How the file attaches itself in a worker

- **Sourced (`modules/js/src/make_umd.py`):** opencv.js is a UMD wrapper. In a worker the branch `typeof importScripts === 'function'` runs `root.cv = factory()`, and the factory ends with `if (typeof Module === 'undefined') Module = {}; return cv(Module);`.
  - Consequence: a global `var Module = {...}` defined **before** `importScripts` is passed to the Emscripten runtime, so `Module.onRuntimeInitialized` fires when Wasm is ready.
- **Sourced (`modules/js/CMakeLists.txt`):** built with `-s MODULARIZE=1`. The global `cv` is therefore the Emscripten **Module object**, not a ready API. `cv.Mat` is undefined until the runtime has initialised.

### Pitfall: never `await cv` (Observed 2026-12-03, Chromium 158, official 4.13.0 build)

| Check (in a worker, right after `importScripts`) | Observed |
|---|---|
| `cv instanceof Promise` | `false` |
| `typeof cv.then` | `'function'` (a **thenable**) |
| `cv === Module` | `true` |
| `typeof cv.Mat` before init | `'undefined'` |
| `await cv` | **never settles**: the worker posted nothing for 8 s (timeout) |

- `cv.then(cb)` calls `cb(Module)`. The Module is itself thenable, so `await`/`resolve(cv)` keeps re-adopting it forever.
- The coordinator reproduced the same on the main thread with a sync `<script>`:
  - `cv = (cv instanceof Promise) ? await cv : cv` leaves `cv` uninitialised → `TypeError: cv.Mat is not a constructor`;
  - `cv.then(() => resolve())` (resolving with *nothing*) worked in ≈205 ms.
- **Sourced vs Observed conflict:**
  - The official tutorial asset `doc/js_tutorials/js_assets/js_setup_usage.html` (line 40) uses `cv = (cv instanceof Promise) ? await cv : cv;`. With the 4.13.0 prebuilt file that line is a no-op (`cv` is not a Promise), so do not copy it.
  - The tutorial `utils.js` falls back to `cv['onRuntimeInitialized'] = …` when `cv` is not a Promise. That matches what works.
  - The Node.js tutorial (`js_nodejs.markdown`) documents the global `Module.onRuntimeInitialized`, which is the pattern used here.

Safe readiness helpers (Design choice; the worker variant is the one tested here):

```js
// Worker: define Module BEFORE importScripts, then wait for onRuntimeInitialized.
let resolveRuntime; const runtimeReady = new Promise((r) => (resolveRuntime = r));
var Module = { onRuntimeInitialized() { resolveRuntime(); } };
importScripts('opencv.js');
if (!cv.Mat) await runtimeReady;                       // inside an async function

// Anywhere (when you could not set Module first): resolve with NOTHING, never with cv.
function cvReady() {
  return new Promise((resolve, reject) => {
    if (self.cv && cv.Mat) return resolve();
    if (typeof self.cv?.then === 'function') cv.then(() => resolve());
    else reject(new Error('opencv.js not loaded'));
  });
}
```

- **Sourced (MDN `importScripts`):** it is synchronous, and paths resolve relative to the worker script. A failed fetch throws a `NetworkError`.

## 3. The loader (tested in `examples/01-load-opencv-worker/cv-worker.js`)

```js
let resolveRuntime;
const runtimeReady = new Promise((r) => (resolveRuntime = r));
var Module = { onRuntimeInitialized() { resolveRuntime(); } };   // BEFORE importScripts
try { importScripts('opencv.js'); }
catch (e) { postMessage({ type: 'fatal', stage: 'load', message: String(e) }); throw e; }
if (!cv.Mat) await runtimeReady;   // in an async init(); NEVER `await cv` (see pitfall above)
const m = new cv.Mat(2, 2, cv.CV_8UC1); m.delete();                     // smoke test
postMessage({ type: 'ready' });
```

- **Design choice:**
  - Also listen to `self` `error` and `unhandledrejection`, and post `fatal`.
  - The main thread starts a timer when it creates the worker: if neither `ready` nor `fatal` arrives in 30 s, it reports `timeout`. A missing file or CSP block must never leave the UI saying "Loading…" forever.
- **Sourced (OpenCV.js usage tutorial):** `cv.getBuildInformation()` returns the build summary. We parse `General configuration for OpenCV 4.13.0` from it to report the version.

## 4. Observed results (headless Chromium 158.0.8127.36, Playwright 1.63.0, local http server)

| Case | Result |
|---|---|
| File present | `ready`, version `4.13.0`, heap 128 MB, ready in **≈0.5–0.8 s** (667 ms and 813 ms in two runs) |
| File missing (404) | `fatal` / `load` / `NetworkError: Failed to execute 'importScripts'…` |
| CSP `script-src 'self' 'wasm-unsafe-eval'` | `fatal` / `load` / `EvalError … 'unsafe-eval' is not an allowed source` (see [05](05-webassembly-security-and-csp.md)) |

- **Verify:** load time on a real Netlify deploy over the network. 10.9 MB is gzip/brotli-compressible; measure with DevTools Network on the live URL.

## Sources
- OpenCV 4.13.0 release assets: https://github.com/opencv/opencv/releases/tag/4.13.0
- `make_umd.py` (UMD wrapper): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/make_umd.py
- Emscripten link flags: https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt
- OpenCV.js usage tutorial: https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- OpenCV.js Node.js tutorial (global `Module.onRuntimeInitialized`): https://docs.opencv.org/4.13.0/dc/de6/tutorial_js_nodejs.html
- Tutorial asset with the `instanceof Promise` line: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_assets/js_setup_usage.html
- OpenCV.js build/setup tutorial: https://docs.opencv.org/4.13.0/d4/da1/tutorial_js_setup.html
- MDN `importScripts()`: https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope/importScripts
- Emscripten `Module` object (reference only; emscripten.org was blocked from this environment, not re-read): https://emscripten.org/docs/api_reference/module.html
