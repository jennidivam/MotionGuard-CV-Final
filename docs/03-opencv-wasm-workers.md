# 03 · OpenCV.js, WebAssembly, Memory and Web Workers

---

## 1. What WebAssembly is and why OpenCV.js uses it

From [webassembly.org](https://webassembly.org/):

* WebAssembly (Wasm) is *"a binary instruction format for a stack-based virtual machine … a portable compilation target for programming languages."*
* It *"aims to execute at native speed"*.
* It is *"a memory-safe, sandboxed execution environment … When embedded in the web, WebAssembly will enforce the same-origin and permissions security policies of the browser."* ([security model](https://webassembly.org/docs/security/): each module runs in a sandbox, using an isolated **linear memory** with bounds checking.)

From the OpenCV.js introduction ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_intro/js_intro.markdown)): OpenCV.js is *"a JavaScript binding for selected subset of OpenCV functions"*. It is compiled from C++ with **Emscripten** (LLVM → Wasm) and exposes a JS API through **Embind**.

**Why it matters for privacy:** the CV code runs inside the browser's sandbox, on the user's CPU, with no network access of its own. Nothing about Wasm sends data anywhere.

## 2. Getting `opencv.js`

From *Using OpenCV.js* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_usage/js_usage.markdown)):

* Download from `opencv-{VERSION}-docs.zip` in a [GitHub release](https://github.com/opencv/opencv/releases), or the prebuilt `https://docs.opencv.org/{VERSION}/opencv.js`, so **`https://docs.opencv.org/4.13.0/opencv.js`**, or build it yourself.
* **Self-host it** in the repo (e.g. `public/vendor/opencv-4.13.0/opencv.js`). Do not load from a CDN at runtime. This keeps the app working offline and makes no third-party request when the page opens.

### Single file vs separate `.wasm`

From *Build OpenCV.js* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_setup/js_setup.markdown)):

> *"By default everything is bundled into one JavaScript file by `base64` encoding the WebAssembly code. For production builds you can add `--disable_single_file` which will reduce total size by writing the WebAssembly code to a dedicated `.wasm` file which the generated JavaScript file will automatically load."*

| Build | Files to deploy | Server requirement |
|---|---|---|
| Default (prebuilt) | `opencv.js` only (Wasm inside as base64) | Serve `.js` as JavaScript. No `.wasm` MIME issue |
| `--disable_single_file` | `opencv.js` **+** `opencv_js.wasm` in the same folder | Serve `.wasm` as **`application/wasm`** (streaming compile rejects other MIME types, see [05](05-netlify-deployment.md)) |
| `--threads` / `--simd` | as above | Threads need `SharedArrayBuffer` → cross-origin isolation headers (COOP/COEP). **Not needed for MotionGuard** |

**Recommendation:** use the prebuilt single-file `opencv.js` (simplest, nothing can go wrong with MIME types). Optionally do a custom build later to shrink size by exporting only the ~15 functions in [01](01-cv-pipeline.md).

## 3. How OpenCV.js loads and initialises

The tutorial shows two signals that the runtime is ready:

```html
<script>
var Module = {
  // https://emscripten.org/docs/api_reference/module.html#Module.onRuntimeInitialized
  onRuntimeInitialized() { document.getElementById('status').innerHTML = 'OpenCV.js is ready.'; }
};
</script>
<script async src="opencv.js"></script>
```

and, because in 4.x `cv` may be a Promise:

> *"The promise-typed `cv` object should be unwrap with `await` operator."*
> `cv = (cv instanceof Promise) ? await cv : cv;`

**Verified 2026-12-03 (Chromium 158, official 4.13.0 file): this pattern does not work as written.** After the script loads, `cv instanceof Promise` is `false`; `cv` is the Emscripten Module with a `then` method (a *thenable*) and `cv.Mat` is still undefined, so the line skips the wait. `await cv` never settles, because the thenable resolves to itself. Wait with `Module.onRuntimeInitialized` (set before the script loads) or `new Promise(r => cv.then(() => r()))`. See `knowledge/opencv-expert/docs/loading-and-init.md`.

