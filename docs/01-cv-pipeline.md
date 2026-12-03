# 01 · Computer Vision Pipeline for Webcam Motion Detection

MotionGuard detects **pixel change between video frames**. It does not recognise people, faces or objects. Everything below runs in the browser with OpenCV.js 4.13.0.

> **How these facts were checked.** `docs.opencv.org` puts automated readers behind a Cloudflare challenge, so the OpenCV.js tutorials were read from their **official source files at the `4.13.0` tag** of `opencv/opencv` on GitHub. These files are what the pages at https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html are built from. Function availability was checked against the build's export list, [`platforms/js/opencv_js.config.py`](https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py).

---

## 1. The pipeline at a glance

```
 <video> (webcam)
     │  drawImage → getImageData (RGBA, downscaled e.g. 320×240)
     ▼
 [1] RGBA → Gray            cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
 [2] Denoise                cv.GaussianBlur(gray, blur, ksize, 0)
 [3] Compare to reference   cv.absdiff(blur, reference, diff)        ← frame differencing
       or                   mog2.apply(blur, fgMask)                 ← background subtraction
 [4] Binarise               cv.threshold(diff, mask, T, 255, cv.THRESH_BINARY)
 [5] Clean the mask         cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel)
                            cv.dilate(mask, mask, kernel, anchor, iterations)
 [6] Find blobs             cv.findContours(mask, contours, hierarchy,
                                            cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
 [7] Filter + box           cv.contourArea(c) ≥ minArea → cv.boundingRect(c)
 [8] Score + decide         motion% = cv.countNonZero(mask) / (w·h)
     ▼
 boxes [{x,y,w,h}], score → UI overlay + event logger (IndexedDB)
```

Every function in that diagram is present in the 4.13.0 export list (`cvtColor`, `GaussianBlur`, `absdiff`, `threshold`, `morphologyEx`, `getStructuringElement`, `dilate`, `erode`, `findContours`, `contourArea`, `boundingRect`, `countNonZero`, `resize`, `addWeighted`, `BackgroundSubtractorMOG2`). **`accumulateWeighted` is *not* exported**, which matters for the running-average background (see §3.2).

---

## 2. Step-by-step, with the official signatures

### Step 0: Get a frame into a `cv.Mat`

From the *Getting Started with Videos* tutorial ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_gui/js_video_display/js_video_display.markdown)): draw the `<video>` onto a canvas with `drawImage()`, then copy the canvas pixels into a `CV_8UC4` Mat:

```js
context.drawImage(video, 0, 0, width, height);
src.data.set(context.getImageData(0, 0, width, height).data);
```

`cv.VideoCapture(videoElement)` wraps exactly this, and `cap.read(mat)` requires a Mat that is **`cv.CV_8UC4` and the same size as the video**. `VideoCapture` and `cv.imshow` use `document` internally ([helpers.js](https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js)), so **they cannot be used inside a Web Worker**. In a worker, build the Mat from `ImageData` yourself: `cv.matFromImageData(imageData)`, or `new cv.Mat(h, w, cv.CV_8UC4)` + `mat.data.set(...)` to reuse one buffer.

**Design choice: downscale first.** Processing 320×240 rather than 1280×720 is about 12× fewer pixels. Motion detection does not need fine detail. Scale the boxes back up for display.

### Step 1: Grayscale: `cv.cvtColor(src, dst, code, dstCn = 0)`

The tutorial ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_colorspaces/js_colorspaces.markdown)) says: *"For RGB → Gray conversion we use the code `cv.COLOR_RGBA2GRAY`."* Canvas `ImageData` is RGBA, so use `COLOR_RGBA2GRAY`, not `COLOR_BGR2GRAY`.
*Why:* motion is a brightness change. One channel is 4× less data and makes the difference a single number per pixel.

### Step 2: Gaussian blur: `cv.GaussianBlur(src, dst, ksize, sigmaX, sigmaY = 0, borderType = cv.BORDER_DEFAULT)`

From *Smoothing Images* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_filtering/js_filtering.markdown)): if both sigmas are zero they are computed from `ksize`, and the docs recommend specifying all of `ksize`, `sigmaX` and `sigmaY` for full control. `ksize` must be odd, for example `new cv.Size(5, 5)` … `(21, 21)`.
*Why:* sensor noise and JPEG-like compression flicker make single pixels change on every frame. Blurring removes them before differencing. Larger kernel = fewer false alarms, but small or distant motion is missed.

### Step 3a: Frame differencing: `cv.absdiff(src1, src2, dst)`

`absdiff` gives `|current − reference|` per pixel. Two common references:

| Reference | Behaviour | Trade-off |
|---|---|---|
| **Previous frame** | Detects *change between consecutive frames* | Very simple and adapts instantly. A slow object or the *interior* of a uniform object produces little difference ("ghost edges"). Stops detecting a person who stands still. |
| **Running-average background** | Detects *difference from a learned background* | Catches slow motion and whole objects. Needs a learning rate. A moved chair becomes "motion" until it is absorbed. |

