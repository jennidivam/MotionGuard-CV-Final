# Semantic HTML controls for MotionGuard

Reference notes for Uma. **Sourced** from MDN unless labelled.

## Buttons

- Use real `<button type="button">` elements for Start, Stop, Delete. A `<button>` *"is an interactive element activated by a user with a mouse, keyboard, finger, voice command, or other assistive technology."* ([MDN `<button>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button)) It is focusable and activates with Enter/Space with no extra script; a `<div onclick>` is not.
- `disabled` removes the button from the tab order and prevents activation. **Design choice:** while OpenCV is loading, keep Start *visible but disabled* and explain why in adjacent text (`aria-describedby`), so users know what to wait for.
- Give icon-only buttons an accessible name (visible text preferred).

## Sliders and their values

- `<input type="range" min max step value>` gives a keyboard-operable slider (arrow keys). Label it with `<label for>`. ([MDN range](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/range))
- Show the current value with `<output for="id">`. `<output>` *"is a container element into which a site or app can inject the results of a calculation or the outcome of a user action."* Many browsers implement it as an `aria-live` region. ([MDN `<output>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/output))

```html
<label for="sens">Sensitivity</label>
<input id="sens" type="range" min="5" max="60" step="1" value="25" aria-describedby="sens-help">
<output for="sens" id="sens-out">25</output>
<p id="sens-help">Lower numbers detect smaller changes.</p>
```

## Structure (Design choice)

`<header>` (title + camera indicator) → `<main>` with `<section aria-labelledby>` for *Live view*, *Settings*, *Event library* → `<footer>` (privacy note). One `<h1>`, sections with `<h2>`. The event list is a `<ul>` of `<li>` cards; each thumbnail `<img alt="Motion at 14:32:05, 2 regions">`.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/range
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/output
