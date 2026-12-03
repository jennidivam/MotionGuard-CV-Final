# Camera consent and transparency

Reference notes for Axel. **Sourced** facts link to MDN; the flow is a **Design choice** that follows the `privacy-guardrails` skill.

## What the browser already guarantees (Sourced, [MDN getUserMedia → Privacy and security](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia#privacy_and_security))

- `getUserMedia()` works only in secure contexts (HTTPS, `localhost`); otherwise `navigator.mediaDevices` is undefined.
- *"User permission is always required to access the user's audio and video inputs."* Browsers may remember it per domain but *"must ask at least the first time."*
- *"Browsers are required to display an indicator that shows that a camera or microphone is in use"*, and also an indicator that permission has been granted.
- Only the top-level document can ask, unless Permissions Policy grants a frame (`Permissions-Policy: camera=(self)`, iframe `allow="camera"`). ([MDN Permissions-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy))

The browser's own indicator is not enough for MotionGuard: it is small and browser-specific, and it says nothing about what happens to the frames.

## MotionGuard flow (Design choice)

1. **Before asking:** a short notice above Start: *"MotionGuard uses your camera to spot movement. Video stays on this device. Nothing is uploaded."* Start Camera is the only thing that triggers the browser prompt (never on load).
2. **While on:** in-page indicator (colour + ● + text), `document.title` prefixed "● ", Stop button visible without scrolling, Esc stops.
3. **After Stop:** indicator removed, status "Camera off", tracks stopped (browser indicator goes away; *Verify* per browser).
4. **On denial:** no nagging or auto-retry; explain how to re-allow in site settings, and that the app still shows the saved library.
5. **Stored data:** library says what is stored (time, motion boxes, optional snapshot), where (this browser only), for how long and offers Delete / Delete all (no automatic retention in v1).
6. **Honest scope:** "detects changes in the picture"; never "detects people", "security", "intruder".

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy
