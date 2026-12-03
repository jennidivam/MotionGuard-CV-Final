# 02 · Permission handling and every error name

## Every `getUserMedia` rejection

**Sourced**, names and meanings from [MediaDevices.getUserMedia() § Exceptions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). The user messages are a **Design choice** (final wording belongs to ux-accessibility-designer).

| `err.name` | Meaning (MDN) | MotionGuard message (draft) |
|---|---|---|
| `NotAllowedError` | Insecure context, the user/browser denied access (this session or globally), **or** Permissions Policy doesn't allow the camera | "Camera access was blocked. Allow the camera in your browser's site settings, then press Start Camera again." |
| `NotFoundError` | No track of the requested type satisfies the constraints | "No camera was found. Connect a camera and try again." |
| `NotReadableError` | Permission granted, but a hardware/OS/browser error blocked access (often: another app is using the camera) | "The camera is busy or unavailable. Close other apps using it and try again." |
| `OverconstrainedError` | No device meets a mandatory constraint. Has `.constraint` naming it. Can happen **before** any prompt | Retry once with `{ video: true }`; if that fails, show the NotFoundError text |
| `AbortError` | Permission and hardware OK, but some other problem stopped the device being used | "The camera could not start. Try again." |
| `SecurityError` | User media support is disabled on this Document (mechanism up to the browser). Older specs used this name for what is now `NotAllowedError` | "This browser has disabled camera access for this page." |
| `InvalidStateError` | The document is not fully active | Ignore silently (page is being hidden/unloaded) |
| `TypeError` | Empty or all-false constraints, **or** insecure context (`navigator.mediaDevices` is `undefined`) | "MotionGuard needs a secure page (https or localhost)." Check before calling (see [04](04-browser-security.md)) |

**Observed** (example 01, headless Chromium 158 with no permission UI): `getUserMedia` rejected with `NotSupportedError`, a name not on MDN's list. With `--use-fake-ui-for-media-stream=deny` it was `NotAllowedError`.

Unknown name (such as `NotSupportedError` above) → generic message plus `err.name` in the console. Never show the raw `err.message` to the user (it varies by browser).

**Promise that never settles** (Sourced, same page): the user may ignore the prompt. Design choice: after 15 s with no answer, show a hint ("Answer the browser's camera prompt above the page"). Don't reject. Keep the Start button disabled while the request is pending, so a second click can't start a second stream.

## Querying permission state without prompting

**Sourced** ([Permissions.query()](https://developer.mozilla.org/en-US/docs/Web/API/Permissions/query), [Permissions API](https://developer.mozilla.org/en-US/docs/Web/API/Permissions_API)):

- `navigator.permissions.query({ name: 'camera' })` resolves to a `PermissionStatus` whose `state` is `'granted'`, `'prompt'` or `'denied'`.
- It rejects with **`TypeError`** if the browser doesn't support that permission name. Wrap it in `try/catch`.
- The state *"aggregate[s] all security restrictions"*: if Permissions Policy blocks the feature, it reports `denied` and the user is not prompted.
- The prompt itself is triggered by the API (`getUserMedia`), not by the Permissions API.

**Verify:** `PermissionStatus` fires a `change` event when the user changes the setting. MotionGuard uses it only to update hint text, never to start the camera.

MotionGuard (Design choice): query on load **only** to choose the hint next to Start Camera ("Your browser will ask for camera access" vs. "Camera access is blocked: here's how to allow it"). Treat a `TypeError` as `'prompt'`. **Observed** (example 01): after a denial via the fake UI, the query still returned `prompt` in this harness. So never rely on the query alone; always handle the `getUserMedia` error. **Never** call `getUserMedia` on load, even when the state is `granted`.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/API/Permissions/query
- https://developer.mozilla.org/en-US/docs/Web/API/Permissions_API
