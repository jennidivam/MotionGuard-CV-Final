# Example: overlay boxes on a video with `object-fit: contain`

**Purpose:** draw motion boxes, which the worker reports in processing pixels (e.g. 320×240), at the right place over a `<video>` that is letterboxed or pillarboxed, sharply on HiDPI screens. Background: [`../../docs/overlay-canvas-over-video.md`](../../docs/overlay-canvas-over-video.md).

**Files**
- `overlay.js`: ES module with `containRect`, `mapBox`, `fitCanvas`, `drawBoxes`.
- `test.html`: self-checking page. It feeds a 640×480 `canvas.captureStream()` into a 600×300 `<video>` (pillarboxed), draws one box at devicePixelRatio 2, and checks the maths and the pixels.

**How to use it in MotionGuard**
1. Markup: `<div class="stage"><video></video><canvas class="overlay"></canvas></div>`, with the CSS from `test.html`.
2. On `loadedmetadata` and on every `ResizeObserver` callback: `ctx = fitCanvas(canvas, video.clientWidth, video.clientHeight)`.
3. On each worker `result`: `drawBoxes(ctx, video, msg.boxes, msg.frameSize)`. On Stop: `ctx.clearRect(...)`.

**Run it:** serve `knowledge/` over http (e.g. `python3 -m http.server 8103` from `knowledge/`) and open `ui-designer/examples/overlay-object-fit/test.html`. `window.__result` holds the checks.

**Test status:** Tested 2026-12-03 in headless Chromium (Playwright 1.63.0, chromium-1243 build): 9/9 checks passed.
- `containRect(600,300,640,480)` gave `{x:100, y:0, w:400, h:300, scale:0.625}`.
- The letterbox case gave `y:75`.
- The box `{160,120,32,24}` at 320×240 mapped to `{x:300, y:150, w:40, h:30}`.
- The canvas backing store was 1200×600.
- The pixel on the box edge read `[255,212,0,255]`; the box interior and the pillarbox read transparent.
- Not tested: `object-fit: cover`, a real camera, live resizing.
