# CSS: dark mode, reduced motion, focus

Reference notes for Uma. **Sourced** from MDN.

## `prefers-color-scheme`

Detects whether the user asked for a light or dark theme (`light` | `dark`). ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme))

```css
:root { color-scheme: light dark; --bg:#ffffff; --fg:#1a1a1a; --accent:#0b57d0; --on:#b3261e; }
@media (prefers-color-scheme: dark) {
  :root { --bg:#121212; --fg:#eeeeee; --accent:#8ab4f8; --on:#f2b8b5; }
}
body { background: var(--bg); color: var(--fg); }
```

*Verify* every pair meets 4.5:1 for text (WCAG 1.4.3) in **both** schemes with DevTools' contrast checker.

## `prefers-reduced-motion`

*"Used to detect if a user has enabled a setting on their device to minimize the amount of non-essential motion"*; motion such as *"scaling or panning large objects can be vestibular motion triggers."* Values: `no-preference`, `reduce`. ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion))

```css
.rec-dot { animation: pulse 1.5s infinite; }
@media (prefers-reduced-motion: reduce) { .rec-dot { animation: none; } }
```

**Design choice:** the camera-on indicator must not depend on animation; the pulse is decoration only.

## `:focus-visible`

Applies when an element has focus *and* the browser's heuristics decide focus should be shown (e.g. keyboard navigation). ([MDN :focus-visible](https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible))

```css
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
```

Never remove outlines without a replacement (WCAG 2.4.7 Focus Visible, AA, per [MDN Operable](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Operable)).

## Sources

- https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme
- https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Operable
