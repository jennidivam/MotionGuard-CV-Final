// Overlay canvas on top of the <video>: bounding boxes (scaled from processing size, object-fit aware),
// the Focus Zone (drawn by dragging, pointer events, touch friendly) and the review-dialog box drawing.
// Maths follows knowledge/ui-designer/docs/overlay-canvas-over-video.md (tested example: overlay-object-fit).
// Owner: Uma.

const BOX_UNDER = '#000000';
const BOX_OVER = '#ffd400';
const ZONE_COLOR = '#00e5ff';
const MIN_ZONE = 0.04; // a drag smaller than 4 % of the picture in either direction is a tap, not a zone

/** Where a picture of vw x vh sits inside a box of boxW x boxH with object-fit: contain, centred. */
export function containRect(boxW, boxH, vw, vh) {
  if (!vw || !vh || !boxW || !boxH) return { x: 0, y: 0, w: boxW, h: boxH, scale: 1 };
  const s = Math.min(boxW / vw, boxH / vh);
  const w = vw * s;
  const h = vh * s;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h, scale: s };
}

/** Box in processing pixels -> CSS pixels inside the element box. */
export function mapBox(box, proc, vid, elem) {
  const r = containRect(elem.w, elem.h, vid.w, vid.h);
  const kx = vid.w / proc.w;
  const ky = vid.h / proc.h;
  return { x: r.x + box.x * kx * r.scale, y: r.y + box.y * ky * r.scale, w: box.w * kx * r.scale, h: box.h * ky * r.scale };
}

/** Size the canvas backing store for the device pixel ratio; afterwards draw in CSS pixels. */
export function fitCanvas(canvas, cssW, cssH, dpr = window.devicePixelRatio || 1) {
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function strokeTwice(ctx, rects, { dash = null, under = BOX_UNDER, over = BOX_OVER } = {}) {
  ctx.setLineDash(dash || []);
  for (const [color, width] of [[under, 4], [over, 2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const r of rects) ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  ctx.setLineDash([]);
}

/**
 * Draw boxes (processing pixels) onto a canvas context that is in CSS pixel space.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{w:number,h:number}} elem CSS size of the element the picture sits in
 * @param {{w:number,h:number}} vid intrinsic size of the picture (videoWidth/Height or naturalWidth/Height)
 * @param {{w:number,h:number}} proc processing size the boxes are measured in
 * @param {object[]} boxes
 * @param {{dash?:number[], over?:string}} [style]
 */
export function drawBoxes(ctx, elem, vid, proc, boxes, style) {
  if (!boxes || !boxes.length || !vid.w || !proc || !proc.w) return;
  strokeTwice(ctx, boxes.map((b) => mapBox(b, proc, vid, elem)), style);
}

/**
 * The live overlay.
 * @param {{video:HTMLVideoElement, canvas:HTMLCanvasElement, onZone:(roi:object)=>void}} options
 */
export function createOverlay({ video, canvas, onZone }) {
  let boxes = [];
  let proc = null;
  let roi = null;          // normalized {x,y,w,h} or null
  let drag = null;         // {x0,y0,x1,y1} normalized while dragging
  let editable = false;

  const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  const vidSize = () => ({ w: video.videoWidth, h: video.videoHeight });
  const content = () => {
    const e = size();
    const v = vidSize();
    return v.w ? containRect(e.w, e.h, v.w, v.h) : null;
  };

  function draw() {
    const e = size();
    const ctx = fitCanvas(canvas, e.w, e.h);
    ctx.clearRect(0, 0, e.w, e.h);
    const r = content();
    if (!r) return;
    // Focus Zone: dim everything outside, dashed outline around it.
    const zone = drag ? normRect(drag) : roi;
    if (zone) {
      const zr = { x: r.x + zone.x * r.w, y: r.y + zone.y * r.h, w: zone.w * r.w, h: zone.h * r.h };
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.rect(zr.x, zr.y, zr.w, zr.h);
      ctx.fill('evenodd');
      ctx.restore();
      strokeTwice(ctx, [zr], { dash: [8, 5], over: ZONE_COLOR });
    }
    if (boxes.length && proc) drawBoxes(ctx, e, vidSize(), proc, boxes);
  }

  function normRect(d) {
    const x = Math.min(d.x0, d.x1);
    const y = Math.min(d.y0, d.y1);
    return { x, y, w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) };
  }

  function pointToNorm(ev) {
    const r = content();
    if (!r) return null;
    const box = canvas.getBoundingClientRect();
    const px = ev.clientX - box.left;
    const py = ev.clientY - box.top;
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return { x: clamp((px - r.x) / r.w), y: clamp((py - r.y) / r.h) };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!editable || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const p = pointToNorm(ev);
    if (!p) return;
    drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    canvas.setPointerCapture(ev.pointerId);
    ev.preventDefault();
    draw();
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const p = pointToNorm(ev);
    if (p) { drag.x1 = p.x; drag.y1 = p.y; draw(); }
  });
  const finish = (ev, cancelled) => {
    if (!drag) return;
    const z = normRect(drag);
    drag = null;
    if (canvas.hasPointerCapture?.(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    if (!cancelled && z.w >= MIN_ZONE && z.h >= MIN_ZONE) {
      roi = z;
      onZone?.(roi);
    }
    draw();
  };
  canvas.addEventListener('pointerup', (ev) => finish(ev, false));
  canvas.addEventListener('pointercancel', (ev) => finish(ev, true));

  new ResizeObserver(draw).observe(canvas);

  return {
    /** Latest boxes from the detector, in processing pixels. */
    setBoxes(next, procSize) { boxes = next; proc = procSize; draw(); },
    clearBoxes() { boxes = []; draw(); },
    /** Show/replace the Focus Zone (normalized rect or null). */
    setRoi(next) { roi = next; draw(); },
    /** Zone dragging only works while a picture is showing. */
    setEditable(on) { editable = on; canvas.classList.toggle('editable', on); },
    redraw: draw,
  };
}

/**
 * Draw review boxes over a still image (the saved snapshot).
 * @param {HTMLCanvasElement} canvas  same CSS size as the image
 * @param {HTMLImageElement} img
 * @param {{w:number,h:number}} frameSize processing size the stored boxes are measured in
 * @param {{startBoxes?:object[], boxes?:object[]}} event
 */
export function drawReview(canvas, img, frameSize, event) {
  const w = img.clientWidth;
  const h = img.clientHeight;
  const ctx = fitCanvas(canvas, w, h);
  ctx.clearRect(0, 0, w, h);
  if (!frameSize || !img.naturalWidth) return;
  const vid = { w: img.naturalWidth, h: img.naturalHeight };
  const elem = { w, h };
  if (event.boxes?.length) drawBoxes(ctx, elem, vid, frameSize, event.boxes, { dash: [6, 4], over: '#ffffff' });
  if (event.startBoxes?.length) drawBoxes(ctx, elem, vid, frameSize, event.startBoxes);
}
