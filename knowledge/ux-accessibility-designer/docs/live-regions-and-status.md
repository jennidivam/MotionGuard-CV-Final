# Live regions, status and alert

Reference notes for Axel and Uma. **Sourced** from MDN; tested pattern in `../examples/status-indicator-demo/`.

## Rules from MDN

- `aria-live` values: `off`, `polite`, `assertive`. *"Normally, only aria-live="polite" is used."* Polite updates are spoken *"whenever the user is idle."* `assertive` *"should only be used for time-sensitive/critical notifications"* because it interrupts. ([Live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions))
- *"Establish the live region before updating its content. Start with an empty live region"*; *"the most reliable way … is to include them in the initial markup."* If created by script, defer the first update (e.g. `setTimeout`). (same page)
- `aria-atomic="true"` makes the screen reader present the whole region, not only the changed part. (same page)
- `role="status"` has implicit `aria-live="polite"` and `aria-atomic="true"`. ([status role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/status_role)) MDN's live-region page: *"To maximize compatibility, add a redundant aria-live="polite" when using this role."*
- `role="alert"` = `aria-live="assertive"` + `aria-atomic="true"`; alerts don't take focus. For less urgent updates use `status`. ([alert role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/alert_role)) Adding `aria-live` as well as `role="alert"` *"causes double speaking issues in VoiceOver on iOS"*, so don't. (Live regions page)

## MotionGuard markup (Design choice)

```html
<p id="status" role="status" aria-live="polite"></p>       <!-- in initial HTML, empty -->
<div id="error" role="alert"></div>                         <!-- blocking errors only -->
<p id="cam-indicator" hidden><span aria-hidden="true">●</span> Camera ON, detecting motion locally</p>
```

- Set text with `textContent`; to repeat an identical message, clear it first and set it in the next task.
- **Throttle**: announce *Motion detected* once per event (when an event starts), never per frame.
- The camera indicator is **visible** information, not a live region; the status region announces "Camera on" separately.
- Clear `#error` when the user retries.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/status_role
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/alert_role
