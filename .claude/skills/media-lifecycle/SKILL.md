---
name: media-lifecycle
description: "How MotionGuard starts, monitors and stops the webcam with getUserMedia, including every error name and the user message for it. Use when writing, designing copy for, or testing camera start/stop and frame capture."
user-invocable: false
---

# Camera lifecycle (SK-06)

Source: `docs/02-webcam-capture.md` (MDN getUserMedia, MediaStreamTrack.stop, Secure Contexts).

## Start (only from the Start Camera click)

1. Check `window.isSecureContext && navigator.mediaDevices?.getUserMedia`. Otherwise show the insecure-context message.
2. Disable the Start button while starting (no double streams). Idempotent if already running.
3. `getUserMedia({ audio: false, video: { width:{ideal:640}, height:{ideal:480}, frameRate:{ideal:15,max:30}, facingMode:'user' } })`. Use `ideal`, never `exact`.
4. On `OverconstrainedError`, retry once with `{ video: true, audio: false }`.
5. Add an `ended` listener on every video track → stop with reason `ended`.
6. `video.srcObject = stream; video.muted = true; video.playsInline = true; await video.play();`

## Error → message (copy owned by Axel in `knowledge/ux-accessibility-designer/copy.md`)

| `err.name` | Meaning | Recovery |
|---|---|---|
| `NotAllowedError` | Permission denied, insecure context, or Permissions-Policy | Explain how to re-allow in site settings |
| `NotFoundError` | No camera | Connect a camera |
| `NotReadableError` | Camera busy / hardware error | Close other apps/tabs using it |
| `OverconstrainedError` | Constraints unsatisfiable (`err.constraint`) | Automatic fallback |
| `AbortError` | Other start failure | Retry |
| `SecurityError` | User media disabled for document | Explain |
| `TypeError` | Empty constraints or `mediaDevices` undefined (insecure) | Use https:// or localhost |
| `InvalidStateError` | Document not fully active | Reload |

## Stop (button, Esc key, `pagehide`, track `ended`, optional tab hidden)

`stream.getTracks().forEach(t => t.stop()); stream = null; video.pause(); video.srcObject = null;` → send `stop` to the worker → remove the camera-on indicator → announce "Camera off" in the status region. Pausing or removing the `<video>` alone does **not** release the camera.

## Frame grab

`drawImage(video)` into a canvas/OffscreenCanvas at processing size (≈320×240) with `getContext('2d', { willReadFrequently: true })` → `getImageData` → post to the worker per `worker-protocol`. Schedule with `requestVideoFrameCallback`, falling back to `setTimeout(1000/fps)`. Skip when `video.readyState < HAVE_CURRENT_DATA` or a frame is in flight.

## Snapshot for an event

Draw the current full-size frame plus boxes on a canvas → `canvas.toBlob(cb, 'image/jpeg', 0.8)` → hand the Blob to `db.saveEvent()`.
