# Example 02 · Frame grab loop with back-pressure, JPEG snapshot

**Purpose:** how MotionGuard pulls frames for the CV worker without building a queue, and makes the JPEG snapshot that indexeddb-expert stores ([docs/03](../../docs/03-camera-lifecycle.md)).

`frame-grab.js` (~50 lines):

- `startFrameLoop(video, { fps, width, consume })` uses `requestVideoFrameCallback` (with a `setTimeout` fallback). It throttles to `fps` and keeps **one frame in flight**: while `consume()` hasn't settled, new frames are dropped (`skippedBusy`), never queued. Each frame is drawn to a 320-px-wide canvas, and `ImageData` is passed to `consume`. The real app transfers its buffer to the worker.
- `snapshotJPEG(video, 0.8)` resolves to a full-size `image/jpeg` Blob. It rejects if `toBlob` gives `null`.

`index.html` starts the camera **only when the button is clicked**. It runs the loop for 2 s at 10 fps against a deliberately slow consumer (250 ms per frame), takes a snapshot, shows it through an object URL (then revokes it), and stops every track.

## Run

```bash
cd knowledge   # from the repo root
python3 -m http.server 8101
```

Open `http://localhost:8101/webcam-media-expert/examples/02-frame-grab-and-snapshot/` and click the button. The JSON result appears after ~2 s.

**Test status:** Tested 2026-12-03 in headless Chromium 158 via Playwright with the fake camera and a click-driven script: `pass: true`. Observed results:

- `srcObject` was `null` before the click.
- `usedRVFC: true`. 7 frames grabbed, 6 consumed, **24 skipped because the consumer was busy**, `maxInFlight: 1`. Frames were 320×240.
- Snapshot `image/jpeg`, decoded 640×480.
- Track `ended` after stop.
- Frame counts depend on timing and will vary run to run. The `setTimeout` fallback path was **not** exercised (Chromium has rVFC).
