# 03 · Camera lifecycle: start, monitor, grab frames, stop

## State machine (Design choice)

```
idle ──click Start──► requesting ──resolve──► live ──Stop / pagehide / track ended──► idle
                          └──reject──► error (message shown, Start re-enabled) ──► idle
```

One `stream` variable, owned by `webcam.js`. Start is disabled while `requesting` or `live`.

## Start

1. Secure-context check ([04](04-browser-security.md)).
2. `getUserMedia({ audio:false, video:{ ideal… } })` ([01](01-getusermedia-and-constraints.md)).
3. `video.srcObject = stream`, wait for `loadedmetadata`, then `video.play()`.
4. Show the in-page "Camera on" indicator. Add an `ended` listener to every track.

## Track ended (camera lost)

**Sourced** ([MediaStreamTrack ended event](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/ended_event), [readyState](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/readyState)):

- `ended` fires *"when the media stream track's source permanently stops sending data"*, e.g. the user revoked permission or the device was unplugged.
- *"The only case where the track ends but the ended event is not fired is when calling MediaStreamTrack.stop."* Pausing doesn't fire it.
- `track.readyState` is `'live'` or `'ended'`.

MotionGuard: on `ended`, run the same `stop()` cleanup and say "The camera stopped (it may have been unplugged or access was removed)".

## Stop: release every track

**Sourced** ([MediaStreamTrack.stop()](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop)): `stop()` sets `readyState` to `'ended'` immediately and does **not** fire `ended`. The source (camera) *"may actually be completely stopped"* once **no** track uses it. That's why **every** track must be stopped. MDN's example stops each track of `video.srcObject`.

```js
function stop() {
  if (!stream) return;
  for (const t of stream.getTracks()) t.stop();   // camera light goes off when all are stopped
  video.srcObject = null;                         // drop the element's reference
  stream = null;
  cancelFrameLoop();
  setIndicator(false);
}
```

Tested in example 01: after `stop()` every track's `readyState` is `'ended'` and `video.srcObject === null`.

## Page hidden / leaving

**Sourced** ([pagehide](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event), [visibilitychange](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event)):

- `pagehide` is *"not reliably fired by browsers, especially on mobile"*, but listening to it does **not** block the back/forward cache (unlike `unload`).
- `visibilitychange` → `hidden` (tab switch, minimize, close, app switch on mobile) *"is the last event that's reliably observable by the page"*, and a good point to *"stop any tasks that the user doesn't want to have running in the background."*

MotionGuard (Design choice): `pagehide` → `stop()`. `visibilitychange` to `hidden` → **pause analysis** (stop the frame loop) but keep the camera, because the user may be monitoring a room while switching tabs. The indicator stays on. Never use `unload`.

## Frame grab loop with back-pressure

**Sourced** ([requestVideoFrameCallback()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)): `video.requestVideoFrameCallback(cb)` runs `cb(now, metadata)` when a new video frame is sent to the compositor. It is one-shot, so re-register each time. `metadata.presentedFrames` reveals missed frames.

Design choice (tested in example 02):

- Use rVFC when `'requestVideoFrameCallback' in HTMLVideoElement.prototype`, else `setTimeout` at the target FPS.
- Throttle to the target FPS (e.g. 10 fps) and keep **one frame in flight**: skip grabbing while the worker hasn't answered, so a slow consumer never builds a queue.
- `ctx.drawImage(video, 0, 0, w, h)` to a small canvas, `getImageData`, transfer `imageData.data.buffer` to the worker (see `worker-protocol` skill).

## Snapshot for an event

**Sourced** ([toBlob()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob)): `canvas.toBlob(cb, 'image/jpeg', 0.8)`. *"null may be passed if the image cannot be created for any reason."* Unsupported types fall back to PNG.

Wrap it in a promise that rejects on `null`. Produce the Blob **before** opening the IndexedDB transaction (indexeddb-expert note 03).

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/ended_event
- https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/readyState
- https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/srcObject
- https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event
- https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
