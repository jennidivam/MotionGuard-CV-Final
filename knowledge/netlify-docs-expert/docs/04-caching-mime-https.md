# 04 · Caching, MIME types, HTTPS and secure context

## Caching (Sourced: Netlify "Caching overview")

- Static assets are cached on Netlify's edge and "automatically invalidated whenever a deploy changes the content".
  - The CDN treats static asset responses as fresh for up to a year.
  - It "ignore[s] any attempts to set cache control headers with a shorter `max-age`" for its own cache.
  - So `Cache-Control` you set mainly steers **browsers**.
- Defaults for static assets with no cache headers:
  ```
  Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate
  Cache-Control: public, max-age=0, must-revalidate
  ```
  Browsers therefore revalidate every load by default.
- **Atomic deploys:** "all new deploys invalidate the cache for the given deploy context by default". This holds even if cache headers say the asset is still fresh.

**MotionGuard (Design choice):**
- `/vendor/*` is `public, max-age=31536000, immutable`. This is safe **only because** the folder name carries the version (`opencv-4.13.0`). Netlify invalidates its CDN, but a browser that cached an immutable file keeps it, so a new OpenCV version **must** get a new folder name.
- `/js/*` keeps the revalidating default (stated explicitly).
- Check: on the second load, DevTools Network shows `opencv.js` served "(disk cache)" or "(memory cache)".

## MIME types

- `X-Content-Type-Options: nosniff` makes the browser trust `Content-Type`. `.js` files must be served as JavaScript; the verify script checks this.
- "If the response has an incorrect MIME type (instead of application/wasm), the promise rejects with a TypeError" (Sourced: MDN `WebAssembly.instantiateStreaming()`). The Netlify docs pages read here do not state Netlify's default type for `.wasm`. The `/*.wasm` → `application/wasm` rule removes the doubt.
  - The default opencv.js build embeds its Wasm, so the rule matters only if a separate `.wasm` file is shipped.
  - *Verify* with `curl -sI` if one is ever added.
- `Content-Type` is not on Netlify's list of ignored headers, so it can be set.

## HTTPS and secure context

- "Netlify offers free HTTPS on all sites, including automatic certificate creation and renewal." `*.netlify.app` URLs are HTTPS immediately. Custom domains get Let's Encrypt certificates automatically (Sourced: Netlify "HTTPS (SSL)").
- `getUserMedia` is only available in a secure context. MDN's table lists `https://` and `http://localhost` as secure and `http://example.com` as not secure (Sourced: MDN Secure contexts); a LAN IP over plain http is therefore not secure. `http://127.0.0.1` worked for the camera tests in `knowledge/qa-tester/examples` (Tested 2026-12-03).
- MDN also lists `file://` as secure, but the project never uses it: workers and `importScripts` are not served normally from `file://` (*Design choice*, CLAUDE.md conventions).
- HSTS preload: Netlify documents how to set it, but warns that `preload` is "hard to remove once it's in place". *Design choice:* MotionGuard does not set HSTS preload on a `netlify.app` subdomain.

## Permissions-Policy

`camera=(self), microphone=(), geolocation=()` allows the camera only for the site itself and disables the microphone and geolocation. See `docs/05` and the `privacy-guardrails` skill.

## Sources
- https://docs.netlify.com/build/caching/caching-overview/
- https://docs.netlify.com/manage/routing/headers/
- https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/
- https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Loading_and_running
- https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
