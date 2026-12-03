---
name: static-deploy-headers
description: "Netlify static-deployment configuration for MotionGuard (netlify.toml, public/_headers, CSP, Permissions-Policy, application/wasm, caching, deploy methods, post-deploy checklist). Use when configuring, deploying or verifying the live site."
user-invocable: false
---

# Static deploy and headers (SK-10)

Source: `docs/05-netlify-deployment.md` (Netlify docs: Create deploys, File-based configuration, Custom headers, Caching overview).

## Configuration

- `netlify.toml` at repo root: `[build] publish = "public"`, **no build command**.
- Mirror every header rule in `public/_headers` so drag-and-drop deploys (which upload only `public/`) keep them.
- Headers:
  - `/*`: `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and
    `Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
  - `/vendor/*`: `Cache-Control: public, max-age=31536000, immutable` (versioned folder `opencv-4.13.0`).
  - `/*.wasm`: `Content-Type: application/wasm` (only matters for a `--disable_single_file` build).
  - `/js/*`: `Cache-Control: public, max-age=0, must-revalidate`.
- Netlify default for static assets without headers: `Cache-Control: public, max-age=0, must-revalidate`. Every deploy invalidates the CDN cache.

## CSP verification (open Verify item)

First deploy the CSP as `Content-Security-Policy-Report-Only` and check the Console. If `opencv.js` triggers an `unsafe-eval` violation, add `'unsafe-eval'` to `script-src` only with a documented reason, then switch to the enforcing header.

## Deploy

- Git (recommended): connect the repo, build command empty, publish `public`. Push to `main` deploys.
- CLI: `npx netlify-cli deploy --dir=public`, then `--prod`.
- Drag and drop: drop the `public/` folder (relies on `public/_headers`).
- Deploying to production is an outward-facing action. Do it only when the orchestrator says the user approved it.

## Post-deploy checklist

- [ ] HTTPS, no mixed content.
- [ ] Network: only same-origin requests, none after load.
- [ ] `opencv.js` has the immutable cache header; second load from cache.
- [ ] `permissions-policy` and `content-security-policy` present; zero CSP violations.
- [ ] Start → prompt → boxes; Stop → camera light off.
