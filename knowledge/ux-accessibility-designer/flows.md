# MotionGuard flows, states, focus and live regions (Axel)

All strings live in `public/js/copy.js` (`COPY.<group>.<key>`). Uma uses keys, never inline text. Rules follow `status-and-errors-a11y` and `docs/live-regions-and-status.md`. *(Design choice.)* unless marked. Nothing here has been tested in a browser: Not run.

## 1. Main flow

```
load page ──► LOADING (status.loading / loadingProgress)
   │            Start + Demo disabled, aria-disabled, notice.startDisabled
   ▼
READY (status.ready)  ── Start enabled; notice.beforeStart visible; no prompt yet
   │ click Start Camera
   ▼
STARTING (status.cameraStarting; Start disabled)
   │ (browser prompt appears; notice.permissionHint shown BEFORE calling getUserMedia)
   ├─ allowed ─► CAMERA ON (indicator.cameraOn + cameraOnLong, title "● ", status.cameraOn)
   │               │ warm-up (motion.warmup) ─► WATCHING (motion.watching)
   │               │ boxes for triggerFrames ─► MOTION (motion.detected, status.motion once per event)
   │               │ event ends ─► snapshot + save ─► EVENT SAVED (status.eventSaved, toast.eventSaved) ─► WATCHING
   │               │ Stop / Esc / pagehide / hidden tab / track ended ─► CAMERA OFF (status.cameraOff)
   └─ error ─► ERROR (cameraError(code)); back to READY, Start enabled
Demo button ─► DEMO ON (indicator.demoOn, status.demoOn); same detection path; no getUserMedia, no permission hint.
```

Permission hint: show `notice.permissionHint` in the page just before `startCamera()`, hide it when the stream arrives or fails. It is visible text, not announced separately (the `cameraStarting` status covers screen readers).

## 2. Error and special states

| State | Trigger | Copy | Region | Next action |
|---|---|---|---|---|
| Camera error | `cameraErrorCode(err)` | `cameraError(code).message`, plus `.fix` list when present (NotAllowedError) inside a `<details>`/list under it; code in `errors.technicalDetails` | `#error` role=alert | Start re-enabled. Clear on retry |
| Insecure context | no `isSecureContext` or no `mediaDevices` | `cameraErrors.InsecureContext` | alert | Demo stays available |
| Track ended | video track `ended` | `status.trackEnded`, then run normal Stop cleanup | alert (blocking: camera is lost) | Start re-enabled |
| Hidden tab stop | `stopWhenHidden` and `visibilitychange` | `status.stoppedHidden` | status | none |
| Worker restarting | detector `onStatus` restarting | `status.workerRestarting` | status | Camera keeps running, frames skipped |
| Worker restarted | back to ready | `status.workerRestarted` | status | none |
| Worker failed / load failed | `onFatal`, state `failed` | `status.workerFailed` / `errors.detectorLoad` | alert | Show `buttons.reload`; Start/Demo stay disabled; stop the camera if on |
| Storage blocked | `onBlocked` | `banner.storageBlocked` | alert | Visible banner stays until resolved |
| Storage version change | `onVersionChange` | `banner.storageVersionChange` | alert | Offer `buttons.reload` |
| Storage full | `QuotaExceededError` | `banner.storageFull` | status (events still work) | Continue |
| Storage unavailable | `openDB` fails (private mode) | `banner.storageUnavailable` | status | Detection continues; library shows `timeline.empty` |
| Other storage error | any code | `storageError(err).message` | alert only for user-initiated actions (delete/reset), else status | |
| Empty timeline | 0 events | `timeline.empty` | none (static text) | |

Alert vs status: **alert** = the user cannot do what they just asked (camera failed or lost, detector dead, delete/reset failed, storage blocked). **status** = everything else. Never put both roles on one element and never add `aria-live` next to `role="alert"`.

## 3. Reset and delete

- **Delete one** (`buttons.deleteEvent`): opens `dialogs.deleteEvent` (modal `<dialog>`). Confirm deletes, closes, shows `toast.eventDeleted`, status `status.eventDeleted`.
- **Reset app data** (`buttons.deleteAll`): `dialogs.reset`. Confirm calls `deleteEverything`, then clears the library and settings to defaults, status `status.allDeleted`, toast `toast.allDeleted`. If the camera is on, Reset stays allowed; it does not stop the camera.
- The confirm button is not the default focus: Cancel is focused first (destructive action).

## 4. Focus rules for Uma

| Moment | Focus goes to |
|---|---|
| Page load | Nothing moves; skip link first in tab order |
| Start pressed | Stays on the Start button (it becomes disabled: use `aria-disabled="true"` instead of `disabled` so focus is not lost) |
| Camera on | Move focus to Stop Camera (the Start/Stop pair may be one toggling button; if two buttons, move focus). Stop is always visible and never covered by sticky UI (WCAG 2.4.11) |
| Stop / Esc | Move focus to Start Camera |
| Camera error | Focus stays on Start; error text is announced by `role="alert"`. Do not move focus into the alert |
| Dialog opens | Focus Cancel (use `showModal()`); Esc closes; focus trapped by the native dialog |
| Dialog closes | Back to the control that opened it. If it was a deleted event, focus the next event's Delete button, or the heading `timeline.heading` (`tabindex="-1"`) if none |
| Review dialog | Focus the dialog title; Close returns focus to the thumbnail button |
| Reload-needed banner | Do not steal focus |

## 5. Live regions

- One `<p id="status" role="status" aria-live="polite">` and one `<div id="error" role="alert">`, both empty in the initial HTML. Set with `textContent`; to repeat an identical message clear first, then set in the next task.
- Announce once per event: `status.motion` when an event starts, `status.eventSaved` when saved (toast is visual and `aria-hidden`, or the same text, never both announced). Never announce per frame, fps, memory or Mats.
- The loading percentage (`loadingProgress`) updates a visible `<progress>`; announce only 0%, 50% and done, not every step.
- Motion state (`motion.*`) and event counter are visible text, not live regions.
- Camera indicator is visible only (colour + ● + text); `document.title` prefix `indicator.titlePrefix` while on; remove on stop.
- Settings sliders: `<label>` + `<output>`; help text linked with `aria-describedby`. Changing a slider is not announced beyond the native control.
- Thumbnails: `alt` from `timeline.thumbAlt`; when no snapshot, show `timeline.noSnapshot` text.

## 6. Keyboard

| Key | Action | Notes |
|---|---|---|
| Tab / Shift+Tab | Order: skip link, nav, notice, Start/Stop/Demo, video + zone controls, settings, library | |
| Esc | Stop camera while on (and not in a dialog; in a dialog Esc closes the dialog only) | Extra to the Stop button, never the only way |
| Enter / Space | Activate buttons | Native `<button>` only |
| Focus Zone | Drag on the picture, or (non-drag alternative, WCAG 2.5.7) the `<select id="roi-preset">` of presets: whole picture, center, left/right/top/bottom half, plus `custom` while a drawn zone matches no preset. Changing it sets the normalized roi, saves it, redraws the overlay and announces `status.zonePreset` (or `status.zoneCleared` for whole picture). Select stays focused; no announcement on load or sync. `buttons.clearZone` remains. Keyboard note: `settings.roi.keyboardNote`. | Built by Uma (T-302 follow-up); *Verify* in browser |

No other shortcuts (avoids clashing with screen readers).
