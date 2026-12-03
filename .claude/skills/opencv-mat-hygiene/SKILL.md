---
name: opencv-mat-hygiene
description: "Rules for allocating and deleting OpenCV.js cv.Mat, cv.MatVector and algorithm objects so the Wasm heap never leaks. Use when writing, reviewing or testing any OpenCV.js code in MotionGuard."
user-invocable: false
---

# OpenCV.js memory hygiene (SK-04)

Source: `docs/03-opencv-wasm-workers.md` §4, `docs/01-cv-pipeline.md` §3, `public/js/cv-pipeline.js` (as built, T-102/T-202b), `knowledge/opencv-expert/tuning-notes.md`.

## Why

A `cv.Mat` is a JS handle; its pixels live in Emscripten's Wasm heap, which the JS garbage collector does not free. *"You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap"* (OpenCV.js usage tutorial). The 4.13.0 build starts at 128 MB and caps at 1 GB (`modules/js/CMakeLists.txt`). Leaking one 320×240 RGBA Mat per frame at 10 fps exhausts it in about 5 minutes.

## Must `.delete()`

`cv.Mat`, `cv.MatVector`, **every `matVector.get(i)` result**, `clone()`, `roi()`, `cv.matFromImageData()`, `cv.Mat.zeros/ones/eye()`, `cv.getStructuringElement()`, `cv.BackgroundSubtractorMOG2` instances.
No delete needed: `cv.Size`, `cv.Point`, `cv.Rect`, `cv.Scalar` (value objects).

## Rules

1. **Long-lived objects are allocated once** in `initMats(width, height)` and reused every frame: 13 objects while running (`src, gray, blur, blurF, bgF, diffF, mask, roiMask, rgb, fg, hierarchy, kernel, mog2`). `pipelineStats()` → `{ liveMats, frameMats }` must show `liveMats` 13 while running and 0 after `freeMats()`.
2. **Per-frame objects in `try { … } finally { x.delete(); }`.** Contour loop: `const c = contours.get(i); try { … } finally { c.delete(); }`. Each per-frame object is counted in `frameMats`, which must be 0 between frames (also after an injected throw).
3. **`freeMats()` on stop** frees every long-lived object, guarded by `if (m && !m.isDeleted()) m.delete()`. Then set references to `null`.
4. Never send a `cv.Mat` through `postMessage`. Send plain objects (`{boxes, ratio}`).
5. Never recreate MOG2 or the kernel per frame. A background reset recreates the MOG2 object **only if it was fed** (`mogFrames > 0`); in `diff` mode a reset must not churn MOG2.
   The `diff` background is a **float** Mat (`bgF`, `addWeighted` running average with `alpha`), not 8-bit: 8-bit rounding would leave small light changes behind as permanent motion.
6. `clone()` is a deep copy only after the runtime is initialised (4.13.0 `helpers.js` replaces Emscripten's shallow `clone`). Always wait for `cv` to be ready.
7. The pipeline keeps the live-object counters; the worker reports them in a `debug` message (`{liveMats, heapMB, ready}`, see `worker-protocol`). `liveMats` must stay constant (13) across frames, method/size/roi changes and Start/Stop cycles. A 500-frame soak showed heap flat at 128 MB.
8. `processFrame` before `initMats` (or after `freeMats`, or on a new frame size) initialises itself; that frame is a warm-up frame. The worker relies on this lazy re-init. `freeMats()` is idempotent.
9. MOG2 mode: 15 warm-up frames; `threshold`, `blurSize` and `alpha` are ignored (the binding exposes only the constructor and `apply`). Changing `method` or frame size resets the background model.

## Review checklist

- [ ] Every `new cv.Mat`, `new cv.MatVector`, `.get(`, `.clone(`, `matFromImageData(`, `getStructuringElement(` has a matching delete on every path, including exceptions.
- [ ] Nothing allocated inside the per-frame path that could be allocated once.
- [ ] `freeMats()` covers every long-lived object.
