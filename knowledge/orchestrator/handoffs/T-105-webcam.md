# HANDOFF T-105 · webcam-media-expert (Camila) · done

Files: `public/js/webcam.js`, `public/js/demo-source.js` (ES modules, no user-facing strings).

## API for the UI
```js
import { startCamera, stopCamera, isActive, onTrackEnded, attach, grabFrame,
         captureSnapshot, frameLoop, cameraErrorCode } from './webcam.js';
import { startDemo, stopDemo } from './demo-source.js';
```
- `await startCamera({deviceId}?)` → MediaStream. Only from the Start click. Rejects with Error whose `.name`/`.code` = code (`.cause` = original). Use `cameraErrorCode(err)`. Constraints: audio false, ideal 1280×720, frameRate ideal 15 max 30; OverconstrainedError → retry `{video:true}`. Concurrent calls share one getUserMedia.
- `await attach(video, stream)`: muted, playsInline, autoplay, srcObject, waits loadedmetadata, play(). Works for camera or demo stream.
- `stopCamera()`: stops every track, clears srcObject, pauses video; idempotent; module also calls it on `pagehide`.
- `isActive()`; `const off = onTrackEnded(fn)` (cleanup already done when fn runs; use `COPY.status.trackEnded`).
- `grabFrame(video, 320)` → fresh ImageData (e.g. 320×180) or null if no frame.
- `await captureSnapshot(video, {maxWidth:640, quality:0.8})` → `{blob,width,height}` JPEG; rejects `Error('NoFrame')`.
- `const cancel = frameLoop(video, (now, meta) => {...}, 12)`: callback not awaited; caller keeps the in-flight guard.
- Demo: `const s = startDemo(); await attach(video, s);` then same grab/snapshot. On Stop call `stopDemo()` and `stopCamera()`. Never calls getUserMedia. Scene loops every 30 s: still 2 s, person walks in (frames 30–120), pauses, walks off, small object crosses (300–390), empty room.
- Error codes: NotAllowedError, NotFoundError, NotReadableError, OverconstrainedError, SecurityError, AbortError, NotSupportedError, TypeError, InsecureContext, Unknown.

## Evidence (headless Chromium, fake device)
0 getUserMedia before click; double start = 1 call; 1280×720 playing; grabFrame 320×180; JPEG 640×360; after stop all tracks `ended`, srcObject null; invalid deviceId → fallback live; no device → NotFoundError; deny → NotAllowedError; demo: 0 getUserMedia, 450–2300 changed px per pair while moving, 0 when still.

Not tested: Safari/Firefox/iOS, NotReadable/Abort/Security, real unplug, setTimeout fallback. OpenCV not run on the demo scene (Quinn/Iris).