The build's UMD wrapper ([make_umd.py](https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/make_umd.py)) explicitly supports workers: `else if (typeof importScripts === 'function') { // Web worker  root.cv = factory(); }`, and the factory returns `cv(Module)`. So the same file works in a classic worker via `importScripts`.

Phases: **download** (several MB) → **decode base64 + compile Wasm** → **instantiate + run static constructors** → `onRuntimeInitialized`. The page should show a loading status throughout and only enable **Start** when the worker reports `ready`.

## 4. Why every `cv.Mat` must be deleted

From the tutorial:

> *"You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."* ([usage](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_usage/js_usage.markdown))
> *"Don't forget to delete cv.Mat when you don't want to use it any more."* ([basic ops](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_core/js_basic_ops/js_basic_ops.markdown))
> *"Remember to delete src and dst after when stop."* ([video](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_gui/js_video_display/js_video_display.markdown))
> *"The instance of cv.BackgroundSubtractorMOG2 should be deleted manually."* ([bg subtraction](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_video/js_bg_subtraction/js_bg_subtraction.markdown))

**Why:** a `cv.Mat` JS object is a small *handle*. The pixels live in the Wasm **linear memory** (Emscripten heap), which the JavaScript garbage collector cannot see. When the handle is garbage-collected the pixels are *not* freed ([Emscripten Embind memory management](https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management)). The 4.13.0 build links with `-s TOTAL_MEMORY=128MB -s WASM_MEM_MAX=1GB -s ALLOW_MEMORY_GROWTH=1` ([modules/js/CMakeLists.txt](https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt)): the heap starts at 128 MB and may grow to 1 GB. At 10 fps, leaking one 320×240×4 Mat per frame leaks ~3 MB/s, so the 1 GB ceiling is reached in roughly 5 minutes. Then allocation fails (an `abort`/out-of-memory error) and the worker dies.

**What needs `.delete()`:** `cv.Mat`, `cv.MatVector`, **every Mat returned by `matVector.get(i)`**, results of `clone()` / `roi()` / `cv.matFromImageData()` / `cv.Mat.zeros()` / `getStructuringElement()`, and algorithm objects (`BackgroundSubtractorMOG2`). `cv.Size`, `cv.Point`, `cv.Rect`, `cv.Scalar` are plain value objects and need no delete.

**Rules MotionGuard follows:**

1. **Allocate long-lived Mats once** (gray, blur, background, diff, mask, kernel, hierarchy) and reuse them every frame.
2. **Per-frame Mats in `try { … } finally { m.delete(); }`** so an exception cannot leak them.
3. **Free everything on Stop** (`freeMats()`), and guard with `mat.isDeleted()` to avoid double-delete errors.
4. In 4.13.0, `helpers.js` registers `Symbol.dispose` on `cv.Mat`, so environments that support explicit resource management can write `using m = new cv.Mat();` ([helpers.js](https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js)). `try/finally` is the portable option.
5. **Leak test:** watch the worker's memory in Chrome's Task Manager / DevTools over 5 minutes. It must plateau (see [06](06-troubleshooting.md)). A simple in-code check is a counter of live Mats: increment on create, decrement on delete, log every 100 frames. `cv.HEAPU8.length` (the Wasm heap size) **is** exposed in the official 4.13.0 build (verified); log it every N frames. Measured example: `knowledge/opencv-expert/examples/03-mat-cleanup/`.

## 5. Running the CV work in a Web Worker

From MDN [Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers):

* Workers run on a background thread. You *"can't directly manipulate the DOM from inside a worker"*, but you can use many APIs, including **IndexedDB**.
* Messages are *"copied or 'transferred' (moved), not shared."* Transferring an `ArrayBuffer` is *"a fast and efficient zero-copy operation"*. The sender's buffer is detached (`byteLength` becomes 0) ([Transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)). `ArrayBuffer` and `ImageBitmap` are transferable.
* `importScripts()` loads scripts **synchronously** in classic workers. If a script fails to load, `NETWORK_ERROR` is thrown and later code does not run.
* Runtime errors fire the worker's `error` event (an `ErrorEvent`). `worker.terminate()` stops it immediately.
* [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) is available in workers and has `convertToBlob()`.

Because `cv.imshow` and `cv.VideoCapture` need `document` ([helpers.js](https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js)), the split is:

