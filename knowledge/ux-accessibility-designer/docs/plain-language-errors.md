# Writing plain-language error and status messages

Reference notes for Axel. WCAG basis is **Sourced** (MDN); the writing rules are **Design choice**.

## Basis

- 3.3.1 Error Identification (A): errors *"clearly reported to the user"*; use live regions so screen-reader users notice. ([MDN Understandable](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Understandable))
- 3.3.3 Error Suggestion (AA): *"When an error is detected and suggestions for correction are known, provide these to the user."* (same page)
- The camera error names to cover are listed in the `media-lifecycle` skill (`NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`, `AbortError`, `SecurityError`, `TypeError`, `InvalidStateError`), from [MDN getUserMedia → Exceptions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia#exceptions). Storage: `QuotaExceededError`, blocked upgrade, `VersionError` from `docs/04-indexeddb-storage.md` §9.

## Rules (Design choice)

1. **Two parts:** what happened (one short sentence) + what to do (one action). Example: *"The camera is being used by another app. Close other apps or tabs that use the camera, then press Start Camera."*
2. **No jargon in the main text.** No exception names, "getUserMedia", "IndexedDB", "Wasm". The technical name may go in a `<details>` "Technical details" for support.
3. **Don't blame the user.** "Camera access is turned off for this site", not "You denied access".
4. **Say what still works.** "Your saved events are still available below."
5. **Short.** ≤ 25 words per sentence; grade-8 reading level (*Verify* with a readability checker).
6. **One key per string** in `copy.md`, so Uma never writes copy and QA can grep for keys.
7. **Consistent verbs** that match button labels exactly ("Start Camera", "Stop Camera", "Delete all data").

## Sources

- https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Understandable
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
