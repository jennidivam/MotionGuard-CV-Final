# Example 01 · Start / stop camera with every error path

**Purpose:** a sketch of MotionGuard's camera lifecycle ([docs/02](../../docs/02-permissions-and-errors.md), [docs/03](../../docs/03-camera-lifecycle.md), [docs/04](../../docs/04-browser-security.md)).

`camera.js` (~80 lines) exports `createCamera(video, { onState, onMessage })`:

- **Start:** checks `isSecureContext` / `navigator.mediaDevices`, then calls `getUserMedia({ audio:false, video:{ ideal 640×480 } })`. Ignores clicks while already requesting or live.
- **Fallback:** on `OverconstrainedError`, retries once with `video:true`.
- **Errors:** maps each error name to a user message.
- **Monitoring:** listens for each track's `ended`.
- **Stop:** stops every track and sets `srcObject = null`. Also runs on `pagehide`.

`cameraPermissionState()` queries `{name:'camera'}` for hint text only. `index.html` wires Start/Stop buttons, a "● Camera on" indicator and a `role="status"` live region. Add `?device=<id>` to the URL to request a specific camera with `exact`.

## Run

```bash
cd knowledge   # from the repo root
python3 -m http.server 8101
```

Open `http://localhost:8101/webcam-media-expert/examples/01-start-stop-camera/` and click **Start Camera**. localhost counts as a secure context.

**Test status:** Tested 2026-12-03 in headless Chromium 158 via Playwright, fake camera (`--use-fake-device-for-media-stream`), with a click-driven script. Observed results:

- **Before click:** state `idle`, `srcObject` `null`, 0 `getUserMedia` calls, indicator hidden. Permission query reported `granted` (permission pre-granted in the test context).
- **Double-click Start:** exactly **1** `getUserMedia` call. State `live` with one `video` track (`live`), 0 audio tracks, `getSettings()` 640×480, `videoWidth` 640, indicator shown, Start disabled.
- **Simulated unplug** (dispatching `ended` on the track): state `idle`, `srcObject` `null`, track `readyState` `ended`, "The camera stopped…" message.
- **Stop button:** track `ended`, `srcObject` `null`, indicator hidden.
- **`pagehide` event:** track `ended`, state `idle`.
- **`?device=no-such-camera`:** console warning `OverconstrainedError on "deviceId"`, then the fallback reached `live`.
- **Insecure origin** (`http://insecure.test:8101` mapped to 127.0.0.1): `isSecureContext` `false`, `navigator.mediaDevices` `undefined`, the secure-page message, 0 `getUserMedia` calls.
- **`--use-fake-ui-for-media-stream=deny`:** `NotAllowedError` → "Camera access was blocked…". Permission query still said `prompt`.
- **No fake-UI flag at all:** headless Chromium rejected with **`NotSupportedError`** (a name not on MDN's list), and the generic message was shown.
- **Not run:** `NotReadableError` (camera busy), `AbortError`, `SecurityError` and real hardware unplug. The headless fake device can't produce them.
