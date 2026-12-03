/* MotionGuard · cv-pipeline.js · motion-detection pipeline (OpenCV.js 4.13.0)
 * Owner: Iris (opencv-expert). Contract A in knowledge/orchestrator/build-brief.md.
 *
 * Classic script (no export, no DOM). Loading it (importScripts) only defines four globals and touches
 * nothing in `cv`, so it may be loaded before the OpenCV runtime is ready. The FUNCTIONS, however, must
 * only be called after the runtime is initialised (Module.onRuntimeInitialized / cv.then).
 *
 *   initMats(width, height)            allocate the long-lived objects for this processing size
 *   processFrame(imageData, settings)  → { boxes:[{x,y,w,h}], ratio, warmup }
 *   freeMats()                         delete everything (idempotent)
 *   pipelineStats()                    → { liveMats, frameMats }
 *
 * processFrame() initialises by itself when initMats() was not called (or failed) or when the frame
 * size differs from the current one. The worker relies on this lazy re-init; the first such frame
 * is a warm-up frame.
 *
 * What one frame goes through (method 'diff'):
 *   RGBA frame → gray (1 channel) → Gaussian blur (noise gone, edges soft)
 *   → |blur − background| (bright where something changed) → background ← running average
 *   → threshold (white = changed more than `threshold` gray levels) → Focus Zone cut
 *   → OPEN (specks removed) → DILATE (parts of one body merged) → Focus Zone cut
 *   → external contours → area filter → bounding boxes.
 * Method 'mog2' replaces the gray/blur/absdiff/threshold steps with a per-pixel Gaussian-mixture
 * background model on the RGB frame; its mask is thresholded at > 127 so shadows (127) are dropped.
 *
 * Privacy: this file only reads the pixels it is handed and returns numbers. No network, no storage.
 */
