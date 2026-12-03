---
name: source-labeling
description: "How MotionGuard agents label claims as Sourced, Design choice or Verify, cite sources, and report testing honestly. Use when writing docs, comments, reports, reviews or handoffs."
user-invocable: false
---

# Source labeling and honest reporting (SK-02)

Source: `docs/README.md` ("Labels used in the docs").

## Labels

| Label | Meaning | Format |
|---|---|---|
| **Sourced** | Stated by an official source | Quote or paraphrase + link, e.g. `([MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia))` |
| **Design choice** | Our engineering decision | `*(Design choice.)*` + one-line reason |
| **Verify** | Plausible but untested in a real browser | `*(Verify: how to test.)*` |

## Rules

- Never invent a citation, URL, API, function or option. If unsure whether an OpenCV.js function exists, check `docs/01-cv-pipeline.md` §1 (the 4.13.0 export list) or say **Verify**.
- Prefer the sources already collected in `docs/` (each file ends with a Sources list). New facts go into `docs/` first, with a link, then the orchestrator propagates them.
- **Never claim code was run or tested unless you ran it in this session and saw the result.** Write "Not run" otherwise. Browser-only behaviour (camera, IndexedDB, workers) counts as untested until a browser test (manual or Playwright) actually passed.
- Report failures with the real output. Don't summarise an error as success.
- Keep the existing labels when editing someone else's text.
