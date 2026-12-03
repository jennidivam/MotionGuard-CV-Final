"""Verify MotionGuard's response headers on a deployed (or local) site. Python 3.8+, stdlib only.
Run:  python3 verify_headers.py https://<site>.netlify.app
      python3 verify_headers.py http://127.0.0.1:8080 --vendor /vendor/opencv-4.13.0/opencv.js --js /js/app.js
Exit 0 = all checks pass, 1 = at least one FAIL. Sends plain GET requests only, with no data."""
import argparse, email.message, sys, urllib.request, urllib.error
from urllib.parse import urljoin, urlparse

def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'header-check'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.headers
    except (urllib.error.URLError, OSError) as e:
        print(f'ERROR {url}: {e}')
        return None, email.message.Message()   # empty headers -> the checks below FAIL

def values(h, name):
    return h.get_all(name) or []

def csp(h):
    raw = '; '.join(values(h, 'Content-Security-Policy'))
    out = {}
    for part in raw.split(';'):
        tokens = part.split()
        if tokens:
            out[tokens[0].lower()] = set(tokens[1:])
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('base')
    ap.add_argument('--vendor', default='/vendor/opencv-4.13.0/opencv.js')
    ap.add_argument('--js', default='/js/app.js')
    a = ap.parse_args()
    base = a.base.rstrip('/') + '/'
    results = []
    def check(ok, what, got=''):
        results.append(ok)
        print(f"{'PASS' if ok else 'FAIL'}  {what}" + (f'   [got: {got}]' if not ok else ''))

    host = urlparse(base).hostname
    check(urlparse(base).scheme == 'https' or host in ('localhost', '127.0.0.1'),
          'HTTPS (secure context for getUserMedia), or localhost', base)

    status, h = fetch(base)
    check(status == 200, 'GET / returns 200', status)
    p = csp(h)
    check(len(values(h, 'Content-Security-Policy')) == 1, 'exactly one Content-Security-Policy header',
          len(values(h, 'Content-Security-Policy')))
    check(p.get('connect-src') == {"'self'"}, "CSP connect-src 'self' only (no data can be sent elsewhere)", p.get('connect-src'))
    check(p.get('script-src') == {"'self'", "'wasm-unsafe-eval'", "'unsafe-eval'"},
          "CSP script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' (opencv.js 4.13.0 needs eval)", p.get('script-src'))
    for d, v in (('default-src', "'self'"), ('worker-src', "'self'"), ('object-src', "'none'"),
                 ('base-uri', "'none'"), ('frame-ancestors', "'none'")):
        check(p.get(d) == {v}, f'CSP {d} {v}', p.get(d))
    pp = ', '.join(values(h, 'Permissions-Policy')).replace(' ', '')
    check('camera=(self)' in pp and 'microphone=()' in pp, 'Permissions-Policy camera=(self), microphone=()', pp)
    check(values(h, 'X-Content-Type-Options') == ['nosniff'], 'X-Content-Type-Options nosniff', values(h, 'X-Content-Type-Options'))
    check(values(h, 'Referrer-Policy') == ['no-referrer'], 'Referrer-Policy no-referrer', values(h, 'Referrer-Policy'))
    check(values(h, 'X-Frame-Options') == ['DENY'], 'X-Frame-Options DENY', values(h, 'X-Frame-Options'))

    status, h = fetch(urljoin(base, a.vendor.lstrip('/')))
    cc = ', '.join(values(h, 'Cache-Control')).replace(' ', '')
    check(status == 200, f'GET {a.vendor} returns 200', status)
    check('immutable' in cc and 'max-age=31536000' in cc and 'no-store' not in cc and 'no-cache' not in cc,
          f'{a.vendor}: Cache-Control long-lived + immutable, nothing contradicting', cc)
    ct = (h.get('Content-Type') or '').split(';')[0].strip()
    check(ct in ('text/javascript', 'application/javascript'), f'{a.vendor}: JavaScript MIME type (nosniff is on)', ct)

    status, h = fetch(urljoin(base, a.js.lstrip('/')))
    cc = ', '.join(values(h, 'Cache-Control')).replace(' ', '')
    check(status == 200 and ('must-revalidate' in cc or 'no-cache' in cc) and 'immutable' not in cc,
          f'{a.js}: revalidated on every load', f'{status} {cc}')

    print(f"\n{sum(results)}/{len(results)} checks passed")
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__':
    main()
