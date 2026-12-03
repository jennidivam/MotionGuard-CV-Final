---
name: worker-protocol
description: "The frozen message contract between MotionGuard's main thread and the OpenCV Web Worker, with back-pressure, transfer and watchdog rules. Use when writing or testing cv-worker.js, detector.js, webcam.js frame grabbing, or the overlay that draws results."
user-invocable: false
---

# Main ↔ worker protocol (SK-05)

Source: `docs/expert-roster.md` §5.1, `docs/03-opencv-wasm-workers.md` §5, `docs/02-webcam-capture.md` §4.
Owner: **wasm-worker-expert (Wren)**. Changes are proposed in a HANDOFF and approved by the **orchestrator** before anyone codes against them.

## Messages

| Direction | `type` | Payload |
|---|---|---|
| main → worker | `start` | `{ width, height, settings }` |
| main → worker | `frame` | `{ image: ImageData, settings, t }` (transfer `[image.data.buffer]`) |
| main → worker | `stop` | n/a |
| worker → main | `ready` | `{ build }` |
| worker → main | `fatal` | `{ stage: 'load' \| 'init', message }` |
| worker → main | `result` | `{ boxes: [{x,y,w,h}], ratio, ms, t }` (box coordinates in **processing-size** pixels) |
| worker → main | `error` | `{ message }` (sent **instead of** `result` when a frame fails) |
| worker → main | `stopped` | n/a |
| worker → main | `debug` | `{ liveMats }` |

`settings` = `{ threshold, minAreaRatio, blurSize, alpha, method: 'diff' | 'mog2' }`.

## Rules

1. **One frame in flight.** Main thread sets `inFlight = true` on send and clears it on `result` **or** `error`. Never queue frames.
2. **Transfer, don't copy:** `worker.postMessage(msg, [img.data.buffer])`. After transfer the sender's buffer is detached (byteLength 0). Build a fresh `ImageData` each frame.
3. **The worker always replies** to every `frame` with exactly one `result` or `error`, even when an exception occurs.
4. Frames sent before `ready` are dropped by the worker. The main thread enables Start only after `ready`.
5. **Watchdog:** if a frame is in flight for > 5000 ms, `worker.terminate()`, reset `inFlight`, recreate the worker, show a status message.
6. Only structured-cloneable plain data crosses the boundary. Never Mats, functions or DOM nodes (`DataCloneError`).
7. Scale boxes from processing size to display size on the main thread when drawing the overlay.
