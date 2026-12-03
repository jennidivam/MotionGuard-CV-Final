# wasm-worker-expert examples

All three run in a browser from a local static server. None of them ship `opencv.js`: place the **official** OpenCV.js 4.13.0 file next to each example's `index.html` (download steps in [`../docs/01-loading-opencv-js.md`](../docs/01-loading-opencv-js.md)).

```bash
cd knowledge/wasm-worker-expert/examples/01-load-opencv-worker
cp /path/to/opencv.js .            # official 4.13.0 build, 10,964,323 bytes
python3 -m http.server 8080        # then open http://localhost:8080
```

| Example | Shows | Test status |
|---|---|---|
| [01-load-opencv-worker](01-load-opencv-worker/) | Robust worker loading: `ready` / `fatal` with stage, build version, heap size | Tested: ready, 404 and strict-CSP cases |
| [02-detector-wrapper](02-detector-wrapper/) | One frame in flight, transferred `ImageData` buffer, watchdog terminate + recreate | Tested |
| [03-memory-check](03-memory-check/) | Live-Mat counter over Start/Stop cycles; clean vs deliberately leaky pipeline; Wasm heap size | Tested |

Tests ran on 2026-12-03 in headless Chromium 158.0.8127.36 (Playwright 1.63.0) against a local `http.server`. Each page sets `window.__result` / `window.__done` so a test runner can read the outcome. Those two lines are the only test hooks.
