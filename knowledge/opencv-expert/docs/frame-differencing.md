# Frame differencing (and a running-average background)

**Sources**
- `cv.absdiff`, `cv.addWeighted`, `cv.countNonZero` are exported: https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py (core list). `accumulateWeighted` is **not** exported.
- `absdiff` / `addWeighted` reference: https://docs.opencv.org/4.13.0/d2/de8/group__core__array.html
- Colour conversion and blur: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_colorspaces/js_colorspaces.markdown, https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_filtering/js_filtering.markdown
- Project research: [`docs/01-cv-pipeline.md`](../../../docs/01-cv-pipeline.md)

## Idea
Motion = pixels that differ from a reference. Two references:
1. **Previous frame** (`alpha = 1`): diff_t = |I_t − I_{t−1}|. Very reactive; a moving object shows as two "edges" (leading and trailing); a person who stops disappears immediately.
2. **Running average** `B ← (1−α)·B + α·I` (`α ≈ 0.02–0.1`): adapts to slow lighting change; a moving object leaves a short "ghost trail" because B still contains its old position. Since `accumulateWeighted` is not in the JS build, use `cv.addWeighted(bg, 1-α, blur, α, 0, bg)`. **Keep `bg` in `CV_32F`** (`blur.convertTo(blurF, cv.CV_32F)`, threshold the float diff, `convertTo(mask, cv.CV_8U)`): on an 8-bit Mat the update is rounded every frame, so a change smaller than 0.5/α gray levels (10 at α 0.05) is never absorbed and shows as permanent motion at low thresholds. `public/js/cv-pipeline.js` does this (measured in [`../tuning-notes.md`](../tuning-notes.md)); example 01 still uses the simpler 8-bit form.

## Pipeline (one frame)
```
RGBA ImageData → matFromImageData → cvtColor(RGBA2GRAY) → GaussianBlur(k×k, k odd; 11 at 320 px wide, see ../tuning-notes.md)
   → first frame: bg = blur.clone()  (warm-up, no detection)
   → absdiff(blur, bg, diff) → addWeighted(bg,1-α,blur,α,0,bg)
   → threshold(diff, mask, T, 255, THRESH_BINARY)  → morphology → contours → boxes
```
- Grayscale: motion doesn't need colour, 4× less data.
- Blur suppresses sensor noise before differencing; bigger kernel = fewer false specks, less detail.
- Order matters: compute `absdiff` **before** updating `bg`, otherwise the current frame is partly in its own reference.
- Motion ratio = `countNonZero(mask) / (rows·cols)`; a cheap "is anything moving" signal for event triggering.

## Observed on synthetic frames (example 01, 2026-12-03)
320×240, noise ±6, 40 px square moving 8 px/frame, blur 21, threshold 25:
- static scene: 0 boxes;
- running average (α 0.05): one 141×54 box covering the square plus its trail, ratio ≈ 0.087;
- previous frame (α 1): two 22×52 boxes (leading/trailing edges) that together cover the square, ratio ≈ 0.027.
**Design choice:** MotionGuard defaults to the running average and merges boxes with dilation.

## Pitfalls
- Auto-exposure on webcams changes global brightness → whole-frame "motion". Mitigate with a max-ratio guard (ignore frames where ratio > ~0.6) and re-seed `bg`.
- Resolution change → reset (`init()`), since `bg` has the old size.
- Example: [`../examples/01-frame-differencing/`](../examples/01-frame-differencing/)
