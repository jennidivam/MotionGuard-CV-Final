# cv.Mat cleanup (Wasm memory)

**Sources**
- Tutorial: "remember to delete" in https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_core/js_basic_ops/js_basic_ops.markdown and https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_usage/js_usage.markdown (`mat.delete()`)
- MOG2 note "should be deleted manually": https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_video/js_bg_subtraction/js_bg_subtraction.markdown
- Embind memory management (why JS GC can't free C++ objects): https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
- Team rule: `.claude/skills/opencv-mat-hygiene/SKILL.md`

## Why
`cv.Mat` is a JS handle to C++ memory inside the WebAssembly heap. JavaScript's garbage collector does not free it. Undeleted Mats grow the heap; WebAssembly memory never shrinks; eventually allocation fails (`Cannot enlarge memory` / abort) and the worker dies.

## What must be deleted (Sourced / observed)
| Object | delete? |
|---|---|
| `new cv.Mat(...)`, `cv.matFromImageData`, `cv.imread`, `mat.clone()`, `mat.roi()` | **yes** |
| `new cv.MatVector()` **and** each `matVector.get(i)` result | **yes** (get returns a new Mat) |
| `cv.getStructuringElement(...)` kernel | **yes** (it is a Mat) |
| `new cv.BackgroundSubtractorMOG2(...)` and other algorithm objects | **yes** |
| `cv.Size`, `cv.Point`, `cv.Scalar`, `cv.Rect`, results of `boundingRect`/`minAreaRect` | no (plain JS values) |

## Patterns
- **Allocate long-lived Mats once** (gray, blur, bg, diff, mask, kernel, hierarchy, the MOG2 object) and reuse them as outputs; delete them in one `free()`. OpenCV reallocates an output Mat only when size/type changes.
- **Per-frame Mats in `try … finally`**, so an exception doesn't leak.
- `mat.isDeleted()` guards double deletes in `free()`.
- 4.13.0 also adds `Symbol.dispose` to Mats (`using m = new cv.Mat()` where the browser supports explicit resource management). **Verify** browser support before relying on it; `try/finally` works everywhere.

## Measured (example 03, 2026-12-03, Chromium 158, 640×480 frames)
| Run | Frames | Heap before → after |
|---|---|---|
| correct (src, contours, `get(i)` deleted) | 300 | 128 MB → 128 MB (+0) |
| leaky (no `src.delete()`, no `get(i).delete()`) | 150 | 128 MB → 256 MB (+128) |
Run the correct version first: once the heap has grown it stays large, which would hide a later measurement.

## How to check in the app
- `cv.HEAPU8.length` before/after N frames (the worker can report it in a `stats` message).
- DevTools → Memory → the WebAssembly memory size; Performance monitor for JS heap. See `devtools-debugging` skill.
- Example: [`../examples/03-mat-cleanup/`](../examples/03-mat-cleanup/)
