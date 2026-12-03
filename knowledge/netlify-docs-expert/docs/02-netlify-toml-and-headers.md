# 02 · netlify.toml and `_headers`

Netlify offers two ways to set custom headers (Sourced: Netlify "Custom headers"):
- a plain-text `_headers` file in the **publish directory**;
- `[[headers]]` tables in `netlify.toml`.

## `netlify.toml` (Sourced: "File-based configuration")

- It sits at the repo root (or set the base/package directory). Paths are relative to the base directory.
- `[build]` keys include `base`, `publish` and `command`.
  - MotionGuard sets only `publish = "public"`.
  - An empty `command = ""` is not described in the docs, so the key is simply omitted. *Design choice.*
- Netlify publishes a JSON schema for `netlify.toml` that editors can use for validation.
- Header syntax:
  ```toml
  [[headers]]
    for = "/*"
    [headers.values]
      X-Frame-Options = "DENY"
  ```
  Multi-value headers use multiline strings.
- Validate locally: `python3 -c "import tomllib; tomllib.load(open('netlify.toml','rb'))"`. This only checks TOML syntax, not Netlify semantics.

## `_headers` syntax (Sourced)

- A path line is followed by indented `Name: value` lines.
- "Any line beginning with `#` will be ignored as a comment."
- Header field names are case-insensitive.
- Repeating a field name gives a multi-value header. Netlify concatenates the values into one header (RFC 7230).
- If a generator excludes `_`-prefixed files (e.g. Jekyll), configure it to include `_headers`. MotionGuard has no generator.

## Paths: wildcards and placeholders (Sourced)

- `*` can be used anywhere inside a path segment. `:placeholder` only at the start of a segment.
- The two cannot be mixed in one segment.
- Header path matching differs from redirect splats.

## Limits (Sourced)

- Headers apply only to files served from Netlify's backing store. They do **not** apply to proxied content or responses from functions or edge functions. MotionGuard has neither.
- Headers are **global**: they "cannot be scoped for specific branches or deploy contexts" (there is a documented workaround).
- Headers Netlify ignores: `Accept-Ranges`, `Age`, `Allow`, `Alt-Svc`, `Connection`, `Content-Encoding`, `Content-Length`, `Content-Range`, `Date`, `Location` (use redirects), `Server`, `Set-Cookie` (may be overridden), `Trailer`, `Transfer-Encoding`, `Upgrade`.
  - `Content-Type`, `Cache-Control` and the security headers are **not** on that list, so they can be set.

## MotionGuard: keep both files identical (Design choice)

- `netlify.toml` covers Git and CLI deploys from the repo root.
- `public/_headers` covers drag-and-drop of `public/`.
- When both are deployed, each rule is declared twice with the same value. The Netlify page read here does not describe how duplicates from the two sources are combined. **Verify** on the first deploy with `curl -sI` that each header appears **once**. The verify script checks that there is exactly one CSP header.
- [`../examples/02-headers-file/compare_with_toml.py`](../examples/02-headers-file/compare_with_toml.py) fails if the two files drift.

## Sources
- https://docs.netlify.com/manage/routing/headers/
- https://docs.netlify.com/build/configure-builds/file-based-configuration/
- https://docs.netlify.com/build/configure-builds/overview/
- https://docs.python.org/3/library/tomllib.html
