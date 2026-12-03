---
name: worker-protocol
description: "The message contract (v1.1, as built) between MotionGuard's main thread and the OpenCV Web Worker, plus the detector.js API, with back-pressure, transfer, error-code and watchdog rules. Use when writing or testing cv-worker.js, detector.js, app.js frame submission, or the overlay that draws results."
user-invocable: false
---

# Main ↔ worker protocol v1.1 (SK-05)

Source: `public/js/cv-worker.js`, `public/js/detector.js` (as built, tested in T-103/T-202c), `knowledge/orchestrator/build-brief.md` Contract B, `docs/expert-roster.md` §5.1, `docs/03-opencv-wasm-workers.md` §5.
Owner: **wasm-worker-expert (Wren)**. Changes are proposed in a HANDOFF and approved by the **orchestrator** before anyone codes against them. v1.1 only adds fields to v1 (decision log 2026-12-03).

## Messages

| Direction | `type` | Payload |
|---|---|---|
| main → worker | `start` | `{ width, height, settings }` (integers 16..4096, else `error` code `bad-start`) |
| main → worker | `frame` | `{ image: ImageData, settings, t }` (transfer `[image.data.buffer]`) |
| main → worker | `stop` | n/a |
| main → worker | `debug` | n/a |
| worker → main | `ready` | `{ build, version, heapMB, loadMs }` (once per worker; `restarted` is added by detector.js) |
| worker → main | `fatal` | `{ stage: 'load' \| 'init', message }` (detector.js also reports stage `'worker'` and `'watchdog'`) |
| worker → main | `result` | `{ boxes: [{x,y,w,h}], ratio, ms, t, warmup }` (boxes in **processing-size** pixels, max 20; `ms` = worker time; `warmup:true` while the background is seeded) |
| worker → main | `error` | `{ message, code, t? }` (`t` present when it answers a frame) |
| worker → main | `stopped` | n/a |
| worker → main | `debug` | `{ liveMats, heapMB, ready }` (`heapMB` from `cv.HEAPU8.length`; before ready: `liveMats:0, heapMB:0, ready:false`) |

`settings` = `{ method: 'diff' | 'mog2', threshold: 5..100, minAreaRatio: 0.0005..0.1, blurSize: odd 3..31, alpha: 0.01..1, dilateIterations: 0..5, roi: null | {x,y,w,h} (normalized 0..1 of the frame) }`.
Pipeline defaults (adopted 2026-12-03): `blurSize 11, alpha 0.05, dilateIterations 2, threshold 25, minAreaRatio 0.005`. With `roi` set, `ratio` and `minAreaRatio` are relative to the zone; boxes stay in full-frame processing pixels.

### `error.code` values

| code | Meaning |
|---|---|
| `not-ready` | frame arrived before `ready` (answered, not dropped) |
| `not-started` | frame arrived before `start` or after `stop` |
| `fatal` | frame arrived after a fatal load error |
| `bad-frame` | frame has no usable ImageData |
| `pipeline` | `processFrame` threw (message decoded from OpenCV exception pointers) |
| `aborted` | Wasm runtime died (abort / out of memory); detector.js replaces the worker |
| `start-failed` | `initMats` threw on `start`; the next frame retries (lazy re-init) |
| `bad-start` | invalid `width`/`height` |
| `stop-failed`, `bad-message`, `uncaught` | other non-frame problems |

detector.js adds `worker-error`, `messageerror`, `send-failed` for its own failures.

## Rules

1. **One frame in flight.** Main thread sets in-flight on send and clears it on `result` **or** `error` (matched by `t`). Never queue frames.
2. **Transfer, don't copy:** `worker.postMessage(msg, [img.data.buffer])`. After transfer the sender's buffer is detached (byteLength 0). Build a fresh `ImageData` each frame; detector.js transfers only when `submit()` returns `true`.
3. **The worker always replies** to every `frame` with exactly one `result` or `error`, even when an exception occurs **and for frames that arrive before `ready`/`start` or after a fatal load error** (answered with an `error` code, not dropped).
4. Start is enabled only after `ready`. Wait for OpenCV with `Module.onRuntimeInitialized`, never `await cv` (it is a self-resolving thenable and hangs). OpenCV is loaded **once per worker**; a restart creates a new worker.
5. **Watchdog:** a frame in flight > 5000 ms → `worker.terminate()`, new worker, state `restarting`, status message to the UI. At most 3 automatic restarts per minute, then state `failed` + `onFatal`. `restart()` resets the budget.
6. Only structured-cloneable plain data crosses the boundary. Never Mats, functions or DOM nodes (`DataCloneError`).
7. Scale boxes from processing size to display size on the main thread when drawing the overlay.
8. Skip `warmup:true` results for event logic.

## `public/js/detector.js` API (ES module)

```js
import { createDetector } from './detector.js';
const det = createDetector({ workerUrl, onReady, onResult, onError, onFatal, onStatus });
det.start(width, height, settings);
const accepted = det.submit(imageData, settings); // false if busy / not running; buffer transferred only when true
det.stop(); await det.requestStats(); det.restart(); det.destroy();
det.state; det.busy; det.metrics; // {fps, avgMs, dropped, restarts}
```

- `state` ∈ `'loading' | 'ready' | 'running' | 'restarting' | 'failed' | 'destroyed'`.
- `onReady({build, version, heapMB, loadMs, restarted})` fires again after each restart. `onError({message, code, t?})` is non-fatal. `onFatal({stage, message})` leaves state `failed` ("Try again" → `restart()`). `onStatus(s, detail)`: `ready|running|stopped|restarting|restarted|failed`.
- `requestStats()` → `Promise<{liveMats, heapMB}>`; rejects when not ready or after a 2 s timeout, so catch it.
- A **session counter** (+1 on every `start()`, `stop()` and restart) makes detector.js drop a result that belongs to an earlier session, so stale results never reach the UI after stop+start.
- During `restarting` keep the camera on; detection resumes by itself (do not call `start`). Call `det.destroy()` on `pagehide`.
