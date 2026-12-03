---
name: opencv-mat-hygiene
description: "Rules for allocating and deleting OpenCV.js cv.Mat, cv.MatVector and algorithm objects so the Wasm heap never leaks. Use when writing, reviewing or testing any OpenCV.js code in MotionGuard."
user-invocable: false
---

# OpenCV.js memory hygiene (SK-04)

Source: `docs/03-opencv-wasm-workers.md` §4, `docs/01-cv-pipeline.md` §3.

## Why

A `cv.Mat` is a JS handle; its pixels live in Emscripten's Wasm heap, which the JS garbage collector does not free. *"You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap"* (OpenCV.js usage tutorial). The 4.13.0 build starts at 128 MB and caps at 1 GB (`modules/js/CMakeLists.txt`). Leaking one 320×240 RGBA Mat per frame at 10 fps exhausts it in about 5 minutes.

## Must `.delete()`

`cv.Mat`, `cv.MatVector`, **every `matVector.get(i)` result**, `clone()`, `roi()`, `cv.matFromImageData()`, `cv.Mat.zeros/ones/eye()`, `cv.getStructuringElement()`, `cv.BackgroundSubtractorMOG2` instances.
No delete needed: `cv.Size`, `cv.Point`, `cv.Rect`, `cv.Scalar` (value objects).

## Rules

1. **Long-lived Mats are allocated once** in `initMats()` (gray, blur, background/prev, diff, mask, kernel, hierarchy) and reused every frame.
2. **Per-frame objects in `try { … } finally { x.delete(); }`.** Contour loop: `const c = contours.get(i); try { … } finally { c.delete(); }`.
3. **`freeMats()` on stop** frees every long-lived object, guarded by `if (m && !m.isDeleted()) m.delete()`. Then set references to `null`.
4. Never send a `cv.Mat` through `postMessage`. Send plain objects (`{boxes, ratio}`).
5. Never recreate MOG2 or the kernel per frame.
6. `clone()` is a deep copy only after the runtime is initialised (4.13.0 `helpers.js` replaces Emscripten's shallow `clone`). Always wait for `cv` to be ready.
7. Debug builds keep a live-object counter (increment on create, decrement on delete) and report it in a `debug` message. It must stay constant across frames and across Start/Stop cycles.

## Review checklist

- [ ] Every `new cv.Mat`, `new cv.MatVector`, `.get(`, `.clone(`, `matFromImageData(`, `getStructuringElement(` has a matching delete on every path, including exceptions.
- [ ] Nothing allocated inside the per-frame path that could be allocated once.
- [ ] `freeMats()` covers every long-lived object.
