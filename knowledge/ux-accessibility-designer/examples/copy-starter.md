# Example: copy starter (keyed strings for camera and storage)

**Purpose:** a starting point for `copy.md`, Axel's single source of UI strings. Each message has a stable key, so Uma's code uses keys, never inline text, and Quinn can check that every error path shows the intended string. Writing rules: [`../docs/plain-language-errors.md`](../docs/plain-language-errors.md).

**How to use it:** copy the tables into `knowledge/ux-accessibility-designer/copy.md` and edit there. Uma mirrors them in a `COPY` object (see `status-indicator-demo/index.html`). Error names come from the `media-lifecycle` skill and `docs/04-indexeddb-storage.md` §9.

**Test status:** a document, not code, so it was not run as a whole. The strings for `status.cameraOn`, `status.cameraOff`, `error.camera.notAllowed`, `error.camera.notFound` and `error.camera.generic` are used in `status-indicator-demo/` and were shown in headless Chromium on 2026-12-03. Readability (grade 8) and translation fit: *Verify*, not checked.

## Status (`role="status"`, polite)

| Key | Text |
|---|---|
| `status.detectorLoading` | Loading the motion detector… |
| `status.detectorReady` | Ready. Press Start Camera to begin. |
| `status.cameraOn` | Camera on. Press Escape or Stop Camera to turn it off. |
| `status.cameraOff` | Camera off. |
| `status.motion` | Motion detected. |
| `status.eventSaved` | Event saved to this device. |
| `status.eventDeleted` | Event deleted. |
| `status.allDeleted` | All MotionGuard data on this device was deleted. |

## Indicator and notices

| Key | Text |
|---|---|
| `indicator.on` | Camera ON, detecting motion locally |
| `notice.beforeStart` | MotionGuard uses your camera to spot movement. Video stays on this device. Nothing is uploaded. |
| `notice.scope` | MotionGuard notices changes in the picture. It does not recognise people and is not a security system. |

## Camera errors (`role="alert"`)

| Key | When (error name) | Text |
|---|---|---|
| `error.camera.notAllowed` | `NotAllowedError`, `SecurityError` | Camera access is turned off for this site. To use MotionGuard, allow the camera in your browser’s site settings, then press Start Camera. |
| `error.camera.notFound` | `NotFoundError` | No camera was found. Connect a camera, then press Start Camera. |
| `error.camera.notReadable` | `NotReadableError` | The camera is being used by another app. Close other apps or tabs that use the camera, then press Start Camera. |
| `error.camera.overconstrained` | `OverconstrainedError` (after the automatic retry also fails) | Your camera doesn’t support the needed picture size. Try another camera. |
| `error.camera.insecure` | `TypeError`, no `navigator.mediaDevices`, not a secure context | The camera only works on a secure page. Open MotionGuard from its https:// address. |
| `error.camera.reload` | `InvalidStateError` | The page isn’t ready to use the camera. Reload the page, then press Start Camera. |
| `error.camera.generic` | `AbortError` and anything else | The camera could not start. Press Start Camera to try again. |
| `error.camera.ended` | track `ended` event while running | The camera stopped unexpectedly. Check that it is connected, then press Start Camera. |

## Storage errors

| Key | When | Text |
|---|---|---|
| `error.storage.full` | `QuotaExceededError` (after pruning oldest) | Storage is full, so the oldest events were deleted to make room. You can lower how long events are kept in Settings. |
| `error.storage.blocked` | `onblocked` during upgrade | MotionGuard is open in another tab. Close the other tab, then reload this page. |
| `error.storage.versionChange` | `db.onversionchange` | A newer version of MotionGuard opened in another tab. Reload this page to continue. |
| `error.storage.unavailable` | `indexedDB.open` fails (e.g. some private modes) | Events can’t be saved in this browser window. Detection still works, but nothing will be kept. |
| `error.detector.load` | worker `error` / watchdog timeout on load | The motion detector didn’t load. Reload the page to try again. |

## Buttons (exact labels referenced by the messages)

`button.start` Start Camera · `button.stop` Stop Camera · `button.deleteEvent` Delete · `button.deleteAll` Delete all data · `button.persist` Keep my events on this device

## Notes

- **Observed 2026-12-03:** in headless Chromium with no permission prompt available, `getUserMedia` rejected with **`NotSupportedError`**. That name is not in the `media-lifecycle` table. It falls through to `error.camera.generic`. Ask the orchestrator whether webcam-media-expert should map it explicitly.
