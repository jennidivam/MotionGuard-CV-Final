---
name: status-and-errors-a11y
description: "Accessibility and status-messaging rules for MotionGuard's UI (live regions, camera indicator, keyboard Stop, contrast, target size, plain-language errors). Use when designing, building or testing any user-facing screen or message."
user-invocable: false
---

# Status, errors and accessibility (SK-08)

Source: `docs/07-privacy-responsible-design.md` §2. Target: WCAG 2.2 AA.

## Status and announcements

- One status region: `<p id="status" role="status" aria-live="polite">`. Announce: *Loading detector…*, *Detector ready*, *Camera on*, *Camera off*, *Motion detected*, *Event saved*, storage warnings, errors.
- Use `role="alert"` only for errors that block the task (camera denied, detector failed to load).
- Don't announce every frame. Throttle "Motion detected" to once per event.

## Camera indicator

- Colour **+ icon + text**: "● Camera ON, detecting motion locally". Never colour alone.
- Visible without scrolling whenever the camera is on. Also prefix `document.title` with "● ".

## Controls

- Real `<button>` elements. Visible focus ring. Minimum target 44×44 CSS px.
- **Stop Camera** reachable by Tab and by the `Esc` key while the camera is on.
- Start is disabled (with `aria-disabled` and an explanation) until the detector reports ready.
- Logical focus order: notice → Start/Stop → settings → event library.
- Settings sliders: `<input type="range">` with a visible `<label>` and current value (`<output>`).

## Visual

- Text contrast ≥ 4.5:1 (large text ≥ 3:1). UI component/boundary contrast ≥ 3:1. Overlay boxes have a contrasting outline.
- Respect `prefers-reduced-motion` (no pulsing animations) and `prefers-color-scheme`.
- Thumbnails have meaningful `alt` text, e.g. "Motion at 14:32:05, 2 regions".

## Error messages

Plain language, say what happened + what to do next, no jargon or error codes in the main text (codes may go in a details element). All strings live in `knowledge/ux-accessibility-designer/copy.md`.
