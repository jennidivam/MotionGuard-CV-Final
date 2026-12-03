#!/usr/bin/env python3
"""Local static server for MotionGuard that applies the netlify.toml headers.

Usage:  python3 scripts/serve-local.py [PORT] [--root public]
        PORT defaults to 8080. Binds 127.0.0.1 only. Requires Python 3.11+ (tomllib).

Why: local tests then run under the same CSP, Permissions-Policy and cache rules as Netlify.

Header rules (Design choice; Netlify's exact precedence is not written in the docs we read,
see knowledge/netlify-docs-expert/docs/02-netlify-toml-and-headers.md, so verify on the live site):
  1. Start with the Netlify default for static assets: Cache-Control: public, max-age=0, must-revalidate.
  2. Each [[headers]] `for` pattern is matched against the full request path (decoded, query removed).
     `*` matches any run of characters, including '/'. Other characters match literally.
     `/` matches only the root path. `/*` matches every path.
  3. Rules are applied in file order. Every matching rule applies. When two matching rules set the
     same header (name compared case-insensitively), the LATER rule in netlify.toml wins.
  4. The rules also apply to 404 responses for the requested path.

Content types: a [[headers]] Content-Type always wins; otherwise the extension map below is used,
then the stdlib mimetypes table, then application/octet-stream.

Files: GET and HEAD only. A directory request serves its index.html if present, never a listing.
Paths that escape the root (..) or resolve through a symlink outside it give 404.
"""
import argparse
import mimetypes
import re
import sys
import tomllib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

REPO_ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = REPO_ROOT / "netlify.toml"
DEFAULT_PORT = 8080

# Explicit types for the extensions this app serves. The stdlib table can differ by OS.
MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".wasm": "application/wasm",
    ".svg": "image/svg+xml",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
}

# Netlify's default cache header for static assets (docs/04-caching-mime-https.md).
DEFAULT_HEADERS = {"Cache-Control": "public, max-age=0, must-revalidate"}


def pattern_to_regex(pattern):
    """Turn a netlify.toml `for` pattern into an anchored regex. Only '*' is special."""
    return re.compile("^" + ".*".join(re.escape(part) for part in pattern.split("*")) + "$")


def load_rules(config_path):
    """Return [(compiled_regex, values_dict)] in file order from netlify.toml."""
    with open(config_path, "rb") as fh:
        config = tomllib.load(fh)
    rules = []
    for block in config.get("headers", []):
        pattern = block.get("for")
        values = block.get("values", {})
        if not pattern:
            continue
        rules.append((pattern_to_regex(pattern), dict(values)))
    return rules


def headers_for(path, rules):
    """Merge default headers and every matching rule. Later rules win per header name."""
    merged = {}  # lowercase name -> (display name, value)
    for name, value in DEFAULT_HEADERS.items():
        merged[name.lower()] = (name, value)
    for regex, values in rules:
        if regex.match(path):
            for name, value in values.items():
                merged[name.lower()] = (name, str(value))
    return {display: value for display, value in merged.values()}


def content_type_for(file_path):
    suffix = file_path.suffix.lower()
    if suffix in MIME_OVERRIDES:
        return MIME_OVERRIDES[suffix]
    guessed, _ = mimetypes.guess_type(file_path.name)
    return guessed or "application/octet-stream"


def make_handler(root, rules):
    root_resolved = root.resolve()

    class Handler(BaseHTTPRequestHandler):
        server_version = "motionguard-local"
        sys_version = ""

        def do_GET(self):
            self._serve(send_body=True)

        def do_HEAD(self):
            self._serve(send_body=False)

        def _serve(self, send_body):
            raw_path = urlsplit(self.path).path
            path = unquote(raw_path)
            if "\x00" in path:
                return self._send_error(400, "Bad request", path)
            target = self._resolve_target(path)
            if target is None or not target.is_file():
                return self._send_error(404, "Not found", path)

            body = target.read_bytes()
            self.send_response(200)
            extra = headers_for(path, rules)
            if not any(name.lower() == "content-type" for name in extra):
                extra["Content-Type"] = content_type_for(target)
            for name, value in extra.items():
                self.send_header(name, value)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if send_body:
                self.wfile.write(body)

        def _resolve_target(self, path):
            parts = [p for p in path.split("/") if p not in ("", ".")]
            if ".." in parts:
                return None
            target = root_resolved.joinpath(*parts)
            if path.endswith("/") or target.is_dir():
                target = target / "index.html"
            try:
                target.resolve().relative_to(root_resolved)
            except (ValueError, OSError):
                return None
            return target

        def _send_error(self, code, message, path):
            body = (message + "\n").encode("utf-8")
            self.send_response(code)
            for name, value in headers_for(path, rules).items():
                self.send_header(name, value)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def log_message(self, fmt, *args):
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    return Handler


def parse_args(argv):
    parser = argparse.ArgumentParser(description="Serve public/ locally with netlify.toml headers.")
    parser.add_argument("port", nargs="?", type=int, default=DEFAULT_PORT,
                        help="TCP port on 127.0.0.1 (default %(default)s)")
    parser.add_argument("--root", default="public",
                        help="folder to serve; relative paths are taken from the repo root (default %(default)s)")
    args = parser.parse_args(argv)
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    return args


def main(argv=None):
    args = parse_args(argv)
    root = Path(args.root)
    if not root.is_absolute():
        root = REPO_ROOT / root
    if not root.is_dir():
        sys.exit(f"error: root folder not found: {root}")
    if not CONFIG_PATH.is_file():
        sys.exit(f"error: netlify.toml not found at {CONFIG_PATH}")
    rules = load_rules(CONFIG_PATH)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(root, rules))
    print(f"Serving {root} with {len(rules)} header rules from {CONFIG_PATH.name}")
    print(f"Open: http://127.0.0.1:{args.port}/   (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
