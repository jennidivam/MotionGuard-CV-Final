# 03 · Memory check: live-Mat counter, clean vs leaky

**Purpose:** prove a pipeline frees every OpenCV.js object, and show what a leak looks like.

The worker wraps every allocation in `track()` and every delete in `free()`, counting live objects. It runs a real mini motion pipeline (gray → blur → absdiff → threshold → dilate → findContours → contourArea) over synthetic 320×240 frames with a moving white square, in Start/Stop cycles. The leaky variant "forgets" two deletes (the per-frame `src` Mat and each `contours.get(i)` Mat). Wasm heap size comes from `cv.HEAPU8.length` (exported by the official 4.13.0 build).

**Files:** `index.html`, `main.js` (runs each variant in its own worker, then `terminate()`s it), `worker.js`. Add the official `opencv.js` to this folder.

**Run:** `python3 -m http.server 8080` here → `http://localhost:8080` (≈5 s).

**Test status (observed 2026-12-03, headless Chromium 158.0.8127.36; run twice with identical counts, the second after the readiness fix below):**

| Variant | Frames | Live objects during run | Live after Stop | Wasm heap |
|---|---|---|---|---|
| clean, cycle 1–3 | 200 each | 7 (the long-lived Mats) | **0** every cycle | 128 MB → 128 MB |
| leaky | 600 | 1805 | **1798** | 128 MB → **256 MB** |

Also observed: 398 boxes over 200 frames (1198 over 600 in the leaky run), i.e. 2 per frame. With previous-frame differencing a moving solid square produces two blobs, its leading and trailing edges. Its interior is unchanged between frames (see [`docs/01-cv-pipeline.md`](../../../../docs/01-cv-pipeline.md), "ghost edges").

**Lesson:** the JS garbage collector never freed the leaked Mats; the heap doubled and (per Emscripten) never shrinks. Only `delete()` or terminating the worker returns the memory.

**Readiness:** the worker waits for `Module.onRuntimeInitialized` and never `await cv` (see `../../docs/01-loading-opencv-js.md`, pitfall).
