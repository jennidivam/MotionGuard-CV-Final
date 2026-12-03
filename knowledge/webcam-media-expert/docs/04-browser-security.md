# 04 · Browser security rules for the camera

## Secure contexts

**Sourced** ([getUserMedia() § Privacy and security](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [Secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)):

- `getUserMedia()` works only in secure contexts. Elsewhere `navigator.mediaDevices` is **`undefined`**, so calling it is a `TypeError`.
- Secure: `https://…` and loopback such as `http://localhost`. A framed document is secure only if its embedder is too.
- MotionGuard: Netlify serves HTTPS. Local dev uses `http://localhost:8080`. **Never `file://`** (project rule; MDN's getUserMedia page lists `file:///` as secure, but module scripts and workers misbehave there).

```js
if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
  showError('MotionGuard needs a secure page (https or localhost) and a browser with camera support.');
  return;
}
```

## Top-level documents, iframes and Permissions Policy

**Sourced** ([getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [`<iframe>` allow](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe), [Permissions API](https://developer.mozilla.org/en-US/docs/Web/API/Permissions_API)):

- *"Only a window's top-level document context for a valid origin can even request permission to use getUserMedia(), unless the top-level context expressly grants permission for a given `<iframe>`"* via Permissions Policy (`<iframe allow="camera">`).
- The `allow` attribute *"implements a further restriction on top of"* the `Permissions-Policy` header. It doesn't replace it.
- Header example from MDN: `Permissions-Policy: camera=(self)` lets the document and same-origin iframes use the camera.
- Blocked by policy → `getUserMedia` rejects with `NotAllowedError`. `permissions.query` reports `denied` with no prompt. `enumerateDevices` omits the device.
- Not permitted: sandboxed iframes without `allow-same-origin`, documents with no origin (typed `data:`/`blob:` URLs, `srcdoc` frames).

MotionGuard header (owned by netlify-docs-expert, `static-deploy-headers` skill): `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. The app is never embedded.

## Mandatory in-use indicators

**Sourced** ([getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)): *"Browsers are required to display an indicator that shows that a camera or microphone is in use, above and beyond any hardware indicator"*, and an indicator that permission has been granted even when not recording.

MotionGuard adds its **own** visible "Camera on" indicator plus a live-region announcement (project rule 3). The browser's indicator is not a substitute, because it sits outside the page.

## User activation (start only after a click)

**Sourced** ([User activation](https://developer.mozilla.org/en-US/docs/Web/Security/User_activation)): transient activation is a short-lived state after a click/keypress. Some APIs require it. **`getUserMedia` is not in MDN's list of APIs requiring transient activation.** The Permissions API page notes a permission *"might be granted … implicitly by transient activation"*.

**Design choice (project rule 3):** MotionGuard calls `getUserMedia` **only** inside the Start Camera click handler, even though the browser doesn't require it. Auto-starting a camera on load is a privacy violation, whatever the browser allows. Tested in example 01: no stream exists until the button is clicked.

## What never happens

Design choice, enforced by CSP `connect-src 'self'`:

- No frame, snapshot or stream is ever sent over the network.
- No `MediaRecorder` video files.
- No audio.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe
- https://developer.mozilla.org/en-US/docs/Web/API/Permissions_API
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices
- https://developer.mozilla.org/en-US/docs/Web/Security/User_activation