| Main thread (UI) | Worker (`cv-worker.js`) |
|---|---|
| Buttons, status, camera on/off | `importScripts('../vendor/opencv-4.13.0/opencv.js', 'cv-pipeline.js')` |
| `<video>` → canvas → `ImageData` | `cv.matFromImageData` → pipeline → boxes |
| Draw boxes on an overlay `<canvas>` | Returns `{boxes, ratio, ms}` (tiny JSON) |
| Event logic + snapshot + IndexedDB | Owns and frees all Mats |

### Worker: `cv-worker.js` (classic worker)

```js
/* global cv, importScripts */
let resolveRuntime;
const runtimeReady = new Promise(r => (resolveRuntime = r));
var Module = {                                      // must exist BEFORE importScripts;
  onRuntimeInitialized() { resolveRuntime(); }      // the UMD factory calls cv(Module)
};
let ready = false;

try {
  importScripts('../vendor/opencv-4.13.0/opencv.js', 'cv-pipeline.js'); // relative to js/cv-worker.js
} catch (e) {
  postMessage({ type: 'fatal', stage: 'load', message: String(e) });
}

(async () => {
  try {
    if (!cv.Mat) await runtimeReady;   // never `await cv`: in 4.13.0 it is a self-resolving thenable and hangs
    ready = true;
    // getBuildInformation() is exported (core_bindings.cpp); its first lines name the version
    postMessage({ type: 'ready', build: cv.getBuildInformation().split('\n').slice(0, 3).join(' ') });
  } catch (e) {
    postMessage({ type: 'fatal', stage: 'init', message: String(e) });
  }
})();

self.onmessage = (e) => {
  const msg = e.data;
  if (!ready) return;
  try {
    switch (msg.type) {
      case 'start':  initMats(msg.width, msg.height); break;
      case 'frame': {
        const t0 = performance.now();
        const res = processFrame(msg.image, msg.settings);       // from 01-cv-pipeline.md
        postMessage({ type: 'result', ...res, ms: performance.now() - t0, t: msg.t });
        break;
      }
      case 'stop':   freeMats(); postMessage({ type: 'stopped' }); break;
    }
  } catch (err) {
    // OpenCV C++ exceptions arrive as numbers (pointers); turn them into text if possible
    const text = typeof err === 'number' && cv.exceptionFromPtr ? cv.exceptionFromPtr(err).msg : String(err);
    postMessage({ type: 'error', message: text });
  }
};
```

### Main thread: create, watchdog and restart

```js
let worker, lastReply = 0;

function createWorker() {
  worker = new Worker('js/cv-worker.js');              // same-origin, classic
  worker.onmessage = onWorkerMessage;
  worker.onerror = (ev) => showError(`Worker error: ${ev.message} (${ev.filename}:${ev.lineno})`);
  worker.onmessageerror = () => showError('Could not deserialise a worker message.');
}

// Watchdog: if a frame has been in flight too long, assume the worker hung.
setInterval(() => {
  if (inFlight && performance.now() - lastReply > 5000) {
    worker.terminate();                                // frees the whole Wasm heap too
    inFlight = false;
    showStatus('Detector restarted after a stall.');
    createWorker();                                    // re-loads OpenCV.js (cached by browser)
  }
}, 1000);
```

**Why a worker:** on a laptop, the pipeline at 320×240 takes a few ms to a few tens of ms per frame. On the main thread that blocks clicks, scrolling and the Stop button. In a worker, the UI stays responsive even if processing is slow. With back-pressure the detector just processes fewer frames per second.

**Module worker alternative:** `new Worker(url, { type: 'module' })` cannot use `importScripts`. opencv.js is a UMD/global script, so a **classic** worker is the simplest correct choice.

## Sources

* WebAssembly: https://webassembly.org/ · Security: https://webassembly.org/docs/security/
* OpenCV.js intro / usage / setup (sources at 4.13.0): https://github.com/opencv/opencv/tree/4.13.0/doc/js_tutorials/js_setup
* UMD wrapper: https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/make_umd.py
* Helpers: https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js
* Emscripten Embind memory management: https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
* MDN, Web Workers API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API · Using Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
* MDN, Transferable objects: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
* MDN, OffscreenCanvas: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
