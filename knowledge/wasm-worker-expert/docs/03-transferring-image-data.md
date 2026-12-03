# 03 · Transferring image data to the worker

## 1. Facts (Sourced: MDN)

- **`postMessage(message, transfer)`:** objects in the transfer list are moved, not copied. After transfer "they are no longer usable" by the sender. MDN: "Where possible, objects are transferred using a high performance zero-copy operation."
- **`ImageData`:** `{ data: Uint8ClampedArray (RGBA, 4 bytes/pixel), width, height }`. Its `data.buffer` is an `ArrayBuffer`, which is transferable. `ImageData` itself is structured-cloneable.
- **`OffscreenCanvas`** works in workers and the main thread. Use `getContext('2d', { willReadFrequently: true })` for repeated `getImageData`.
- **`createImageBitmap(source)`** returns an `ImageBitmap`, which is transferable. Reading its pixels inside a worker needs an `OffscreenCanvas` there.
- **Sourced (MDN Transferable objects):** `ArrayBuffer`, `ImageBitmap` and `OffscreenCanvas` are all in MDN's list of transferable objects. Any attempt to read or write a transferred object afterwards "will throw an exception".
- A message that cannot be deserialized fires `messageerror` on the receiver.
- **Verify:** sending a non-cloneable value (a function, or a `cv.Mat` wrapper with methods) is expected to throw `DataCloneError` at the sender, per the HTML structured-clone rules. This was not tested here.

## 2. MotionGuard frame path (Design choice)

```
<video> ──drawImage──► main-thread OffscreenCanvas 320×240 ──getImageData──► ImageData
     postMessage({type:'frame', image, settings, t}, [image.data.buffer])   // zero-copy
worker: cv.matFromImageData(image) → pipeline → postMessage({type:'result', boxes, ratio, t})
```

- **Downscale first:** 320×240×4 = **307,200 bytes** per frame. That is a 9× smaller copy out of the video and 9× less OpenCV work than 1280×720.
- **Transfer, then forget:** after sending, `imageData.data.byteLength === 0`. Grab a fresh `ImageData` for each frame and never reuse a transferred one.
  - **Observed (example 02):** 307200 → 0 bytes on the main thread, 307,200 bytes received in the worker.
- **Back-pressure:** the transfer only removes the copy. Throughput is still bounded by "one frame in flight" ([02](02-web-workers-and-lifecycle.md)).
- **Results are small** (boxes, ratio), so they are copied. Do not send Mats or typed-array views of the Wasm heap back. **Sourced (MDN `WebAssembly.Memory.grow`):** growing "detaches the previous buffer", so a saved view on `cv.HEAPU8.buffer` can go stale. Copy plain numbers or arrays out instead. **Verify:** transferring the Wasm memory's own buffer is expected to fail; this was not tested.
- **Snapshots:** produce the JPEG Blob on the main thread (`canvas.toBlob`) from the visible frame. The worker never needs full-resolution pixels.

## 3. Alternative considered (Design choice: not used)

- Transferring an `ImageBitmap` and drawing it to an `OffscreenCanvas` in the worker. This moves the `getImageData` cost into the worker but adds a canvas there.
- **Verify** whether it helps before adopting: profile with DevTools Performance.
- The `ImageData` path is simpler and is what is tested.

## Sources
- MDN Transferable objects: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- MDN `DedicatedWorkerGlobalScope.postMessage()`: https://developer.mozilla.org/en-US/docs/Web/API/DedicatedWorkerGlobalScope/postMessage
- MDN `ImageData`: https://developer.mozilla.org/en-US/docs/Web/API/ImageData
- MDN `OffscreenCanvas`: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- MDN `createImageBitmap()`: https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- MDN `WebAssembly.Memory`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
- MDN `messageerror`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/messageerror_event
- OpenCV.js `cv.matFromImageData` (helpers): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js
