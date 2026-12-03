# WCAG 2.2 AA checklist for MotionGuard

Reference notes for Axel. The w3.org pages were **not reachable** from the research environment (blocked by the network policy), so the criterion wording below is **Sourced** from MDN's *Understanding WCAG* guides, which quote and summarise them. *Verify* the exact normative text at the W3C quick reference before the final audit: https://www.w3.org/WAI/WCAG22/quickref/

| SC | Level | What MDN says | What it means for MotionGuard |
|---|---|---|---|
| 1.4.1 Use of color | A | *"Color should not be solely relied upon to convey information."* | Camera indicator = colour **+ icon (●) + text**. Motion state is in text, not just a red border. |
| 1.4.3 Contrast (Minimum) | AA | Text *"at least 4.5:1"*; larger text *"at least 3:1"*, larger = *"at least 18pt, or 14pt bold"*. | Check all text in light and dark themes, including text on the video overlay. |
| 1.4.11 Non-text Contrast | AA | *"Minimum color contrast ratio of 3:1 for user interface components and graphical objects."* | Button borders, slider track/thumb, focus ring, overlay boxes (dark+bright double stroke). |
| 2.1.1 Keyboard | A | *"All functionality should be accessible using keyboard controls"*; use built-in controls where possible. | Every action is a native `<button>`/`<input>`. Esc stops the camera (extra, not a replacement). |
| 2.4.7 Focus Visible | AA | *"There should be a visual indicator to show you which element currently has focus."* | Never `outline: none` without a `:focus-visible` replacement. |
| 2.4.11 Focus Not Obscured (Minimum) | AA | New in 2.2: when a component receives keyboard focus, it *"is not entirely hidden due to … author-created content."* | A sticky header or toast must not cover the focused Stop button or a library card. |
| 2.5.7 Dragging Movements | AA | New in 2.2: functionality that uses dragging must also work with a single pointer without dragging (*Verify* normative wording at the W3C quick reference). | Focus Zone drag has a non-drag alternative: the preset `<select id="roi-preset">` (see `../flows.md` §6). Keyboard-operable too. |
| 2.5.8 Target Size (Minimum) | AA | New in 2.2: targets *"at least 24px wide by 24px tall"*, except: spacing (24 px circles don't intersect), equivalent control, inline, user-agent control, essential. | AA needs 24×24. **Design choice:** MotionGuard uses 44×44 for Start/Stop/Delete (stricter than AA). |
| 3.3.1 Error Identification | A | Errors *"clearly reported to the user"*; live regions for screen-reader users. | Camera/storage errors appear in text next to the Start button, announced via `role="alert"`. |
| 3.3.3 Error Suggestion | AA | *"When an error is detected and suggestions for correction are known, provide these to the user."* | Every error string has a "what to do next" sentence (see `../examples/copy-starter.md`). |
| 4.1.3 Status Messages | AA | *"Assistive technology users are made aware of new status messages added to the page."* | One `role="status"` region for *Detector ready / Camera on / Motion detected / Event saved* (see `live-regions-and-status.md`). |

## Audit procedure (Design choice)

1. Keyboard only: Tab through the whole page; Start → Esc → Start → Stop; delete a library item. Focus is always visible and never hidden.
2. Screen reader (NVDA + Chrome or VoiceOver + Safari): status changes are announced once, not every frame.
3. Contrast: DevTools colour picker on every text/background and component pair, both colour schemes.
4. Target size: DevTools element box ≥ 24×24 (≥ 44×44 for primary buttons).
5. Zoom 200% and a 320 px wide viewport: nothing clipped.
6. `prefers-reduced-motion: reduce` emulated in DevTools Rendering: no pulsing.
Record results in `a11y-audit.md` with date, browser and observed result.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Perceivable
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Perceivable/Color_contrast
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Operable
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Understandable
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Robust
- https://www.w3.org/WAI/WCAG22/quickref/ (normative; not fetched, *Verify*)
