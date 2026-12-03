// Map boxes from processing space onto a <video> displayed with object-fit: contain,
// and draw them on an overlay <canvas> sized for devicePixelRatio.

/** Where the video picture sits inside its element box (object-fit: contain, centred). */
export function containRect(boxW, boxH, videoW, videoH) {
  const s = Math.min(boxW / videoW, boxH / videoH);
  const w = videoW * s, h = videoH * s;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h, scale: s };
}

/** Convert one box from processing pixels to CSS pixels in the element box. */
export function mapBox(box, procSize, videoSize, elemSize) {
  const r = containRect(elemSize.w, elemSize.h, videoSize.w, videoSize.h);
  const kx = videoSize.w / procSize.w, ky = videoSize.h / procSize.h; // processing -> intrinsic
  return {
    x: r.x + box.x * kx * r.scale,
    y: r.y + box.y * ky * r.scale,
    w: box.w * kx * r.scale,
    h: box.h * ky * r.scale,
  };
}

/** Size the canvas backing store for HiDPI; afterwards draw in CSS pixels. */
export function fitCanvas(canvas, cssW, cssH, dpr = window.devicePixelRatio || 1) {
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Clear and draw boxes: dark 4px under bright 2px so they show on any scene. */
export function drawBoxes(ctx, video, boxes, procSize) {
  const elem = { w: video.clientWidth, h: video.clientHeight };
  const vid = { w: video.videoWidth, h: video.videoHeight };
  ctx.clearRect(0, 0, elem.w, elem.h);
  if (!vid.w || !vid.h) return [];
  const mapped = boxes.map(b => mapBox(b, procSize, vid, elem));
  for (const [color, width] of [['#000000', 4], ['#ffd400', 2]]) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    for (const m of mapped) ctx.strokeRect(m.x, m.y, m.w, m.h);
  }
  return mapped;
}