(function (root) {
  'use strict';

  // ---- constants (Design choices; measured values are in knowledge/opencv-expert/tuning-notes.md)
  var DEFAULTS = { method: 'diff', threshold: 25, minAreaRatio: 0.005, blurSize: 11, alpha: 0.05,
                   dilateIterations: 2, roi: null };
  var MAX_BOXES = 20;
  var KERNEL_SIZE = 5;            // one 5×5 ellipse, shared by OPEN and DILATE
  var GUARD_RATIO = 0.6;          // > 60 % of the FULL frame changed at once = lighting, not motion
  var MOG2_HISTORY = 500, MOG2_VAR_THRESHOLD = 16, MOG2_SHADOWS = true;
  var MOG2_WARMUP_FRAMES = 15;    // frames fed to a fresh MOG2 model before its mask is trusted
  var MOG2_SHADOW_CUT = 127;      // mask values: 0 background, 127 shadow, 255 foreground
  var MIN_ROI_PX = 8;             // a Focus Zone thinner than this (processing px) is ignored

  // ---- long-lived objects (allocated in initMats, deleted in freeMats)
  var L = null;                   // { src, gray, blur, blurF, bgF, diffF, mask, roiMask, rgb, fg,
                                  //   hierarchy, kernel, mog2 }
  var W = 0, H = 0;
  var bgSeeded = false;           // 'diff': does bgF hold a background yet?
  var mogFrames = 0;              // 'mog2': frames fed to the current model
  var lastMethod = null;
  var roiKey = '';                // which rectangle roiMask currently holds ('' = none)
  var frameMats = 0;              // per-frame objects alive right now (must be 0 between frames)

  // ---- settings validation: bad input falls back to a safe value instead of crashing OpenCV
  function num(v, lo, hi, fallback) {
    var n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
    if (!isFinite(n)) return fallback;
    return n < lo ? lo : (n > hi ? hi : n);
  }

  function normalizeSettings(s) {
    s = (s && typeof s === 'object') ? s : {};
    var blur = Math.round(num(s.blurSize, 3, 31, DEFAULTS.blurSize));
    if (blur % 2 === 0) blur = blur + 1 > 31 ? blur - 1 : blur + 1;   // GaussianBlur needs an odd size
    return {
      method: s.method === 'mog2' ? 'mog2' : 'diff',
      threshold: num(s.threshold, 5, 100, DEFAULTS.threshold),
      minAreaRatio: num(s.minAreaRatio, 0.0005, 0.1, DEFAULTS.minAreaRatio),
      blurSize: blur,
      alpha: num(s.alpha, 0.01, 1, DEFAULTS.alpha),
      dilateIterations: Math.round(num(s.dilateIterations, 0, 5, DEFAULTS.dilateIterations)),
      roi: roiToPixels(s.roi)
    };
  }

  /** Normalized {x,y,w,h} (0..1) → integer pixel rect inside the frame, or null (= whole frame). */
  function roiToPixels(r) {
    if (!r || typeof r !== 'object') return null;
    var x = num(r.x, 0, 1, NaN), y = num(r.y, 0, 1, NaN), w = num(r.w, 0, 1, NaN), h = num(r.h, 0, 1, NaN);
    if (!(x === x && y === y && w === w && h === h)) return null;     // any NaN
    var x0 = Math.round(x * W), y0 = Math.round(y * H);
    var x1 = Math.min(W, Math.round((x + w) * W)), y1 = Math.min(H, Math.round((y + h) * H));
    if (x1 - x0 < MIN_ROI_PX || y1 - y0 < MIN_ROI_PX) return null;    // degenerate zone → ignore it
    if (x0 === 0 && y0 === 0 && x1 === W && y1 === H) return null;    // whole frame
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** OpenCV C++ exceptions arrive as a number (a pointer). Turn them into a readable Error. */
  function toError(e) {
    if (typeof e === 'number' && root.cv && typeof cv.exceptionFromPtr === 'function') {
      try { return new Error('OpenCV: ' + cv.exceptionFromPtr(e).msg); } catch (_) { /* fall through */ }
    }
    if (e instanceof Error) return e;
    var text = (e && typeof e === 'object' && (e.message || e.msg)) || String(e);
    return new Error('cv-pipeline: ' + text);
  }

  function newMog2() { return new cv.BackgroundSubtractorMOG2(MOG2_HISTORY, MOG2_VAR_THRESHOLD, MOG2_SHADOWS); }

  /** Forget the learned background (both methods). The next frame(s) are warm-up. */
  function resetBackground() {
    bgSeeded = false;
    var fed = mogFrames > 0;
    mogFrames = 0;
    if (L && fed) {
      // MOG2 exposes only the constructor and apply() in this build, so "reset" = a fresh object.
      // This also releases the old model's memory when the user switches back to 'diff'.
      // A model that was never fed is still fresh: 'diff'-mode guard resets must not churn it.
      var fresh = newMog2();
      if (L.mog2 && !L.mog2.isDeleted()) L.mog2.delete();
      L.mog2 = fresh;
    }
  }

  /** Paint roiMask: 255 inside the Focus Zone, 0 outside. Redone only when the zone changes. */
  function ensureRoiMask(roi) {
    var key = roi.x + ',' + roi.y + ',' + roi.w + ',' + roi.h;
    if (key === roiKey) return;
    L.roiMask.setTo(new cv.Scalar(0));
    cv.rectangle(L.roiMask, new cv.Point(roi.x, roi.y), new cv.Point(roi.x + roi.w - 1, roi.y + roi.h - 1),
                 new cv.Scalar(255), cv.FILLED);
    roiKey = key;
  }

  // ------------------------------------------------------------------------------------------
  function initMats(width, height) {
    width = Math.floor(Number(width)); height = Math.floor(Number(height));
    if (!(width >= 16 && height >= 16 && width <= 4096 && height <= 4096)) {
      throw new Error('cv-pipeline: initMats(width, height) needs 16..4096, got ' + width + '×' + height);
    }
    freeMats();
    var o = {};
    L = o;                                  // assigned first: if an allocation throws, freeMats() cleans up
    try {
      o.src = new cv.Mat(height, width, cv.CV_8UC4);      // the RGBA frame is copied into this each time
      o.gray = new cv.Mat(height, width, cv.CV_8UC1);
      o.blur = new cv.Mat(height, width, cv.CV_8UC1);
      o.blurF = new cv.Mat(height, width, cv.CV_32FC1);   // float copies: see the note in diffMask()
      o.bgF = new cv.Mat(height, width, cv.CV_32FC1);
      o.diffF = new cv.Mat(height, width, cv.CV_32FC1);
      o.mask = new cv.Mat(height, width, cv.CV_8UC1);
      o.roiMask = new cv.Mat(height, width, cv.CV_8UC1);
      o.rgb = new cv.Mat(height, width, cv.CV_8UC3);      // MOG2 input
      o.fg = new cv.Mat(height, width, cv.CV_8UC1);       // MOG2 raw mask (0 / 127 / 255)
      o.hierarchy = new cv.Mat();
      o.kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(KERNEL_SIZE, KERNEL_SIZE));
      o.mog2 = newMog2();                                 // cheap until the first apply()
    } catch (e) {
      freeMats();
      throw toError(e);
    }
    W = width; H = height;
    bgSeeded = false; mogFrames = 0; lastMethod = null; roiKey = '';
  }

  function freeMats() {
    if (L) {
      for (var k in L) {
        var m = L[k];
        if (m && typeof m.delete === 'function' && !m.isDeleted()) m.delete();
        L[k] = null;
      }
    }
    L = null; W = 0; H = 0;
    bgSeeded = false; mogFrames = 0; lastMethod = null; roiKey = '';
  }

  function pipelineStats() {
    var n = 0;
    if (L) for (var k in L) { if (L[k] && !L[k].isDeleted()) n++; }
    return { liveMats: n, frameMats: frameMats };
  }

  // ---- step 3, method 'diff': mask = |blur − running-average background| > threshold
  // Returns false while the background is being seeded.
  function diffMask(s) {
    cv.cvtColor(L.src, L.gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(L.gray, L.blur, new cv.Size(s.blurSize, s.blurSize), 0, 0, cv.BORDER_DEFAULT);
    // The background is kept in 32-bit float. On an 8-bit Mat, addWeighted rounds every frame, so a
    // lighting change smaller than 0.5/alpha gray levels (10 levels at alpha 0.05) is never absorbed
    // and shows as permanent "motion" at high sensitivity.
    L.blur.convertTo(L.blurF, cv.CV_32F);
    if (!bgSeeded) { L.blurF.copyTo(L.bgF); bgSeeded = true; return false; }
    cv.absdiff(L.blurF, L.bgF, L.diffF);                              // BEFORE the update below
    cv.addWeighted(L.bgF, 1 - s.alpha, L.blurF, s.alpha, 0, L.bgF);   // bg ← (1−α)·bg + α·frame
    cv.threshold(L.diffF, L.diffF, s.threshold, 255, cv.THRESH_BINARY);
    L.diffF.convertTo(L.mask, cv.CV_8U);
    return true;
  }

  // ---- step 3, method 'mog2': mask = MOG2 foreground (255) without shadows (127)
  function mog2Mask() {
    cv.cvtColor(L.src, L.rgb, cv.COLOR_RGBA2RGB);                     // constant alpha must not be modelled
    L.mog2.apply(L.rgb, L.fg);                                        // learningRate −1 = automatic
    mogFrames++;
    if (mogFrames <= MOG2_WARMUP_FRAMES) return false;
    cv.threshold(L.fg, L.mask, MOG2_SHADOW_CUT, 255, cv.THRESH_BINARY);
    return true;
  }

  function processFrame(imageData, settings) {
    if (!imageData || !imageData.data || !(imageData.width > 0) || !(imageData.height > 0) ||
        imageData.data.length !== imageData.width * imageData.height * 4) {
      throw new Error('cv-pipeline: processFrame needs an RGBA ImageData');
    }
    if (!L || imageData.width !== W || imageData.height !== H) initMats(imageData.width, imageData.height);
    var s = normalizeSettings(settings);
    var contours = null;
    try {
      if (s.method !== lastMethod) {                                  // method change → new background
        if (lastMethod !== null) resetBackground();
        lastMethod = s.method;
      }
      L.src.data.set(imageData.data);                                 // JS → Wasm heap copy, no allocation

      var ready = s.method === 'mog2' ? mog2Mask() : diffMask(s);
      if (!ready) return { boxes: [], ratio: 0, warmup: true };

      // Global-illumination guard. Measured on the FULL frame, before the Focus Zone and before
      // dilation: when most of the picture changes in one frame (auto-exposure step, a lamp switched
      // on, the camera bumped) it is not an object moving. Re-seed the background from this frame
      // and report nothing; the frame counts as warm-up.
      if (cv.countNonZero(L.mask) > GUARD_RATIO * W * H) {
        resetBackground();
        return { boxes: [], ratio: 0, warmup: true };
      }

      var area = W * H;
      if (s.roi) {
        ensureRoiMask(s.roi);
        cv.bitwise_and(L.mask, L.roiMask, L.mask);                    // motion outside the zone is ignored
        area = s.roi.w * s.roi.h;
      }
      cv.morphologyEx(L.mask, L.mask, cv.MORPH_OPEN, L.kernel);       // remove specks
      if (s.dilateIterations > 0) {
        cv.dilate(L.mask, L.mask, L.kernel, new cv.Point(-1, -1), s.dilateIterations); // merge parts
        if (s.roi) cv.bitwise_and(L.mask, L.roiMask, L.mask);         // dilation must not leave the zone
      }
      var ratio = cv.countNonZero(L.mask) / area;

      contours = new cv.MatVector(); frameMats++;
      cv.findContours(L.mask, contours, L.hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      var minArea = s.minAreaRatio * area;
      var boxes = [];
      for (var i = 0, n = contours.size(); i < n; i++) {
        var c = contours.get(i); frameMats++;                         // get() returns a NEW Mat
        try {
          if (cv.contourArea(c) >= minArea) {
            var r = cv.boundingRect(c);                               // plain object, no delete
            boxes.push({ x: r.x, y: r.y, w: r.width, h: r.height });
          }
        } finally { c.delete(); frameMats--; }
      }
      boxes.sort(function (a, b) { return b.w * b.h - a.w * a.h; });  // largest first
      if (boxes.length > MAX_BOXES) boxes.length = MAX_BOXES;
      return { boxes: boxes, ratio: ratio, warmup: false };
    } catch (e) {
      throw toError(e);
    } finally {
      if (contours) { try { contours.delete(); } finally { frameMats--; } }
    }
  }

  root.initMats = initMats;
  root.processFrame = processFrame;
  root.freeMats = freeMats;
  root.pipelineStats = pipelineStats;
})(typeof self !== 'undefined' ? self : this);
