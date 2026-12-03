# 01 · `getUserMedia` and constraints

## The call

**Sourced** ([MediaDevices.getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)):

- `navigator.mediaDevices.getUserMedia(constraints)` *"prompts the user for permission"* and returns a Promise for a `MediaStream`.
- Denied permission → `NotAllowedError`. No matching device → `NotFoundError` (all names in [02](02-permissions-and-errors.md)).
- *"It's possible for the returned promise to neither resolve nor reject, as the user is not required to make a choice at all and may ignore the request."*
- An empty constraints object, or one with every constraint `false`, rejects with `TypeError`.

MotionGuard call (Design choice): video only, never audio.

```js
const stream = await navigator.mediaDevices.getUserMedia({
  audio: false,
  video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
});
```

## Ideal vs. required constraints

**Sourced** ([getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [Capabilities, constraints, and settings](https://developer.mozilla.org/en-US/docs/Web/API/Media_Capture_and_Streams_API/Constraints)):

- Plain values and `ideal` are **requests**. The browser picks the closest match (*"An ideal value … has gravity"*). It *"may return another resolution if an exact match is not available."*
- `min`, `max` and `exact` are *"inherently mandatory"*. If no camera can satisfy them, the promise rejects with **`OverconstrainedError`**, *"and the user will not be prompted."*
- `facingMode: 'user'` *prefers* the front camera. `{ exact: 'environment' }` *requires* the rear one.
- `deviceId: id` returns that camera *"or a different camera if that specific camera is no longer available"*. Use `{ exact: id }` to require it. User choices in the permission prompt may override the request.
- `navigator.mediaDevices.getSupportedConstraints()` lists what the browser understands. `track.getCapabilities()` lists what this device can do. `track.applyConstraints()` changes a live track. **`track.getSettings()`** is the *"complete representation of the track's current configuration"*. `getConstraints()` only echoes what you asked for.

MotionGuard rules (Design choice):

1. Use only `ideal` values, so `OverconstrainedError` cannot happen in the normal path. If a later feature adds `exact` (e.g. a chosen `deviceId`), catch `OverconstrainedError` and retry once with `{ video: true }`. Example 01 does this.
2. Read the **actual** size from `track.getSettings()` or `video.videoWidth/Height` after `loadedmetadata`, never from the request. The CV worker gets the real dimensions.

## Choosing a camera

**Sourced** ([enumerateDevices()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices)): returns `MediaDeviceInfo` objects (`kind`, `label`, `deviceId`). Devices blocked by Permissions Policy are omitted. *"Other than default devices, only devices for which permission has been granted are 'available'"*, so labels and the full list appear only after the user has granted the camera.

Design choice: show a camera picker only after the first successful start. Persist the chosen `deviceId` in settings (the device id is local data, never transmitted).

## Attaching to a `<video>`

**Sourced** ([HTMLMediaElement.srcObject](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/srcObject)): `video.srcObject = stream`, and `null` when not assigned.

```html
<video id="preview" autoplay playsinline muted></video>
```

`muted` + `playsinline` (Design choice, common practice for autoplay on mobile Safari) let the preview start without another gesture. MotionGuard has no audio track anyway. Wait for `loadedmetadata` before reading `videoWidth`.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/API/Media_Capture_and_Streams_API/Constraints
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/srcObject
