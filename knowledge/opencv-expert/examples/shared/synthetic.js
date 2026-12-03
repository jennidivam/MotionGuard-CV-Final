/* Deterministic synthetic "webcam" frames for testing OpenCV.js pipelines without a camera.
 * makeFrame(t, opts) → ImageData (RGBA). Background = flat gray + seeded sensor noise;
 * one bright square moves right by `speed` px per frame; optional darker "shadow" rectangle.
 * Works on the main thread and in workers (uses OffscreenCanvas).
 */
var Synthetic = (function () {
  function makeFrame(t, o = {}) {
    const W = o.width ?? 320, H = o.height ?? 240, bgLevel = o.bg ?? 100, noise = o.noise ?? 6;
    const canvas = new OffscreenCanvas(W, H);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = `rgb(${bgLevel},${bgLevel},${bgLevel})`;
    ctx.fillRect(0, 0, W, H);
    if (o.square !== false && t >= (o.startAt ?? 0)) {
      const s = o.size ?? 40, x = (o.x0 ?? 20) + (t - (o.startAt ?? 0)) * (o.speed ?? 8), y = o.y ?? 100;
      ctx.fillStyle = 'rgb(240,240,240)';
      ctx.fillRect(x, y, s, s);
    }
    if (o.shadow && t >= (o.startAt ?? 0)) {             // a darker copy of the background
      const v = o.shadow.level, x = o.shadow.x0 + (t - (o.startAt ?? 0)) * (o.speed ?? 8);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, o.shadow.y, o.shadow.w, o.shadow.h);
    }
    const img = ctx.getImageData(0, 0, W, H);
    let seed = (t + 1) * 2654435761 >>> 0;              // LCG noise, same every run
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = ((seed >>> 24) % (2 * noise + 1)) - noise;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; // Uint8ClampedArray clamps
    }
    return img;
  }
  /** Rectangle of the moving square at frame t (for assertions). */
  function squareRect(t, o = {}) {
    const s = o.size ?? 40;
    return { x: (o.x0 ?? 20) + (t - (o.startAt ?? 0)) * (o.speed ?? 8), y: o.y ?? 100, w: s, h: s };
  }
  return { makeFrame, squareRect };
})();
