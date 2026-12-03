// Demo/self-test: frame round trip, detached buffer, back-pressure, watchdog restart.
import { Detector } from './detector.js';

const out = document.getElementById('out');
const log = {};
const once = (target, type) => new Promise((r) => target.addEventListener(type, (e) => r(e.detail), { once: true }));

function makeFrame(w = 320, h = 240) {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w / 2, h);   // half the frame is bright
  return ctx.getImageData(0, 0, w, h);
}

const det = new Detector('worker.js', { watchdogMs: 2000 });
try {
  await det.readyPromise;

  const img = makeFrame();
  log.bytesBeforeSend = img.data.byteLength;
  const pending = once(det, 'result');
  log.accepted = det.sendFrame(img, {});
  log.bytesAfterSend = img.data.byteLength;               // 0: buffer was transferred
  log.secondSendWhileBusy = det.sendFrame(makeFrame(), {}); // false: one frame in flight
  const r = await pending;
  log.result = { ratio: r.ratio, bytesReceived: r.bytesReceived };

  const restarted = once(det, 'restarted');
  det.simulateHang();
  const t0 = performance.now();
  log.restart = await restarted;
  log.restartAfterMs = Math.round(performance.now() - t0);
  await det.readyPromise;                                   // new worker loads OpenCV again
  const again = once(det, 'result');
  det.sendFrame(makeFrame(), {});
  log.afterRestart = (await again).ratio;
} catch (e) {
  log.error = String(e);
}
det.dispose();
out.textContent = JSON.stringify(log, null, 2);
window.__result = log; window.__done = true;
