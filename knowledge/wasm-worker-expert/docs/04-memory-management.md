# 04 · Wasm memory management and leak checks

## 1. How the OpenCV.js heap works

- **Sourced (OpenCV `modules/js/CMakeLists.txt`):** link flags `-s TOTAL_MEMORY=128MB -s WASM_MEM_MAX=1GB -s ALLOW_MEMORY_GROWTH=1`.
  - The heap starts at 128 MB and may grow to 1 GB.
  - **Observed:** `cv.HEAPU8.length / 2**20 === 128` right after load.
- **Sourced (MDN `WebAssembly.Memory`):**
  - Memory is measured in pages of 64 KiB.
  - `grow()` "Detaches the previous buffer". Any saved typed-array view of the heap becomes unusable after growth.
  - There is no `shrink`.
- **Sourced (OpenCV.js usage tutorial):** Mats live in the Wasm heap, and the JS garbage collector does not free them. Call `mat.delete()`.
- **Observed (example 03):** a leak of 3 objects per frame pushed the heap from **128 MB to 256 MB** in 600 frames. It stayed at 256 MB, and the leaked objects were never reclaimed by GC.
  - Only `delete()` or **`worker.terminate()`** returns the memory. Terminating discards the worker's whole heap.

## 2. Rules (Design choice; full list in the `opencv-mat-hygiene` skill)

1. **Allocate long-lived Mats once per Start** (gray, blur, prev, diff, mask, hierarchy, kernel). Delete them on Stop.
2. **Per-frame objects in `try … finally`:** `src` from `matFromImageData` and `MatVector`s.
3. **`matVector.get(i)` returns a new Mat**: delete each one.
4. **Sourced (`modules/js/src/helpers.js`):** `cv.Point`, `cv.Size`, `cv.Rect`, `cv.RotatedRect` and `cv.Scalar` are plain JS functions/objects. They live outside the Wasm heap and need no `delete()`. **Verify** any other type by checking for a `.delete` method.
5. Algorithm objects (e.g. `new cv.BackgroundSubtractorMOG2(...)`) need `.delete()` on Stop.
6. Make `free(m)` idempotent: `if (m && !m.isDeleted()) m.delete()`.

## 3. Test technique: live-object counter (tested in `examples/03-memory-check`)

```js
let live = 0;
const track = (m) => { live++; return m; };
const free  = (m) => { if (m && !m.isDeleted()) { m.delete(); live--; } };
// wrap every allocation in track(), every delete in free(); after Stop, assert live === 0
```

| Observed (Chromium 158, 2026-12-03) | live during run | live after Stop | heap |
|---|---|---|---|
| clean, 3 Start/Stop cycles × 200 frames | 7 | **0** | 128 → 128 MB |
| leaky, 600 frames | 1805 | **1798** | 128 → **256 MB** |

QA gate (**Design choice**):
- `live === 0` after every Stop;
- `cv.HEAPU8.length` unchanged across 10 Start/Stop cycles;
- the heap plateaus during a 10-minute soak.

## 4. DevTools procedure (Sourced: Chrome DevTools "Fix memory problems")

1. **Task Manager** (Shift+Esc, enable "JavaScript memory"). Watch the **dedicated worker** row's Memory footprint during a soak; it should plateau. The Wasm heap lives in a single `ArrayBuffer`, so it shows as large step jumps (128 → 256 MB), not a slope.
2. **Memory panel → Heap snapshot**, with the worker selected in the JS context dropdown. Compare snapshots before and after N frames. Growing counts of Embind `Mat` wrapper objects point to a leak.
3. **Performance panel** with Memory checked, for a timeline of JS heap and GC.

- **Verify:** whether `performance.measureUserAgentSpecificMemory()` is usable here. It requires cross-origin isolation, which MotionGuard does not set, so it is probably unavailable. Use `cv.HEAPU8.length` from the worker instead.

## Sources
- OpenCV Emscripten flags: https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt
- OpenCV.js usage tutorial (Mat.delete): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- MDN `WebAssembly.Memory`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
- MDN `Worker.terminate()`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate
- OpenCV.js helpers (JS value types): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js
- Embind memory management (reference only; blocked here): https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
- Chrome DevTools, Fix memory problems: https://developer.chrome.com/docs/devtools/memory-problems
- Chrome DevTools, Heap snapshots: https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots
- Emscripten memory settings (reference only; emscripten.org was blocked from this environment): https://emscripten.org/docs/tools_reference/settings_reference.html
