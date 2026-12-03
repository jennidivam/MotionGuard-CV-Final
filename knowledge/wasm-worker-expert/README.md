# WebAssembly & Web Worker knowledge (Wren · `wasm-worker-expert`)

Read this folder **before answering**. Prefer these notes over memory. Every claim is labelled **Sourced** (official link), **Observed** (we ran it; date and browser given), **Design choice** or **Verify**.

## Reference notes (`docs/`)

| Note | Covers |
|---|---|
| [01-loading-opencv-js.md](docs/01-loading-opencv-js.md) | Official 4.13.0 file (URL, size, sha256, single-file build); UMD/`Module` load order; **never `await cv`** (thenable pitfall); safe `cvReady()`; load timings |
| [02-web-workers-and-lifecycle.md](docs/02-web-workers-and-lifecycle.md) | Classic vs module workers, worker events, lifecycle state machine, one-frame-in-flight, watchdog/terminate/restart, error decoding with `cv.exceptionFromPtr` |
| [03-transferring-image-data.md](docs/03-transferring-image-data.md) | `postMessage` transfer lists, `ImageData`, `OffscreenCanvas`, `ImageBitmap`, the 320×240 frame path, detached buffers |
| [04-memory-management.md](docs/04-memory-management.md) | 128 MB → 1 GB growable heap, no shrink, `delete()` rules, live-object counter, DevTools memory procedure |
| [05-webassembly-security-and-csp.md](docs/05-webassembly-security-and-csp.md) | Wasm sandbox model; `'wasm-unsafe-eval'` vs `'unsafe-eval'`; **observed: opencv.js 4.13.0 needs `'unsafe-eval'`**; MIME types |

## Tested examples (`examples/`)

Bring your own official `opencv.js` and serve over `http://localhost`. See [examples/README.md](examples/README.md).

| Example | Shows | Test status |
|---|---|---|
| [01-load-opencv-worker](examples/01-load-opencv-worker/) | Robust loader: `ready` or `fatal` + stage, never a silent hang | Passed: ready / 404 / strict-CSP |
| [02-detector-wrapper](examples/02-detector-wrapper/) | Transfer, back-pressure, watchdog restart (`detector.js`) | Passed |
| [03-memory-check](examples/03-memory-check/) | Live-Mat counter, clean vs leaky, heap growth | Passed |

## Key findings to carry into the build

1. **CSP:** `script-src 'self' 'wasm-unsafe-eval'` blocks opencv.js 4.13.0 (`EvalError` from Embind's `new Function`). It needs `'unsafe-eval'`. This is an orchestrator decision; see docs/05.
2. **Readiness:** wait for `Module.onRuntimeInitialized` (define `Module` before `importScripts`). `await cv` never settles.
3. **Memory:** the heap starts at 128 MB, grows in steps and never shrinks. Leaks show as a 128 → 256 MB jump. `terminate()` frees everything.

## Project docs and other links
- [`../../docs/03-opencv-wasm-workers.md`](../../docs/03-opencv-wasm-workers.md): loading, single-file vs .wasm, memory, worker design
- [`../../docs/06-troubleshooting.md`](../../docs/06-troubleshooting.md) §2, §3, §5: load failures, hung workers, leaks
- MDN Using Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN Transferable objects: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- WebAssembly security model: https://webassembly.org/docs/security/
- Still to record here during the build: `opencv-vendor.md` (download URL, SHA-256, size: values in docs/01), `perf-and-memory.md` (soak results on the real app)

**Not available from this environment:** emscripten.org (blocked by the network policy). Emscripten links are given as references only and were not re-read.
