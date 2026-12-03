# 02 · Detector wrapper: transfer, back-pressure, watchdog

**Purpose:** the main-thread pattern for MotionGuard's `detector.js` (worker-protocol skill).

- `Detector.sendFrame(imageData)` returns `false` while a frame is in flight (**one frame in flight**, never a queue).
- The frame is posted with `[imageData.data.buffer]` in the **transfer list**, so afterwards `imageData.data.byteLength === 0` on the main thread (buffer detached, zero-copy).
- The worker always answers with `result` or `error`, which clears `inFlight`.
- **Watchdog:** a frame unanswered for `watchdogMs` → `worker.terminate()` → new worker → `restarted` event. `simulateHang()` sends a test message that makes the worker spin forever.

**Files:** `index.html`, `demo.js` (self-test), `detector.js` (reusable ES module), `worker.js` (classic worker: grayscale + `countNonZero` stand-in pipeline). Add the official `opencv.js` to this folder.

**Run:** `python3 -m http.server 8080` here → `http://localhost:8080` (an ES-module page needs http://, not file://).

**Test status (observed 2026-12-03, headless Chromium 158.0.8127.36; re-run after the readiness fix):**
```json
{"bytesBeforeSend":307200,"accepted":true,"bytesAfterSend":0,"secondSendWhileBusy":false,
 "result":{"ratio":0.5,"bytesReceived":307200},"restart":{"restarts":1},"restartAfterMs":2030,"afterRestart":0.5}
```
The transferred buffer was detached (307200 → 0 bytes). A second frame was refused while busy. The worker received all 307,200 bytes. The hung worker was replaced after ~2.0 s (2022 ms and 2030 ms in two runs) (watchdog 2000 ms), and the new worker processed a frame correctly.

**Readiness:** `worker.js` waits for `Module.onRuntimeInitialized`; it never uses `await cv`, which hangs with the 4.13.0 build (see `../../docs/01-loading-opencv-js.md`).

**For MotionGuard:** use `watchdogMs: 5000`. Remove `simulateHang` and the `hang` branch in production.
