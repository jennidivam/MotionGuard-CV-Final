# Background subtraction with MOG2

**Sources**
- JS tutorial: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_video/js_bg_subtraction/js_bg_subtraction.markdown
- Header (parameters, shadow semantics, Tau 0.5): https://github.com/opencv/opencv/blob/4.13.0/modules/video/include/opencv2/video/background_segm.hpp
- JS binding whitelist: `'BackgroundSubtractorMOG2': ['BackgroundSubtractorMOG2', 'apply']` in https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
- Papers: Zivkovic 2004 (ICPR), Zivkovic & van der Heijden 2006 (Pattern Recognition Letters).

## API in OpenCV.js 4.13.0 (Sourced)
```js
const mog2 = new cv.BackgroundSubtractorMOG2(history = 500, varThreshold = 16, detectShadows = true);
mog2.apply(image, fgmask, learningRate = -1);   // −1 = automatic (≈ 1/min(frames seen, history))
mog2.delete();                                    // "should be deleted manually" (tutorial note)
```
Only the constructor and `apply` are bound: **no** `setShadowThreshold`, `getBackgroundImage`, `setVarThreshold`… Re-create the object to change parameters.

## Mask values (Sourced)
- `0` background, `255` foreground, `127` shadow (when `detectShadows`).
- A shadow is "a darker version of the background": brightness ratio within [Tau, 1] with Tau = 0.5 and similar chromaticity.
- To ignore shadows: `cv.threshold(fgmask, mask, 200, 255, cv.THRESH_BINARY)` (anything 127..254 works).

## Practical notes
- Feed **RGB or gray**, not RGBA: the tutorial passes RGBA, but the constant alpha channel takes part in the per-channel model. **Design choice:** `cvtColor(RGBA2RGB)` (example 02) or gray (cheaper, but shadow detection then uses only brightness).
- Learning: it needs some frames of a static scene. In example 02, 30 static frames left 84 noise pixels (0.1 %) at the last static frame.
- `varThreshold` higher → fewer false positives, less sensitivity. `history` larger → slower adaptation (a person standing still is absorbed after roughly that many frames).
- Cost: noticeably heavier than differencing per frame. **Verify** on the target laptop with `performance.now()` before making it the default.

## Observed (example 02, 2026-12-03, Chromium 158)
Bg 100, "person" 240, "shadow" 60 (ratio 0.6). Last frame, 2 px inset regions:
- square: 1182 × 255, 8 × 127, 106 × 0 (91 % foreground)
- shadow: 525 × 127, 51 × 0, **0 × 255** (91 % shadow)
- after threshold 200 + open 3×3: shadow region fully 0; square 88 % foreground.
- Example: [`../examples/02-mog2-background-subtraction/`](../examples/02-mog2-background-subtraction/)
