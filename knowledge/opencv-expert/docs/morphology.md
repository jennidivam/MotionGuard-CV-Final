# Morphology (clean the mask)

**Sources**
- JS tutorial with signatures: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_morphological_ops/js_morphological_ops.markdown
- Reference: https://docs.opencv.org/4.13.0/d4/d86/group__imgproc__filter.html

## API (Sourced)
```js
const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)); // or MORPH_RECT / MORPH_CROSS
cv.erode(src, dst, kernel, anchor = new cv.Point(-1,-1), iterations = 1);
cv.dilate(src, dst, kernel, anchor = new cv.Point(-1,-1), iterations = 1);
cv.morphologyEx(src, dst, op, kernel, anchor = new cv.Point(-1,-1), iterations = 1);
// op: MORPH_OPEN (erode→dilate), MORPH_CLOSE (dilate→erode), MORPH_GRADIENT, MORPH_TOPHAT, MORPH_BLACKHAT
kernel.delete();   // the kernel is a cv.Mat
```
`new cv.Mat()` as kernel means a 3×3 rectangle (tutorial). All work in place.

## For motion masks (Design choice, used in examples 01 and 02)
1. **OPEN** with a small kernel (3–5 px): removes isolated noise specks smaller than the kernel.
2. **DILATE** (1–3 iterations) or **CLOSE**: joins the fragments of one moving person (arms, legs, torso) into one blob so one box is drawn instead of several.
- Order matters: open first, otherwise dilation also grows the noise.
- Create the kernel **once** (in `init`) and delete it in `free`; don't allocate per frame.
- Bigger kernel / more iterations cost time ∝ kernel area × iterations; at 320×240 this is cheap.
- Example 01: prev-frame differencing produced two edge blobs per square; more dilation merges them.
