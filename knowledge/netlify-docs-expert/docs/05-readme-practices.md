# 05 · README and documentation practices

## What a README contains (Sourced: GitHub Docs "About READMEs")

"A README is often the first item a visitor will see". It typically covers:
- what the project does;
- why it is useful;
- how users can get started;
- where they can get help;
- who maintains and contributes to it.

Other points from the same page:
- GitHub surfaces a README from `.github/`, the root, or `docs/`, in that order.
- Content beyond 500 KiB is truncated.
- GitHub auto-generates a table of contents from headings.
- Relative links work in rendered Markdown.
- "A README should only contain information necessary for developers to get started using and contributing to your project. Longer documentation is best suited for wikis." For MotionGuard, that place is `docs/`.

## MotionGuard README outline (Design choice)

1. **One-line summary** and the live URL.
2. **What it does / does not do.** It detects pixel change. It is *not* face recognition and *not* a security system (CLAUDE.md constraint 6).
3. **Privacy:**
   - frames and events never leave the device;
   - no backend, analytics or CDN;
   - `connect-src 'self'`;
   - how to delete all data.
   - Also explain why the CSP allows `'unsafe-eval'` ([03](03-csp-opencv-finding.md)).
4. **Run locally:** `cd public && python3 -m http.server 8080`, then `http://localhost:8080`. Never `file://`.
5. **Browser support:** list only what was tested, with the date. Everything else is "Not tested".
6. **How it works:** camera → worker (OpenCV.js) → boxes → IndexedDB. Link to `docs/`.
7. **Deploy:** Git / CLI / drag-and-drop, and why `_headers` mirrors `netlify.toml` ([01](01-deploy-methods.md), [02](02-netlify-toml-and-headers.md)).
8. **Testing:** how to run `tests/`, and a link to the latest observed results.
9. **Credits and licences:** OpenCV is Apache 2.0. *Verify* in the vendored release's LICENSE file and include it with `public/vendor/opencv-4.13.0/`.

## Writing rules (from the `source-labeling` skill)

- Every factual claim is Sourced (with a link), a Design choice, or a Verify item.
- No "works on all browsers" or "secure". State what was tested, where and when.
- Keep commands copy-pasteable, one per block. Use relative links inside the repo.

## Sources
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes (read from the docs source: https://github.com/github/docs, `content/repositories/…/about-readmes.md`)
- Project: `CLAUDE.md`, `.claude/skills/source-labeling/SKILL.md`, `docs/05-netlify-deployment.md`
