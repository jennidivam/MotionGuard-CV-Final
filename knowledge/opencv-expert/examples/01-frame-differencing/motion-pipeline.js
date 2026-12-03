/* MotionGuard motion pipeline: frame differencing against a running-average background.
 * OpenCV.js 4.13.0. Plain script (no export) so it works on the main thread AND in a classic
 * worker via importScripts('motion-pipeline.js'). Needs no DOM.
 *
 * API: MotionPipeline.init()  ·  MotionPipeline.process(imageData, settings) → {boxes, ratio, warmup}
 *      MotionPipeline.free()  ·  MotionPipeline.debug() → {gray, diff, mask} (read-only, do not delete)
 * settings: { blurSize: odd int, alpha: 0..1 (1 = previous-frame differencing), threshold: 0..255,
 *             minAreaRatio: 0..1, dilateIterations: int }
 */
var MotionPipeline = (function () {
  let gray = null, blur = null, bg = null, diff = null, mask = null, kernel = null, hierarchy = null;

  function init() {
    free();
    gray = new cv.Mat(); blur = new cv.Mat(); diff = new cv.Mat(); mask = new cv.Mat();
    hierarchy = new cv.Mat();
    kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)); // created once, reused
    bg = null;                                                              // set on first frame
  }

  function process(imageData, s) {
    const src = cv.matFromImageData(imageData);   // per-frame Mat → deleted in finally
    const contours = new cv.MatVector();          // per-frame MatVector → deleted in finally
    try {
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);                       // 1 channel
      cv.GaussianBlur(gray, blur, new cv.Size(s.blurSize, s.blurSize), 0, 0, cv.BORDER_DEFAULT);

      if (bg === null) { bg = blur.clone(); return { boxes: [], ratio: 0, warmup: true }; }

      cv.absdiff(blur, bg, diff);                                        // |current − background|
      cv.addWeighted(bg, 1 - s.alpha, blur, s.alpha, 0, bg);            // running average update

      cv.threshold(diff, mask, s.threshold, 255, cv.THRESH_BINARY);     // binary motion mask
      cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);               // remove specks
      cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), s.dilateIterations); // merge parts

      const area = mask.rows * mask.cols;
      const ratio = cv.countNonZero(mask) / area;

      cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      const boxes = [];
      const minArea = s.minAreaRatio * area;
      for (let i = 0; i < contours.size(); i++) {
        const c = contours.get(i);                // get() returns a NEW Mat → must delete
        try {
          if (cv.contourArea(c) >= minArea) {
            const r = cv.boundingRect(c);
            boxes.push({ x: r.x, y: r.y, w: r.width, h: r.height });
          }
        } finally { c.delete(); }
      }
      boxes.sort((a, b) => b.w * b.h - a.w * a.h); // largest first
      return { boxes, ratio, warmup: false };
    } finally {
      src.delete();
      contours.delete();
    }
  }

  function free() {
    for (const m of [gray, blur, bg, diff, mask, kernel, hierarchy]) {
      if (m && !m.isDeleted()) m.delete();
    }
    gray = blur = bg = diff = mask = kernel = hierarchy = null;
  }

  function debug() { return { gray, diff, mask }; }

  return { init, process, free, debug };
})();
