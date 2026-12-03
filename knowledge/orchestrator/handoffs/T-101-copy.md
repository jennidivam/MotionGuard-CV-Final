# HANDOFF T-101 · ux-accessibility-designer (Axel) · done

Files: `public/js/copy.js` exports `COPY`, `cameraError(code)` → `{message, fix?}`, `storageError(codeOrErr)` → `{message}`, `fmt(template, values)`; `knowledge/ux-accessibility-designer/flows.md` (states, status vs alert, focus, keyboard). Rules for Uma: keys only, `textContent` only, follow flows.md §2/4/5, Start uses `aria-disabled` (not `disabled`) so focus isn't lost; Resources entry for the exam guide has `url: null` (plain text).

Top-level keys: app, nav, buttons, notice, status, indicator, motion, perf, settings, timeline, dialogs, toast, banner, cameraErrors, storageErrors, errors, footer, pages (how/resources/privacy as structured sections). Placeholders `{pct}` `{time}` `{count}` `{n}` via `fmt()`.