### Step 3b: Running average without `accumulateWeighted`

The C++/Python `cv.accumulateWeighted` is **not exported in 4.13.0's opencv.js**. A practical substitute that *is* exported is `cv.addWeighted(src1, alpha, src2, beta, gamma, dst)`:

```js
// background ← (1-α)·background + α·current     (α ≈ 0.02–0.1)
cv.addWeighted(background, 1 - alpha, blurred, alpha, 0, background);
```

*Limitation:* on an 8-bit Mat this rounds every frame, so with very small α (< ~0.01) the background can stall. Either keep α ≥ 0.02 or keep the background as `CV_32F` (convert with `mat.convertTo(dst, cv.CV_32F)`), at the cost of extra conversions. *(Design choice; verify on your own footage.)*

### Step 3c: Background subtraction: `cv.BackgroundSubtractorMOG2(history = 500, varThreshold = 16, detectShadows = true)`

From the *Background Subtraction* tutorial ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_video/js_bg_subtraction/js_bg_subtraction.markdown)):

* A Gaussian-mixture model (Zivkovic 2004/2006) that *"selects the appropriate number of gaussian distribution for each pixel"* and adapts to illumination change.
* `apply(image, fgmask, learningRate = -1)`: `-1` = automatic, `0` = never update, `1` = reinitialise from the last frame.
* `detectShadows = true` marks shadows (as gray, value 127) and *"decreases the speed a bit"*. For MotionGuard set it to **`false`**, or threshold the mask at > 127 so shadows are not counted.
* **The tutorial notes that the MOG2 instance must be deleted manually** (`fgbg.delete()`).

| | Frame differencing (+ running avg) | MOG2 |
|---|---|---|
| CPU cost | Low | Higher (per-pixel mixture model) |
| Lighting change / flicker | Sensitive | More robust |
| Tunables | blur size, threshold, α | history, varThreshold, learningRate |
| Explainability for a CV exam | Excellent: each step visible | Good: "statistical background model" |

**Recommendation:** make frame differencing the default (it is transparent, fast, and easy to visualise step by step). Offer MOG2 as an "Advanced: adaptive background" toggle.

### Step 4: Threshold: `cv.threshold(src, dst, thresh, maxval, type)`

From *Image Thresholding* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_thresholding/js_thresholding.markdown)). Use `cv.THRESH_BINARY` with `thresh ≈ 20–35` on the 0–255 difference image. This is the main **sensitivity** slider. `cv.THRESH_OTSU` is available but requires a single-channel input and picks a threshold *every frame*. On a frame with no motion it will still split noise into "foreground", so a fixed threshold is better here.

### Step 5: Morphology: `cv.getStructuringElement`, `cv.morphologyEx`, `cv.dilate`, `cv.erode`

From *Morphological Transformations* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_morphological_ops/js_morphological_ops.markdown)):

* `cv.morphologyEx(src, dst, op, kernel, anchor = new cv.Point(-1,-1), iterations = 1, borderType = cv.BORDER_CONSTANT, borderValue = cv.morphologyDefaultBorderValue())`
* **Opening** (`cv.MORPH_OPEN`) = erosion then dilation: *"useful in removing noise"* (isolated white specks).
* **Closing** (`cv.MORPH_CLOSE`) = dilation then erosion: *"useful in closing small holes"*.
* `cv.dilate(..., iterations)` grows blobs so the parts of one moving body merge into one contour.

Typical: `kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5,5))`, then OPEN once and DILATE 2×. Create the kernel **once** and reuse it. It is a `cv.Mat` and must be deleted on shutdown.

### Step 6: Contours: `cv.findContours(image, contours, hierarchy, mode, method, offset)`

From *Contours: Getting Started* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_contours/js_contours_begin/js_contours_begin.markdown)): `image` must be **8-bit single-channel**, where non-zero = 1. `contours` is a `cv.MatVector`, `hierarchy` a `cv.Mat`.

* `cv.RETR_EXTERNAL`: outer contours only. We only want blobs, not holes inside them.
* `cv.CHAIN_APPROX_SIMPLE`: compresses straight segments, so it needs less memory.

### Step 7: Area filter and bounding boxes

From *Contour Features* ([source](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_contours/js_contour_features/js_contour_features.markdown)): `cv.contourArea(contour, oriented = false)` and `cv.boundingRect(points)` → `{x, y, width, height}`. Discard contours below a **minimum area** (e.g. 0.5 % of the frame). This second sensitivity control removes leaves, flicker and noise.

### Step 8: Decide "motion event"

**Design choices** for stable events rather than flicker:

* `motionRatio = cv.countNonZero(mask) / (w*h)`.
* **Trigger** when `motionRatio ≥ triggerRatio` for *N* consecutive frames (e.g. 3).
* **Cooldown**: after saving an event, ignore new triggers for *C* seconds (e.g. 5 s), so one walk-past is one event and not 40.
* **Warm-up**: ignore the first ~1 s after Start while auto-exposure settles and the background initialises.

