---
name: static-deploy-headers
description: "Netlify static-deployment configuration for MotionGuard (netlify.toml only, CSP, Permissions-Policy, application/wasm, caching, deploy methods, post-deploy checklist). Use when configuring, deploying or verifying the live site."
user-invocable: false
---

# Static deploy and headers (SK-10)

Source: `netlify.toml` and `scripts/serve-local.py` (as built), `docs/05-netlify-deployment.md` (Netlify docs: Create deploys, File-based configuration, Custom headers, Caching overview).

## Configuration

- `netlify.toml` at repo root: `[build] publish = "public"`, **no build command**.
- **Headers live ONLY in `netlify.toml`. There is no `public/_headers`** (decision 2026-12-03: one source of truth). Consequence: a drag-and-drop deploy of `public/` alone would ship **without** these headers, so use Git or CLI deploys.
- Local testing: `python3 scripts/serve-local.py [PORT]` (Nora; Python 3.11+, binds 127.0.0.1, serves `public/`) reads `netlify.toml` and applies the same headers, so local runs use the real CSP. Plain `python3 -m http.server` does **not** send them.
- Headers:
  - `/*`: `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and
    `Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
  - `/`, `/*.html`: `Cache-Control: public, max-age=0, must-revalidate`.
  - `/vendor/*`: `Cache-Control: public, max-age=31536000, immutable` (versioned folder `opencv-4.13.0`).
  - `/*.wasm`: `Content-Type: application/wasm` (only matters for a `--disable_single_file` build).
  - `/js/*`, `/css/*`: `Cache-Control: public, max-age=0, must-revalidate`.
- Netlify default for static assets without headers: `Cache-Control: public, max-age=0, must-revalidate`. Every deploy invalidates the CDN cache.

## CSP: `'unsafe-eval'` is required (resolved)

(**Verified 2026-12-03**, headless Chromium 158: without `'unsafe-eval'` the official opencv.js 4.13.0 throws `EvalError … 'unsafe-eval' is not an allowed source of script` and never initialises; Embind creates functions with `new Function(...)`. A looser CSP on the worker script alone did not help, because Chromium applied the page's policy to the dedicated worker. Details: `knowledge/wasm-worker-expert/docs/05-webassembly-security-and-csp.md`.)

Keep `'unsafe-eval'` in `script-src`, never add inline scripts or other origins, and explain the trade-off in the README/report. Test any CSP change as `Content-Security-Policy-Report-Only` first and check the Console.

## Deploy

- Git (recommended): connect the repo, build command empty, publish `public`. Push to `main` deploys.
- CLI: `npx netlify-cli deploy --dir=public`, then `--prod`.
- Drag and drop: not recommended; the headers are in `netlify.toml`, which is outside `public/` and is not uploaded (Verify against the Netlify drag-and-drop docs before relying on this).
- Deploying to production is an outward-facing action. Do it only when the orchestrator says the user approved it.

## Post-deploy checklist

- [ ] HTTPS, no mixed content.
- [ ] Network: only same-origin requests, none after load.
- [ ] `opencv.js` has the immutable cache header; second load from cache.
- [ ] `permissions-policy` and `content-security-policy` present; zero CSP violations.
- [ ] Start → prompt → boxes; Stop → camera light off.
