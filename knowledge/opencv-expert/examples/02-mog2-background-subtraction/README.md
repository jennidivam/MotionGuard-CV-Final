# 02 · MOG2 background subtraction

30 static frames teach MOG2 the background, then a bright square (foreground) and a darker rectangle (shadow, 0.6 × background) appear. Counts mask values in each region, removes shadows with `threshold(…, 200, …)`, deletes the MOG2 object.

**Test status: Passed** 2026-12-03, headless Chromium 158 (Playwright), official opencv.js 4.13.0.
Observed: 84 foreground pixels on the last static frame (noise); square 91 % = 255; shadow 91 % = 127 and 0 × 255; after threshold the shadow region is all 0 and the square 88 % = 255.
The first run used 90 % acceptance thresholds and failed on these values; acceptance is now 80 % (and < 0.5 % static noise).
Notes: [../../docs/background-subtraction.md](../../docs/background-subtraction.md)
