# Thresholding

**Sources**
- JS tutorial: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_thresholding/js_thresholding.markdown
- Reference (types, Otsu/Triangle restrictions): https://docs.opencv.org/4.13.0/d7/d1b/group__imgproc__misc.html

## API (Sourced)
```js
cv.threshold(src, dst, thresh, maxval, type);   // returns the threshold used (useful with Otsu)
cv.adaptiveThreshold(src, dst, maxValue, adaptiveMethod, thresholdType, blockSize, C);
```
- Types: `THRESH_BINARY` (v > thresh → maxval, else 0), `THRESH_BINARY_INV`, `THRESH_TRUNC`, `THRESH_TOZERO`, `THRESH_TOZERO_INV`; flags `THRESH_OTSU` / `THRESH_TRIANGLE` (8-bit single channel only) pick `thresh` automatically.
- `adaptiveThreshold`: `ADAPTIVE_THRESH_MEAN_C` or `ADAPTIVE_THRESH_GAUSSIAN_C`, `blockSize` odd ≥ 3; for uneven illumination of *one image*, not for a diff image.
- In-place (`src === dst`) is allowed.

## For motion masks
- Input is a **difference** image (0 = no change), so a fixed `THRESH_BINARY` with `thresh ≈ 20–35` on blurred gray is the usual choice; the threshold is the "sensitivity" slider (lower = more sensitive). **Design choice:** default 25, range 5–100.
- Otsu on a diff image is unreliable: on a static frame it still splits pure noise into two classes and invents motion. Don't use it here.
- MOG2 masks: threshold > 127 to remove shadows (see background-subtraction.md).
- Strict `>`: with `thresh = 25` a difference of exactly 25 is 0.
