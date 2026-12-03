# 03 · Verified finding: CSP for opencv.js 4.13.0

**Result:** MotionGuard's CSP must be
`script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`.
`'wasm-unsafe-eval'` alone is **not** enough for the prebuilt opencv.js 4.13.0. This overrides the older "Verify" item in `docs/05` and the `static-deploy-headers` skill.

## What MDN says (Sourced)

- `'unsafe-eval'` "controls several script execution methods that create code from strings". Without it, `eval()`, `Function()` and similar "are blocked and won't have any effect".
- `'wasm-unsafe-eval'` "controls WebAssembly execution". Without it, "WebAssembly is blocked from loading and executing on the page".
- "If the 'unsafe-eval' source keyword is used, then this overrides any occurrence of 'wasm-unsafe-eval'."
  - Keeping both is harmless. It documents intent, and `'wasm-unsafe-eval'` is what remains if `'unsafe-eval'` can ever be dropped.

## What we observed (Tested)

**Setup:**
- Static server with per-path CSP headers.
- A dedicated worker runs `importScripts('opencv.js')` (the official 4.13.0 build), waits for the runtime, creates and deletes a 4×4 `cv.Mat`, and posts `ready`.
- Common policy: `default-src 'self'; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'`, plus the `script-src` shown below.

| Case | Page `script-src` | Worker response `script-src` | Result |
|---|---|---|---|
| strict | `'self' 'wasm-unsafe-eval'` | (same page path) | **Fails.** First run: `EvalError` reported from the worker. Re-run 2026-12-03: console `CSP violation script-src eval`, worker never posted `ready` (60 s timeout). |
| eval | `'self' 'wasm-unsafe-eval' 'unsafe-eval'` | (same page path) | **Works.** `{"type":"ready","ok":true,"version":"General configuration for OpenCV 4.13.0 …","ms":448}` |
| split | `'self'` | `'self' 'wasm-unsafe-eval' 'unsafe-eval'` | **Fails.** `curl -sI` confirmed the worker script was served with the looser CSP. The page logged `page eval blocked: EvalError` (expected), and the worker never posted `ready` (60 s timeout). The page's policy, not the worker response's, governed the worker. |

Environment: Chromium 158.0.8127.36 (headless), Playwright 1.63.0, local Python static server; runs on 2026-12-03.

**Conclusions:**
- A worker-only exception does not work in Chromium. The **site-wide** `script-src` must include `'unsafe-eval'`.
- *Verify:* Firefox and Safari were not tested.
- *Verify:* the "page CSP governs the worker" behaviour was observed, not looked up in the CSP specification. Re-check it if the worker setup changes (e.g. a module worker or a blob URL).

## Why the build needs eval (Sourced in project notes)

The CLAUDE.md "verified facts" record that Embind (the C++/JS binding layer in opencv.js) uses `new Function`. That is string-to-code, which `'unsafe-eval'` governs.

## Risk and mitigation (Design choice)

`'unsafe-eval'` widens what injected script could do. MotionGuard limits the exposure:
- `script-src` has **no** remote hosts and no `'unsafe-inline'`;
- `connect-src 'self'` stops exfiltration;
- `object-src 'none'`, `base-uri 'none'` and `frame-ancestors 'none'`;
- no user HTML is ever inserted with `innerHTML`.

Document the reason next to the header (the `netlify.toml` comment does) and in the README's privacy section.

## Sources
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
- https://docs.opencv.org/4.13.0/ (official build used: opencv.js 4.13.0)
- Project: `CLAUDE.md` "Verified facts", `docs/03-opencv-wasm-workers.md`, `docs/05-netlify-deployment.md`
