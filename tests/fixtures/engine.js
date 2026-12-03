// QA fixture: the real detector.js + cv-worker.js + demo-source.js + webcam.js, without the app UI.
// Exposes window.QA with engine-level measurements used by criteria 2, 4, 5, 10, 11 (until/besides the UI specs).
import { createDetector } from '/js/detector.js';
import { startDemo, stopDemo } from '/js/demo-source.js';
import { attach, grabFrame, stopCamera, frameLoop } from '/js/webcam.js';

const video = document.getElementById('v');

function cloneImage(img) { return new ImageData(new Uint8ClampedArray(img.data), img.width, img.height); }

const QA = {
  readyInfo: null, fatal: null, errors: [], results: [],
  makeDetector(opts = {}) {
    return new Promise((resolve) => {
      const d = createDetector({
        onReady: (info) => { resolve({ d, info }); },
        onFatal: (f) => { QA.fatal = f; resolve({ d, info: null, fatal: f }); },
        onError: (e) => QA.errors.push(e.message),
        onResult: opts.onResult,
        onStatus: opts.onStatus,
      });
    });
  },
  async startDemoVideo() { const s = startDemo(); await attach(video, s); return { w: video.videoWidth, h: video.videoHeight }; },
  stopDemoVideo() { stopDemo(); stopCamera(); },
  video: () => ({ w: video.videoWidth, h: video.videoHeight, srcObject: !!video.srcObject }),

  /**
   * Feed demo frames to N detectors at once (each gets its own copy of the SAME frame), for `seconds`.
   * configs: [{label, settings}]. Returns per-config per-frame {n, ratio, warmup}, plus timing/long-task data.
   */
  async runDemo(configs, seconds, { sampleStatsEveryMs = 0, fpsCap = 12 } = {}) {
    const dets = [];
    for (const c of configs) {
      const results = [];
      const { d, fatal } = await QA.makeDetector({ onResult: (r) => results.push({ n: r.boxes.length, ratio: r.ratio, warmup: r.warmup, ms: r.ms }) });
      if (fatal) throw new Error('detector failed: ' + fatal.message);
      dets.push({ ...c, d, results });
    }
    const size = await QA.startDemoVideo();
    const first = grabFrame(video, 320);
    for (const x of dets) x.d.start(first.width, first.height, x.settings);

    // Responsiveness probes
    const long = []; let po = null;
    try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) long.push(Math.round(e.duration)); }); po.observe({ entryTypes: ['longtask'] }); } catch { /* unsupported */ }
    const gaps = []; let last = performance.now(); let raf = 0; let alive = true;
    const tick = (now) => { gaps.push(now - last); last = now; if (alive) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);

    const stats = [];
    let frames = 0, submitted = 0;
    const cancel = frameLoop(video, () => {
      const img = grabFrame(video, 320); frames++;
      if (!img) return;
      if (dets.some((x) => x.d.busy || x.d.state !== 'running')) return;
      submitted++;
      for (const x of dets) x.d.submit(cloneImage(img), x.settings);
    }, fpsCap);

    const t0 = performance.now();
    while (performance.now() - t0 < seconds * 1000) {
      await new Promise((r) => setTimeout(r, sampleStatsEveryMs || 500));
      if (sampleStatsEveryMs) {
        const row = { t: Math.round((performance.now() - t0) / 1000) };
        for (const x of dets) { try { const s = await x.d.requestStats(); row[x.label] = s; } catch (e) { row[x.label] = { error: e.message }; } }
        stats.push(row);
      }
    }
    cancel(); alive = false; cancelAnimationFrame(raf); if (po) po.disconnect();
    for (const x of dets) x.d.stop();
    QA.stopDemoVideo();
    const out = { size, frames, submitted, long, gaps, stats, byLabel: {} };
    for (const x of dets) { out.byLabel[x.label] = x.results; }
    for (const x of dets) x.d.destroy();
    return out;
  },
};
window.QA = QA;
document.getElementById('status').textContent = 'ready';
