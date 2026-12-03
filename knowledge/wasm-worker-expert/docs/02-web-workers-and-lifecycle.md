# 02 · Web Workers and the worker lifecycle

## 1. Facts (Sourced: MDN)

- `new Worker(url, { type })`: `type` is `"classic"` (default) or `"module"`. A script served with the wrong MIME type fails; serve JS as `text/javascript`.
- **Classic** workers can use `importScripts()`. **Module** workers cannot; they use `import`.
  - **Design choice:** `cv-worker.js` is a **classic** worker, because opencv.js is a UMD script loaded with `importScripts`.
- Workers have no DOM access. They do have `OffscreenCanvas`, `ImageData`, `createImageBitmap`, `fetch`, timers and IndexedDB.
- Events on the `Worker` object:
  - `message`: data from `postMessage`;
  - `messageerror`: a message arrived but could not be deserialized;
  - `error`: an uncaught exception in the worker, or a failed script load.
- `worker.terminate()` "immediately terminates the Worker. This does not offer the worker an opportunity to finish its operations; it is stopped at once." The worker's whole Wasm heap goes with it (**Observed** in example 03).
- A worker can stop itself with `self.close()`.

## 2. MotionGuard lifecycle (Design choice; tested in `examples/02-detector-wrapper`)

```
idle ──Start──► creating ──ready──► running ──Stop──► stopping ──► idle
                   │ fatal/timeout      │ no reply in watchdogMs
                   ▼                    ▼
                 error            terminate() → creating (restarts++)
```

1. **Create once per Start.** Keep the worker alive while the camera runs. Loading costs ≈0.5 s of CPU plus 128 MB of heap.
2. **One frame in flight.** `sendFrame` returns `false` while a reply is pending: skip the frame, never queue it. This bounds latency and memory.
3. **Every request gets exactly one reply** (`result` or `error`). The worker wraps its handler in try/catch/finally.
4. **Watchdog.** If a frame is unanswered after `watchdogMs` (5000 in MotionGuard), the worker is assumed hung (infinite loop, runaway Wasm):
   - `terminate()`;
   - create a new worker;
   - emit `restarted`;
   - after 3 restarts in a short window, give up and show an error.
   **Observed:** a deliberately spinning worker was replaced after 2022 ms with `watchdogMs: 2000`, and the new worker processed a frame correctly.
5. **Stop:** send `stop` so the worker frees its long-lived Mats, then `terminate()`. Terminating alone also frees the heap; the explicit stop keeps the Mat counter honest in tests.
6. **Page hide/unload:** stop the camera and terminate the worker on `pagehide`.

## 3. Errors to surface (Design choice)

| Source | Main-thread handler | User-facing meaning |
|---|---|---|
| `importScripts` 404 / CSP | worker posts `fatal` stage `load` | "Motion engine failed to load" |
| C++ exception in OpenCV | worker catches; numeric errors decoded with `cv.exceptionFromPtr(e).msg` | per-frame `error`; keep running |
| uncaught worker error | `worker.onerror` | fatal |
| undeserializable message | `worker.onmessageerror` | fatal (programming bug) |
| no reply | watchdog | restart |

- **Sourced (`modules/js/src/core_bindings.cpp`):** `exceptionFromPtr` is bound with Embind (`function("exceptionFromPtr", …)`) and returns the `cv::Exception`.
- **Observed (2026-12-03, Chromium 158, official 4.13.0):**
  - `typeof cv.exceptionFromPtr === 'function'`;
  - `cv.add` on a 2×2 and a 3×3 Mat threw a **number**;
  - `cv.exceptionFromPtr(e).msg` gave `OpenCV(4.13.0) …arithm.cpp:665: error: (-209:Sizes of input arguments do not match) …`.
  So always decode numeric errors before showing or logging them.

## Sources
- MDN Using Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN `Worker()` constructor: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- MDN `Worker.terminate()`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate
- MDN `messageerror` event: https://developer.mozilla.org/en-US/docs/Web/API/Worker/messageerror_event
- MDN `DedicatedWorkerGlobalScope.postMessage()`: https://developer.mozilla.org/en-US/docs/Web/API/DedicatedWorkerGlobalScope/postMessage
- MDN `pagehide` event: https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event
- OpenCV.js Embind bindings (`exceptionFromPtr`): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/core_bindings.cpp
