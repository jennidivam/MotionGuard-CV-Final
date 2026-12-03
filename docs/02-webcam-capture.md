# 02 · Webcam Capture with `getUserMedia`

How MotionGuard turns the camera on only when the user asks, handles every failure, and turns it fully off again.

---

## 1. Key facts from MDN

Source: [MediaDevices.getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

* **Secure context only.** *"In insecure contexts, `navigator.mediaDevices` is undefined."* A secure context is *"a page loaded using HTTPS or the file:/// URL scheme, or a page loaded from localhost."* See also [Secure Contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts). Netlify serves over HTTPS, and `http://localhost` works for local testing.
* **Top-level only by default.** Only the top-level document can request the camera *unless* it grants an `<iframe>` permission through Permissions Policy (`camera` directive).
* **Browsers must show an indicator** that the camera is in use, *"above and beyond any hardware indicator"*. MotionGuard adds its own in-page indicator as well (see [07](07-privacy-responsible-design.md)).
* It returns a **Promise** that resolves to a `MediaStream`, or rejects with one of these errors:

| Error (`err.name`) | Meaning (MDN) | What MotionGuard tells the user |
|---|---|---|
| `NotAllowedError` | User or browser denied permission; also thrown in an insecure context or when Permissions Policy blocks the camera | "Camera permission was blocked. Click the camera icon in the address bar to allow it, then press Start again." |
| `NotFoundError` | No track of the requested kind satisfies the constraints (no camera) | "No camera was found. Connect a webcam and try again." |
| `NotReadableError` | Permission granted but a hardware/OS error prevented access. Commonly, another app is using the camera | "The camera is busy or unavailable. Close other apps using it (Zoom, Teams, another tab) and retry." |
| `OverconstrainedError` | No device meets the constraints. Has a `.constraint` property naming the culprit | Retry automatically with `{ video: true }` |
| `AbortError` | Some other problem prevented use of the device | "The camera could not start. Retry or reload the page." |
| `SecurityError` | User-media support is disabled on this document | "Camera access is disabled for this page." |
| `TypeError` | Constraints empty or all false. *Also* when `navigator.mediaDevices` is undefined in an insecure context | "Open the app over https:// (or localhost)." |
| `InvalidStateError` | Document is not fully active | Reload |

## 2. Starting the camera, only on a user click

```js
// webcam.js (main thread)
let stream = null;

const MESSAGES = {
  NotAllowedError:      'Camera permission was blocked. Allow it from the address-bar camera icon, then press Start.',
  NotFoundError:        'No camera was found. Connect a webcam and try again.',
  NotReadableError:     'The camera is busy. Close other apps or tabs using it, then retry.',
  OverconstrainedError: 'Your camera does not support the requested settings.',
  AbortError:           'The camera could not start. Please retry.',
  SecurityError:        'Camera access is disabled for this page.',
  TypeError:            'Open the app over https:// or http://localhost.',
};
function friendly(code, message) { return Object.assign(new Error(message), { code }); }
function mapError(err) { return friendly(err.name, MESSAGES[err.name] ?? `Camera error: ${err.message}`); }

export async function startCamera(videoEl) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw friendly('INSECURE', 'Camera needs https:// or localhost.');
  }
  if (stream) return stream;                              // already running: idempotent

  const constraints = {
    audio: false,                                         // never ask for the microphone
    video: { width: { ideal: 640 }, height: { ideal: 480 },
             frameRate: { ideal: 15, max: 30 }, facingMode: 'user' }
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia(constraints);
  } catch (err) {
    if (err.name === 'OverconstrainedError') {             // fall back to "any camera"
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    } else {
      throw mapError(err);
    }
  }

  // If the device is unplugged or the OS/browser revokes access, the track ends by itself.
  for (const track of stream.getVideoTracks()) {
    track.addEventListener('ended', () => stopCamera(videoEl, 'ended'));
  }

  videoEl.srcObject = stream;
  videoEl.muted = true;
  videoEl.playsInline = true;                             // iOS Safari: no fullscreen takeover
  await videoEl.play();
  return stream;
}
```

Use `ideal`, not `exact`, so the browser picks the nearest supported mode instead of failing with `OverconstrainedError`. 640×480 at ~15 fps is plenty, because the CV pipeline downscales to ~320 px anyway.

## 3. Stopping the camera properly

Source: [MediaStreamTrack.stop()](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop). `stop()` stops the track. Once **every** track of the stream is stopped, the browser releases the device and the hardware/OS indicator light turns off. Pausing the `<video>` or removing it from the DOM **does not** release the camera.

```js
export function stopCamera(videoEl, reason = 'user') {
  if (stream) {
    stream.getTracks().forEach(t => t.stop());           // releases the hardware
    stream = null;
  }
  if (videoEl) {
    videoEl.pause();
    videoEl.srcObject = null;                            // drop the last reference
  }
  document.dispatchEvent(new CustomEvent('camera-stopped', { detail: { reason } }));
}
```

Also stop automatically when:

```js
window.addEventListener('pagehide', () => stopCamera(videoEl, 'pagehide'));
document.addEventListener('visibilitychange', () => {
  // Design choice: browsers throttle hidden tabs, so detection is unreliable there anyway.
  if (document.hidden && settings.stopWhenHidden) stopCamera(videoEl, 'hidden');
});
```

`stopCamera` must also tell the worker to stop and free its Mats (see [03](03-opencv-wasm-workers.md)).

## 4. Safe frame-grabbing loop

```js
const grab = new OffscreenCanvas(320, 240);               // or a hidden <canvas>
const gctx = grab.getContext('2d', { willReadFrequently: true });
let inFlight = false;

function loop() {
  if (!stream) return;                                    // stops when camera stops
  if (!inFlight && videoEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    gctx.drawImage(videoEl, 0, 0, grab.width, grab.height);
    const img = gctx.getImageData(0, 0, grab.width, grab.height);
    inFlight = true;                                      // back-pressure: one frame at a time
    worker.postMessage({ type: 'frame', image: img, t: performance.now() },
                       [img.data.buffer]);                // transfer, no copy
  }
  videoEl.requestVideoFrameCallback
    ? videoEl.requestVideoFrameCallback(loop)
    : setTimeout(loop, 1000 / settings.fps);
}
worker.onmessage = (e) => { if (e.data.type === 'result') { inFlight = false; draw(e.data); } };
```

* **Back-pressure** (`inFlight`) guarantees frames never queue up if the worker is slower than the camera.
* `willReadFrequently: true` hints the browser to keep the canvas on the CPU, which makes repeated `getImageData` faster.
* `requestVideoFrameCallback` fires once per new video frame where supported. Otherwise `setTimeout` at the FPS cap. The OpenCV tutorial uses `setTimeout` with `delay = 1000/FPS − processing_time` ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_gui/js_video_display/js_video_display.markdown)).

## 5. Optional: check permission state before asking

`navigator.permissions.query({ name: 'camera' })` returns `granted` / `denied` / `prompt` in Chromium and Firefox (Safari support varies). Use it only to **show better help text** ("Camera is blocked for this site, here is how to unblock it"). Never use it to auto-start the camera. *(Verify the browser support table on MDN before relying on it.)*

## 6. Checklist

- [ ] No `getUserMedia` call on page load. Only inside the Start button handler.
- [ ] `audio: false`.
- [ ] Every error name mapped to a human message and a recovery action.
- [ ] Stop button calls `track.stop()` on **all** tracks and clears `srcObject`.
- [ ] `ended` listener handles unplug/revoke.
- [ ] `pagehide` stops the camera.
- [ ] Start button disabled while starting (prevents double streams).

## Sources

* MDN, getUserMedia: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
* MDN, MediaStreamTrack.stop(): https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop
* MDN, Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
* MDN, Permissions-Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy
* OpenCV.js, Getting Started with Videos (source): https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_gui/js_video_display/js_video_display.markdown
