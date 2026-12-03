/* Minimal CV worker for the detector-wrapper example.
 * Replies to every `frame` with exactly one `result` or `error`. */
self.addEventListener('error', (e) => postMessage({ type: 'fatal', stage: 'global-error', message: e.message }));

let resolveRuntime;
const runtimeReady = new Promise((r) => (resolveRuntime = r));
var Module = { onRuntimeInitialized() { resolveRuntime(); } };
importScripts('opencv.js');

let gray = null; // long-lived Mat, allocated once

(async () => {
  if (!cv.Mat) await runtimeReady;   // never `await cv` (thenable resolving to itself: hangs)
  gray = new cv.Mat();
  postMessage({ type: 'ready' });
})();

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'hang') { for (;;) {} } // test only: simulates a stuck worker
  if (msg.type !== 'frame') return;
  let src = null;
  try {
    src = cv.matFromImageData(msg.image);      // per-frame Mat
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    const bright = cv.countNonZero(gray);       // tiny stand-in for the real pipeline
    postMessage({ type: 'result', boxes: [], ratio: bright / (gray.rows * gray.cols),
                  bytesReceived: msg.image.data.byteLength, t: msg.t });
  } catch (err) {
    const text = typeof err === 'number' ? cv.exceptionFromPtr(err).msg : String(err);
    postMessage({ type: 'error', message: text, t: msg.t });
  } finally {
    if (src) src.delete();
  }
};
