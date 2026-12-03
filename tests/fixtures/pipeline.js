// QA fixture: synthetic-frame helpers around the real cv-pipeline.js (classic globals, main thread).
(function () {
  'use strict';
  const W = 160, H = 120;

  function frame(fn, w = W, h = H) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
    }
    return new ImageData(data, w, h);
  }
  // Deterministic PRNG so runs are repeatable.
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const still = (w = W, h = H) => frame((x, y) => 100 + ((x * 3 + y * 5) % 40), w, h);
  const withSquare = (sx, sy, s, w = W, h = H) =>
    frame((x, y) => (x >= sx && x < sx + s && y >= sy && y < sy + s) ? 250 : 100 + ((x * 3 + y * 5) % 40), w, h);
  function noisy(seed, amp, w = W, h = H) {
    const r = rng(seed);
    return frame((x, y) => 100 + ((x * 3 + y * 5) % 40) + Math.round((r() - 0.5) * 2 * amp), w, h);
  }

  window.QA = {
    W, H, still, withSquare, noisy, frame,
    ready: new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('opencv.js did not initialise in 60 s')), 60000);
      const done = () => { clearTimeout(t); resolve({ build: cv.getBuildInformation().split('\n').find((l) => /Version control|OpenCV/.test(l)) || '', heap: cv.HEAPU8.length }); };
      // `cv` is a self-resolving thenable: never `await cv` (hangs); use then()/onRuntimeInitialized.
      if (typeof cv.then === 'function') cv.then(() => done()); else cv.onRuntimeInitialized = done;
    }),
    // Independent Mat accounting (pipelineStats() only knows the long-lived Mats): count constructions, MatVector.get() results and
    // delete() calls of tracked (`new` / get()) cv.Mat / cv.MatVector / cv.BackgroundSubtractorMOG2. live = created - deleted.
    instrument() {
      if (QA._bal) return;
      const bal = QA._bal = { created: 0, deleted: 0 }; const tracked = new WeakSet();   // kernel from getStructuringElement() is not tracked (not built with `new`)
      for (const name of ['Mat', 'MatVector', 'BackgroundSubtractorMOG2']) {
        const Orig = cv[name]; if (!Orig) continue;
        cv[name] = new Proxy(Orig, { construct(t, args, nt) { bal.created++; const o = Reflect.construct(t, args, nt); tracked.add(o); return o; } });
        const del = Orig.prototype.delete;
        Orig.prototype.delete = function () { if (tracked.has(this) && !this.isDeleted()) bal.deleted++; return del.call(this); };
      }
      const get = cv.MatVector.prototype.get;           // returns a NEW Mat that the caller must delete
      cv.MatVector.prototype.get = function (i) { bal.created++; const m = get.call(this, i); tracked.add(m); return m; };
    },
    balance() { return { ...QA._bal, live: QA._bal.created - QA._bal.deleted }; },
    build: () => cv.getBuildInformation(),
    heapBytes: () => cv.HEAPU8.length,
    stats: () => pipelineStats(),
    // Process a list of frames, return plain results.
    run(frames, settings) { return frames.map((f) => { const r = processFrame(f, settings); return { n: r.boxes.length, boxes: r.boxes, ratio: r.ratio, warmup: r.warmup }; }); },
    init: (w, h) => initMats(w, h),
    free: () => freeMats(),
    process: (f, s) => processFrame(f, s),
  };
  QA.ready.then(() => { document.getElementById('status').textContent = 'ready'; }, (e) => { document.getElementById('status').textContent = 'error: ' + e.message; });
})();
