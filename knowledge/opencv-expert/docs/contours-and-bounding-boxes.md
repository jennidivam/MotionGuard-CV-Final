# Contours and bounding boxes

**Sources**
- Getting started: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_contours/js_contours_begin/js_contours_begin.markdown
- Features (area, boundingRect, minAreaRect): https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_contours/js_contour_features/js_contour_features.markdown
- Hierarchy / retrieval modes: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_contours/js_contours_hierarchy/js_contours_hierarchy.markdown
- Reference: https://docs.opencv.org/4.13.0/d3/dc0/group__imgproc__shape.html

## API (Sourced)
```js
const contours = new cv.MatVector(), hierarchy = new cv.Mat();
cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
for (let i = 0; i < contours.size(); i++) {
  const c = contours.get(i);                 // returns a new cv.Mat → delete it
  try {
    const area = cv.contourArea(c);          // pixels² (polygon area)
    const r = cv.boundingRect(c);            // plain JS object {x, y, width, height}: no delete
  } finally { c.delete(); }
}
contours.delete(); hierarchy.delete();
```
- Input: 8-bit single-channel binary image; non-zero = foreground. Since OpenCV 3.2 the source is **not modified**.
- `RETR_EXTERNAL`: only outer contours: one per blob, holes ignored. Right for motion boxes.
- `CHAIN_APPROX_SIMPLE`: stores only end points of straight runs: less memory, same box.
- `cv.drawContours` / `cv.rectangle` draw into a Mat; in MotionGuard the worker returns boxes and the main thread draws them on an overlay canvas (worker has no DOM).

## Filtering and output (Design choice)
- Minimum area: `minAreaRatio × rows × cols` (default 0.5 % of the frame) drops small blobs (leaves, noise).
- Sort largest first and cap the count (e.g. 10) to keep the message small.
- Scale boxes back if detection ran on a downscaled frame: `x·(videoWidth/procWidth)`.
- Optional: merge overlapping boxes; `cv.minAreaRect` for rotated boxes (returns a RotatedRect object).
- Example 01 returns `{x, y, w, h}` objects, verified to cover the moving square.
