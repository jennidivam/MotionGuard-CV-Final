# Drawing bounding boxes over a `<video>`

Reference notes for Uma. **Sourced** facts link to MDN; the mapping maths is a **Design choice** derived from those definitions and tested in `../examples/overlay-object-fit/`.

## 1. Three coordinate systems

| Space | Size | Where it comes from |
|---|---|---|
| Processing | e.g. 320×240 | Frame the worker analysed. `result.boxes` are in these pixels (worker-protocol skill) |
| Video intrinsic | `video.videoWidth × video.videoHeight` (e.g. 640×480) | Camera stream resolution |
| Displayed (CSS px) | `video.clientWidth × video.clientHeight` | Layout box of the `<video>` element |

Processing frames are drawn from the full video frame, so processing → intrinsic is a plain scale. The hard part is intrinsic → displayed.

## 2. `object-fit` decides where the picture sits

*"The `object-fit` CSS property sets how the content of a replaced element, such as an `<img>` or `<video>`, should be resized to fit its container."* ([MDN object-fit](https://developer.mozilla.org/en-US/docs/Web/CSS/object-fit))

- `contain`: *"scaled to maintain its aspect ratio while fitting within the element's content box … 'letterboxed' or 'pillarboxed' if its aspect ratio does not match."*
- `cover`: *"sized to maintain its aspect ratio while filling the element's entire content box … clipped to fit."*
- `fill`: stretched to the box (distorts).

**Design choice:** MotionGuard uses `object-fit: contain` (default for `<video>` is `contain` per the HTML rendering rules, but set it explicitly) so the whole frame, and therefore every box, stays visible.

For `contain`, with box `W×H` and video `vw×vh`:

```
s  = min(W / vw, H / vh)        // uniform scale
cw = vw * s,  ch = vh * s       // content size
ox = (W - cw) / 2, oy = (H - ch) / 2   // letterbox offsets (object-position: 50% 50% default)
display = (ox + x_intrinsic * s, oy + y_intrinsic * s)
```

For `cover` use `s = max(…)`; offsets become negative (clipped).

## 3. Sharp canvas on HiDPI screens

`window.devicePixelRatio` *"returns the ratio of the resolution in physical pixels to the resolution in CSS pixels"*; *"a value of 2 is expected for HiDPI/Retina displays."* MDN's fix for a blurry canvas: keep the CSS size, set the backing store to `size * devicePixelRatio`, then `ctx.scale(dpr, dpr)`. ([MDN devicePixelRatio](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio))

```js
canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // draw in CSS px from here on
```

Re-run this when the element resizes (`ResizeObserver`) or `devicePixelRatio` changes.

## 4. Drawing

- `ctx.strokeRect(x, y, w, h)` *"paints a rectangle … according to the current strokeStyle and other context settings"*. ([MDN strokeRect](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/strokeRect))
- **Design choice for contrast:** draw each box twice, a 4 px dark stroke under a 2 px bright stroke, so it is visible on light and dark scenes (meets the ≥ 3:1 non-text contrast goal, WCAG 1.4.11 via [MDN Perceivable](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Perceivable)).
- Clear the overlay (`clearRect`) on every result and on Stop.
- Layering: wrap `<video>` and `<canvas>` in a `position: relative` container; canvas `position: absolute; inset: 0; pointer-events: none`.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/CSS/object-fit
- https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio
- https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/strokeRect
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Perceivable
