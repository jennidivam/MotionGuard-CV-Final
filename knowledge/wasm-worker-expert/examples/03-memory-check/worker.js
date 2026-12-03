/* Memory-check worker: runs a small motion pipeline on synthetic frames and counts
 * live OpenCV objects. `leaky: true` deliberately skips two deletes to show a leak. */
let resolveRuntime;
const runtimeReady = new Promise((r) => (resolveRuntime = r));
var Module = { onRuntimeInitialized() { resolveRuntime(); } };
importScripts('opencv.js');

let liveMats = 0;
const track = (m) => { liveMats++; return m; };
const free = (m) => { if (m && !m.isDeleted()) { m.delete(); liveMats--; } };
const heapMB = () => (cv.HEAPU8 ? cv.HEAPU8.length / 2 ** 20 : null); // exported in the 4.13.0 build

let S = null; // long-lived objects

function start(w, h) {
  S = { gray: track(new cv.Mat()), blur: track(new cv.Mat()), diff: track(new cv.Mat()),
        mask: track(new cv.Mat()), hierarchy: track(new cv.Mat()), prev: null,
        kernel: track(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5))), w, h };
}

function stop() {
  for (const k of ['gray', 'blur', 'diff', 'mask', 'hierarchy', 'prev', 'kernel']) free(S[k]);
  S = null;
}

function syntheticFrame(i, w, h) {             // black frame with a white square moving right
  const data = new Uint8ClampedArray(w * h * 4);
  for (let p = 3; p < data.length; p += 4) data[p] = 255;
  const x0 = (i * 4) % (w - 40);
  for (let y = 100; y < 140; y++) for (let x = x0; x < x0 + 40; x++) data.fill(255, (y * w + x) * 4, (y * w + x) * 4 + 3);
  return new ImageData(data, w, h);
}

function processFrame(img, leaky) {
  const src = track(cv.matFromImageData(img));
  const contours = track(new cv.MatVector());
  let boxes = 0;
  try {
    cv.cvtColor(src, S.gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(S.gray, S.blur, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    if (!S.prev) { S.prev = track(S.blur.clone()); return 0; }
    cv.absdiff(S.blur, S.prev, S.diff);
    S.blur.copyTo(S.prev);
    cv.threshold(S.diff, S.mask, 25, 255, cv.THRESH_BINARY);
    cv.dilate(S.mask, S.mask, S.kernel, new cv.Point(-1, -1), 2);
    cv.findContours(S.mask, contours, S.hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < contours.size(); i++) {
      const c = track(contours.get(i));          // get() returns a NEW Mat
      if (cv.contourArea(c) > 50) boxes++;
      if (!leaky) free(c);                       // BUG when leaky: contour Mat never freed
    }
    return boxes;
  } finally {
    if (!leaky) free(src);                       // BUG when leaky: frame Mat never freed
    free(contours);
  }
}

self.onmessage = async ({ data: msg }) => {
  if (!cv.Mat) await runtimeReady;   // never `await cv` (thenable resolving to itself: hangs)
  if (msg.type !== 'run') return;
  const report = { leaky: msg.leaky, heapMBBefore: heapMB(), cycles: [] };
  for (let c = 0; c < msg.cycles; c++) {
    start(320, 240);
    let boxes = 0;
    for (let i = 0; i < msg.frames; i++) boxes += processFrame(syntheticFrame(i, 320, 240), msg.leaky);
    const liveDuringRun = liveMats;
    stop();
    report.cycles.push({ boxes, liveDuringRun, liveAfterStop: liveMats, heapMB: heapMB() });
  }
  postMessage(report);
};
