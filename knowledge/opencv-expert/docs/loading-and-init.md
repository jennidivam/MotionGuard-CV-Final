# Loading OpenCV.js 4.13.0 and waiting for initialisation

**Sources**
- Official build used: release asset `opencv-4.13.0-docs.zip` → `js/bin/opencv.js` (10,964,323 bytes, sha256 `63366510…ca8aa0`): https://github.com/opencv/opencv/releases/tag/4.13.0
- Usage tutorial: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_usage/js_usage.markdown
- Build settings (TOTAL_MEMORY, ALLOW_MEMORY_GROWTH): https://github.com/opencv/opencv/blob/4.13.0/platforms/js/build_js.py
- Exported functions/classes: https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
- Worker loading, transfer and lifecycle are owned by the WebAssembly expert: [`../../wasm-worker-expert/`](../../wasm-worker-expert/README.md).

## What the file is (Sourced + observed)
- One JavaScript file with the Wasm binary embedded as base64 in a UMD wrapper. It works as a classic `<script>` and through `importScripts()` in a classic worker. Self-host it (no CDN): `public/vendor/opencv-4.13.0/opencv.js`.
- Initial heap 128 MB, growth allowed. Memory can grow but **never shrinks** (WebAssembly.Memory semantics).
- `cv.imshow`, `cv.imread` and `cv.VideoCapture` use `document`/canvas elements, so they **cannot run in a worker**. Use `cv.matFromImageData(imageData)` for input and return plain data (boxes, ratio) for output.

## Waiting until `cv` is ready: the pitfall (Verified 2026-12-03, Chromium 158 via Playwright)
The tutorial suggests `cv = (cv instanceof Promise) ? await cv : cv;`. With the official 4.13.0 build we observed:

| Check | Observed |
|---|---|
| `cv instanceof Promise` right after the script loads | `false` |
| `typeof cv.then` | `"function"` (the Emscripten Module is a *thenable*) |
| `typeof cv.Mat` right after load | `"undefined"` (runtime not ready yet) |
| `cv.then(m => …)` | called after ≈205 ms, `m === cv`, `m.Mat` is a function |
| `await cv` | **never settles**: the thenable resolves to itself, so the await keeps re-resolving |

So the tutorial line skips the wait (→ `TypeError: cv.Mat is not a constructor`), and `await cv` hangs. Use:

```js
function cvReady() {
  return new Promise((resolve, reject) => {
    if (self.cv && cv.Mat) return resolve();                 // already initialised
    if (typeof cv?.then === 'function') cv.then(() => resolve()); // resolve with undefined, NOT with cv
    else reject(new Error('opencv.js not loaded'));
  });
}
await cvReady();
```
Alternative (Sourced, Emscripten): set `Module = { onRuntimeInitialized() { … } }` *before* the script loads. Examples 01–03 use `cvReady()`.

## Content Security Policy (Verified 2026-12-03)
Under `script-src 'self' 'wasm-unsafe-eval'` the 4.13.0 build throws `EvalError … 'unsafe-eval' is not an allowed source` and never initialises. It works with `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`. A looser CSP on the worker script alone did not help: Chromium applied the page's policy to the dedicated worker. Deployment details: [`../../netlify-docs-expert/`](../../netlify-docs-expert/README.md).

## Useful checks
- `cv.getBuildInformation()`: prints the build config (version line `4.13.0`).
- `cv.HEAPU8.length`: current Wasm heap size in bytes (exposed in this build). Re-read it each time; the view is replaced when memory grows.
