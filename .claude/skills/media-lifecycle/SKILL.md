---
name: media-lifecycle
description: "How MotionGuard starts, monitors and stops the webcam (webcam.js) or the demo source (demo-source.js), including the error codes as built and where their user messages live. Use when writing, designing copy for, or testing camera start/stop and frame capture."
user-invocable: false
---

# Camera lifecycle (SK-06)

Source: `public/js/webcam.js`, `public/js/demo-source.js` (as built, T-105), `knowledge/orchestrator/build-brief.md` Contract D, `docs/02-webcam-capture.md` (MDN getUserMedia, MediaStreamTrack.stop, Secure Contexts).
Owner: **webcam-media-expert (Camila)**. Both files are ES modules with no user-facing strings.

## API (as built)

```js
import { startCamera, stopCamera, isActive, onTrackEnded, attach, grabFrame,
         captureSnapshot, frameLoop, cameraErrorCode } from './webcam.js';
import { startDemo, stopDemo } from './demo-source.js';
```

- `startCamera({deviceId}?) → Promise<MediaStream>`: only from the Start click. Checks `window.isSecureContext` (else `InsecureContext`) and `getUserMedia` presence (else `NotSupportedError`). Constraints: `audio:false`, video ideal 1280×720, `frameRate` ideal 15 / max 30 (`ideal`, never `exact`; `deviceId` is the only exact value). On `OverconstrainedError` it retries once with `{ video: true, audio: false }`. Concurrent calls share one `getUserMedia`; while active it returns the live stream. Rejects with an `Error` whose `.name`/`.code` is the code and `.cause` the original.
- `attach(video, stream) → Promise<void>`: sets muted, `playsInline`, autoplay, `srcObject`, waits for `loadedmetadata`, then `play()`. Works for camera and demo streams.
- `stopCamera()`: stops **every** track (also tracks left on the attached `<video>`), `video.pause()`, `srcObject = null`. Idempotent. The module also calls it on `pagehide`.
- `isActive()`; `onTrackEnded(fn) → unsubscribe`: fires for unplug or revoked permission (not for `stop()`); cleanup is already done when `fn` runs.
- `grabFrame(video, procWidth = 320) → ImageData | null`: fresh downscaled frame (aspect kept, one reused canvas with `willReadFrequently`), `null` when no frame is ready.
- `captureSnapshot(video, {maxWidth: 640, quality: 0.8}) → Promise<{blob, width, height}>` JPEG without boxes burned in; rejects `Error('NoFrame')`. Hand the result to `db.saveEvent` (see `idb-contract`).
- `frameLoop(video, cb, fpsCap = 12) → cancel()`: `requestVideoFrameCallback` with a timer fallback. `cb(now, meta)` is not awaited; the caller keeps the in-flight guard (see `worker-protocol`).
- `cameraErrorCode(err)` → one of `NotAllowedError | NotFoundError | NotReadableError | OverconstrainedError | SecurityError | AbortError | NotSupportedError | TypeError | InsecureContext | Unknown`.

## Demo mode

`startDemo() → MediaStream` (from `canvas.captureStream(15)`, a deterministic 30 s synthetic scene: still room, a person-like block walks in and out, a small object crosses) and `stopDemo()`. Idempotent. **Demo mode never calls `getUserMedia`**; it uses the same `attach` / `grabFrame` / `captureSnapshot` path. The UI labels it "Demo mode (no camera)". On Stop call both `stopDemo()` and `stopCamera()`. This is why CSP needs `media-src ... mediastream:`.

## Start (only from the Start Camera or Demo click)

1. Disable the Start button while starting (no double streams). Auto-stop when hidden is the `stopWhenHidden` setting (default true), handled in app.js with `isActive()` / `stopCamera()`.
2. Never call `getUserMedia` on page load.
3. Start is enabled only after the worker is `ready`.

## Error → message

Messages live in `public/js/copy.js` (owner Axel): `cameraError(code) → { message, fix? }`, keyed by the codes above. Never hard-code text.

| Code | Meaning | Recovery |
|---|---|---|
| `NotAllowedError` | Permission denied, or Permissions-Policy | Explain how to re-allow in site settings |
| `NotFoundError` | No camera | Connect a camera (or use demo mode) |
| `NotReadableError` | Camera busy / hardware error | Close other apps/tabs using it |
| `OverconstrainedError` | Constraints unsatisfiable | Automatic fallback to `{video:true}` |
| `AbortError` | Other start failure | Retry |
| `SecurityError` | User media disabled for document | Explain |
| `NotSupportedError` | `mediaDevices.getUserMedia` missing | Use a current browser |
| `TypeError` | Empty constraints or `mediaDevices` undefined | Use https:// or localhost |
| `InsecureContext` | `window.isSecureContext` false | Use https:// or localhost |
| `Unknown` | Anything else | Retry or reload |

## Stop (button, Esc key, `pagehide`, track `ended`, optional tab hidden)

`stopCamera()` (and `stopDemo()` for demo) → `det.stop()` so the worker frees its Mats → remove the camera-on indicator → announce "Camera off" in the status region. Pausing or removing the `<video>` alone does **not** release the camera.

## Frame grab and snapshot

`frameLoop` → `grabFrame(video, 320)` → `det.submit(imageData, settings)` per `worker-protocol` (skip when `submit` returns false). The snapshot is taken at the event start frame with `captureSnapshot`; boxes are stored in the event record and drawn on review, not burned into the JPEG.
