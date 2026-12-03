# 05 · Static Deployment on Netlify

MotionGuard is plain HTML, CSS and JavaScript plus the OpenCV.js file. Netlify only **serves static files**. There are no functions, no server, no API keys and no environment variables.

---

## 1. Project layout (publish directory = `public/`)

```
motionguard-cv-final/
├── netlify.toml               ← config (headers, publish dir); lives at repo root
├── docs/                      ← this research (not deployed)
└── public/                    ← everything the browser downloads
    ├── index.html
    ├── css/app.css
    ├── js/
    │   ├── app.js             ← UI, camera, overlay, event logic (main thread)
    │   ├── db.js              ← IndexedDB
    │   └── cv-worker.js       ← OpenCV pipeline (Web Worker)
    └── vendor/
        └── opencv-4.13.0/
            ├── opencv.js      ← self-hosted, version in the path
            └── (opencv_js.wasm, only if you use a --disable_single_file build)
```

Putting the version in the folder name lets the OpenCV files be cached "forever" safely: a new version gets a new URL.

## 2. What the Netlify docs say

* **Ways to deploy** ([Create deploys](https://docs.netlify.com/deploy/create-deploys/)): **Git** (continuous deployment on every push), **Netlify CLI** (`netlify deploy --prod`), **drag and drop** to Netlify Drop, or the API. *"When you create a deploy manually without continuous deployment, Netlify does not run a build command."* If you drop a folder while logged out, *"Netlify publishes the files as-is."*
* **`netlify.toml`** ([File-based configuration](https://docs.netlify.com/build/configure-builds/file-based-configuration/)): `[build]` supports `base`, `publish`, `command`. Paths are relative to the base directory (root by default). File-based settings **take precedence** over UI settings.
* **Custom headers** ([Custom headers](https://docs.netlify.com/manage/routing/headers/)): set with a `_headers` file in the publish directory **or** `[[headers]]` tables (`for` + `[headers.values]`) in `netlify.toml`. Paths accept `*` wildcards. Headers are global for all deploy contexts. Netlify ignores custom values for a few server-managed headers (e.g. `Content-Length`, `Content-Encoding`, `Date`).
* **Caching** ([Caching overview](https://docs.netlify.com/build/caching/caching-overview/)): static assets are cached on Netlify's CDN and **automatically invalidated on every deploy** (atomic deploys). With no cache headers set, static assets get:
  ```
  Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate
  Cache-Control: public, max-age=0, must-revalidate
  ```
  So by default **browsers revalidate on every load**. That is always correct, but costs a round trip per file. A long `max-age` is safe only for files whose URL changes when content changes (our versioned `vendor/opencv-4.13.0/`).

> **Source of truth:** the repository's [`netlify.toml`](../netlify.toml). The snippets in this note are kept in sync with it (2026-12-03); if they differ, `netlify.toml` wins.

## 3. `netlify.toml` for MotionGuard

```toml
[build]
  publish = "public"
  # No build command: plain static files.

# --- Security & privacy headers for every page -------------------------------
[[headers]]
  for = "/*"
  [headers.values]
    # Only this site may use the camera; no microphone, geolocation, etc.
    Permissions-Policy = "camera=(self), microphone=(), geolocation=()"
    Referrer-Policy = "no-referrer"
    X-Content-Type-Options = "nosniff"
    X-Frame-Options = "DENY"
    # connect-src 'self' means the page cannot send data to any other server.
    # 'wasm-unsafe-eval' allows compiling WebAssembly; 'unsafe-eval' is REQUIRED by opencv.js 4.13.0 (Embind uses new Function).
    Content-Security-Policy = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"

# --- OpenCV: versioned path → cache for a year ----------------------------------
[[headers]]
  for = "/vendor/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

# --- Only needed for a build with a separate .wasm file --------------------------
[[headers]]
  for = "/*.wasm"
  [headers.values]
    Content-Type = "application/wasm"

# --- App code: always revalidate so a new deploy is picked up -------------------
[[headers]]
  for = "/js/*"
  [headers.values]
    Cache-Control = "public, max-age=0, must-revalidate"
```

### About the CSP (verify before submitting)

* `wasm-unsafe-eval` is the CSP keyword that permits `WebAssembly.compile/instantiate` without allowing JS `eval`.
* **`'unsafe-eval'` is required.** (**Verified 2026-12-03**, headless Chromium 158: without `'unsafe-eval'` the official opencv.js 4.13.0 throws `EvalError … 'unsafe-eval' is not an allowed source of script` and never initialises; Embind creates functions with `new Function(...)`. A looser CSP on the worker script alone did not help, because Chromium applied the page's policy to the dedicated worker. Details: `knowledge/wasm-worker-expert/docs/05-webassembly-security-and-csp.md`.) Trade-off for the report: the policy still allows no inline scripts and no third-party origins, so `'unsafe-eval'` can only evaluate strings produced by our own self-hosted files. Keep testing new policies as `Content-Security-Policy-Report-Only` first.
* `connect-src 'self'` is a strong, checkable **privacy guarantee**: even buggy code cannot `fetch()` to another server.

## 4. MIME types

* **`.js` / `.html` / `.css`:** Netlify serves standard types. `X-Content-Type-Options: nosniff` makes the browser refuse scripts served with the wrong type.
* **`.wasm`:** per MDN, if a response has *"an incorrect MIME type (instead of `application/wasm`), the promise rejects with a `TypeError`"* when using `WebAssembly.instantiateStreaming` ([MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static)). Emscripten loaders use streaming compilation and may fall back to `ArrayBuffer` compilation, but don't rely on that. The Netlify docs read for this research **do not state** the default `Content-Type` for `.wasm`, so the explicit `[[headers]]` rule above removes the doubt.
* **Default single-file `opencv.js`** embeds the Wasm as base64 ([build docs](https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_setup/js_setup.markdown)), so **no `.wasm` request happens at all**.

Check after deploying: DevTools → Network → click `opencv.js` (and any `.wasm`) → *Headers* → `content-type`, `cache-control`.

## 5. HTTPS and the camera

`getUserMedia` only works in a **secure context** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)). Netlify sites are served over HTTPS (`https://<name>.netlify.app`). For local testing use `http://localhost` (also a secure context), **not** `file://` with workers: browsers block `new Worker()` from `file://` origins in practice.

```bash
cd public && python3 -m http.server 8080      # then open http://localhost:8080
```

## 6. Deploy steps

**Option A: Git (recommended):**
1. Push the repo to GitHub.
2. Netlify → *Add new site* → *Import an existing project* → choose the repo.
3. Build command: *(empty)*. Publish directory: `public` (read from `netlify.toml`).
4. Every push to `main` redeploys. Deploy Previews for pull requests.

**Option B: CLI:**
```bash
npx netlify-cli deploy --dir=public            # draft URL to test
```
```bash
npx netlify-cli deploy --dir=public --prod     # publish
```

**Option C: Drag and drop:** drag the `public/` folder onto Netlify Drop. Because only that folder is uploaded, the root `netlify.toml` is not included. Put the same rules in a `public/_headers` file (the docs' `_headers` syntax) so they still apply. *(Design choice: keeping a `_headers` copy in `public/` makes the headers work for every deploy method.)*

## 7. Post-deploy checklist

- [ ] Site loads over `https://`. No mixed-content warnings.
- [ ] Network tab: **no requests to any host other than the site itself** (filter by "Domain").
- [ ] `opencv.js` → `cache-control: public, max-age=31536000, immutable`. Second load shows *(disk cache)* or *(memory cache)*.
- [ ] Response headers include `permissions-policy` and `content-security-policy`. Console shows **no CSP violations**.
- [ ] Start → permission prompt → video appears → boxes drawn. Stop → camera light off.
- [ ] Lighthouse *Best Practices* has no console errors.

## Sources

* Netlify docs home: https://docs.netlify.com/
* Create deploys: https://docs.netlify.com/deploy/create-deploys/
* File-based configuration: https://docs.netlify.com/build/configure-builds/file-based-configuration/
* Custom headers: https://docs.netlify.com/manage/routing/headers/
* Caching overview: https://docs.netlify.com/build/caching/caching-overview/
* MDN, instantiateStreaming (MIME rule): https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
* MDN, Loading and running Wasm: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Loading_and_running
* MDN, Permissions-Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy
* OpenCV.js build options: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_setup/js_setup.markdown