---

## 3. Complete worker-side frame function (with memory hygiene)

```js
// Long-lived Mats: created once after cv is ready, deleted on 'stop'.
let gray, blur, prev, diff, mask, kernel, hierarchy;
const ksize = new cv.Size(21, 21);   // Size/Point are plain JS values in opencv.js, no delete

function initMats(w, h) {
  gray = new cv.Mat(); blur = new cv.Mat(); diff = new cv.Mat(); mask = new cv.Mat();
  prev = null;
  kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
  hierarchy = new cv.Mat();
}

function processFrame(imageData, s /* settings */) {
  const src = cv.matFromImageData(imageData);          // per-frame Mat
  const contours = new cv.MatVector();                 // per-frame MatVector
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blur, ksize, 0, 0, cv.BORDER_DEFAULT);

    if (!prev) { prev = blur.clone(); return { boxes: [], ratio: 0 }; }  // warm-up
    cv.absdiff(blur, prev, diff);
    cv.addWeighted(prev, 1 - s.alpha, blur, s.alpha, 0, prev);   // running background

    cv.threshold(diff, mask, s.threshold, 255, cv.THRESH_BINARY);
    cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);
    cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), 2);

    const ratio = cv.countNonZero(mask) / (mask.rows * mask.cols);
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const boxes = [];
    const minArea = s.minAreaRatio * mask.rows * mask.cols;
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);                        // get() returns a NEW Mat → delete it
      try {
        if (cv.contourArea(c) >= minArea) {
          const r = cv.boundingRect(c);
          boxes.push({ x: r.x, y: r.y, w: r.width, h: r.height });
        }
      } finally { c.delete(); }
    }
    return { boxes, ratio };
  } finally {
    src.delete();
    contours.delete();
  }
}

function freeMats() {
  for (const m of [gray, blur, prev, diff, mask, kernel, hierarchy]) if (m && !m.isDeleted()) m.delete();
}
```

The official contour samples ([js_contour_features_convexHull.html](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_assets/js_contour_features_convexHull.html)) use the same pattern: `let cnt = contours.get(i); … cnt.delete();` and finally `hierarchy.delete(); contours.delete();`.

> **Note on `clone()` in 4.13.0.** `helpers.js` overrides `Mat.prototype.clone` with OpenCV's deep `mat_clone()` once the runtime initialises, because Emscripten ≥ 3.1.71 added a *shallow* `ClassHandle.clone()` ([helpers.js](https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js), opencv/opencv#26643). Call `clone()` only after `onRuntimeInitialized` has run, which is always true if you wait for `cv` to be ready.

---

## 4. Parameters the UI should expose

| Setting | Maps to | Default | Effect of increasing |
|---|---|---|---|
| Sensitivity | `threshold` (inverted in UI) | 25 | Fewer pixels count as changed |
| Minimum object size | `minAreaRatio` | 0.005 | Small motion ignored |
| Blur strength | `ksize` (odd) | 21 | Less noise, less detail |
| Background adaptation | `alpha` | 0.05 | Background absorbs changes faster |
| Trigger frames | consecutive frames | 3 | Fewer, more certain events |
| Cooldown | seconds | 5 | Fewer duplicate events |
| Processing size | width | 320 | More accurate, slower |
| Processing rate | FPS cap | 10–15 | More responsive, more CPU |

## 5. Limitations to state honestly

* **Lighting changes** (lights on/off, clouds, monitor glow) change many pixels. MOG2 copes better. A "global change > 60 % → treat as lighting, re-learn background" rule helps. *(Design choice.)*
* **Camera auto-exposure / auto-white-balance** causes false triggers at start-up, so use a warm-up period.
* **Moving camera** (laptop lid bumped, phone in hand): everything moves. Frame differencing assumes a static camera.
* **Shadows and reflections** are detected as motion unless MOG2 `detectShadows` is used and shadow pixels (127) are excluded.
* **Small or distant objects** may fall under the area filter. **Uniform-coloured objects** produce differences only at their edges with previous-frame differencing.
* **Overlapping people** merge into one box after dilation. This is not object tracking or counting.
* **It is not a security system.** Browser tabs throttle in the background, laptops sleep, and the user can stop it. Say so in the UI.

## Sources

* OpenCV.js tutorial index (rendered): https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html
* Tutorial sources at tag 4.13.0: https://github.com/opencv/opencv/tree/4.13.0/doc/js_tutorials
  * Video: `js_gui/js_video_display` · Colour spaces: `js_imgproc/js_colorspaces` · Smoothing: `js_imgproc/js_filtering` · Thresholding: `js_imgproc/js_thresholding` · Morphology: `js_imgproc/js_morphological_ops` · Contours: `js_imgproc/js_contours/*` · Background subtraction: `js_video/js_bg_subtraction` · Arithmetic: `js_core/js_image_arithmetics`
* Exported functions: https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
* JS helpers (`matFromImageData`, `imshow`, `VideoCapture`, `clone` fix): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js
