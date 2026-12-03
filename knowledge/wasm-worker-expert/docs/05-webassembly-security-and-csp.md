# 05 · WebAssembly security model and the CSP that OpenCV.js needs

## 1. WebAssembly security model (Sourced: webassembly.org/docs/security)

- "Each WebAssembly module executes within a sandboxed environment separated from the host runtime using fault isolation techniques." Modules "can't escape the sandbox without going through appropriate APIs".
- "Each module is subject to the security policies of its embedding." In a browser this includes the same-origin policy. Wasm gets no network or camera access of its own; OpenCV.js can only do what the worker's JS allows.
- Out-of-bounds memory access **traps** (stops execution) instead of corrupting the host. A C++ assertion in OpenCV surfaces as a thrown JS value; see [02](02-web-workers-and-lifecycle.md) §3.
- **Design choice for MotionGuard:**
  - the privacy guarantee is enforced by CSP `connect-src 'self'` and by the code never calling `fetch`/`XMLHttpRequest` with frame data;
  - the Wasm sandbox adds isolation but is not itself a privacy control.

## 2. CSP keywords (Sourced: MDN `script-src`)

- `'wasm-unsafe-eval'` "controls WebAssembly execution". Without it (when a CSP is set), "WebAssembly is blocked from loading and executing".
- `'unsafe-eval'` "permits both compilation (and instantiation) of WebAssembly and, for example, the use of the eval operation in JavaScript". If `'unsafe-eval'` is present it "overrides any occurrence of `'wasm-unsafe-eval'`".

## 3. What OpenCV.js 4.13.0 actually needs (Observed 2026-12-03, Chromium 158.0.8127.36)

| Page CSP `script-src` | Result |
|---|---|
| `'self' 'wasm-unsafe-eval'` | **fails**: `EvalError: Evaluating a string as JavaScript violates … 'unsafe-eval' is not an allowed source` |
| `'self' 'wasm-unsafe-eval' 'unsafe-eval'` | loads; `ready` in ≈0.5 s |
| looser CSP header served only on the worker script, strict page CSP | **still fails**: Chromium applied the page's policy to the dedicated worker |

- **Cause (Observed):** the Embind glue in the official build creates functions with `new Function(...)`; there are 2 occurrences in `opencv.js`. That is JS eval, which `'wasm-unsafe-eval'` does not cover.
- This settles the **Verify** in project `docs/05-netlify-deployment.md` (the `new Function` note): the CSP shown there (`script-src 'self' 'wasm-unsafe-eval'`) **blocks** the official 4.13.0 opencv.js.
- **Decision input for the orchestrator (Design choice, recommended):**
  - ship `script-src 'self' 'unsafe-eval'` (the `'wasm-unsafe-eval'` token is then redundant but harmless);
  - keep every other directive strict: `default-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`;
  - document the trade-off in the report: no inline scripts and no third-party origins limit what `'unsafe-eval'` exposes;
  - the alternative is a custom OpenCV.js build without dynamic Embind codegen, which is out of scope.
- **Verify:**
  - repeat the strict-CSP test on Firefox and Safari;
  - re-test on the live Netlify URL with the real `_headers` file;
  - make sure the worker reports `fatal` (not a hang) if the header is ever wrong. Example 01 confirms the `fatal` path in Chromium.

## 4. MIME types and loading (Sourced: MDN)

- `WebAssembly.instantiateStreaming` rejects with `TypeError` if the response is not `application/wasm`. **Observed:** this does not apply to the single-file 4.13.0 `opencv.js`, which embeds the Wasm as base64. Keep the Netlify rule for `*.wasm` anyway, in case a split build is used later.
- Worker scripts must be served as JavaScript (`text/javascript`), or the `Worker` constructor fails.

## Sources
- WebAssembly security: https://webassembly.org/docs/security/
- MDN CSP `script-src`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
- MDN `WebAssembly.instantiateStreaming()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- MDN Loading and running WebAssembly: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Loading_and_running
- MDN `Worker()` constructor: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- Project research: [`../../../docs/03-opencv-wasm-workers.md`](../../../docs/03-opencv-wasm-workers.md), [`../../../docs/05-netlify-deployment.md`](../../../docs/05-netlify-deployment.md)
