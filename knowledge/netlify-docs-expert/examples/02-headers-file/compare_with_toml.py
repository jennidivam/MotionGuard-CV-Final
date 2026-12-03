"""Check that _headers and netlify.toml declare exactly the same header rules.
Run:  python3 compare_with_toml.py [_headers] [netlify.toml]     (Python 3.11+, stdlib only)"""
import sys, tomllib
from pathlib import Path

here = Path(__file__).parent
headers_path = Path(sys.argv[1]) if len(sys.argv) > 1 else here / '_headers'
toml_path = Path(sys.argv[2]) if len(sys.argv) > 2 else here.parent / '01-netlify-toml' / 'netlify.toml'

def parse_headers_file(text):
    """Netlify _headers: unindented line = path, indented 'Name: value' lines = headers, '#' = comment."""
    rules, path = {}, None
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        if not raw[0].isspace():
            path = line
            rules.setdefault(path, {})
        else:
            name, _, value = line.partition(':')
            rules[path][name.strip()] = value.strip()
    return rules

with open(toml_path, 'rb') as f:
    toml = tomllib.load(f)
from_toml = {h['for']: dict(h['values']) for h in toml.get('headers', [])}
from_file = parse_headers_file(headers_path.read_text())

ok = True
for path in sorted(set(from_toml) | set(from_file)):
    a, b = from_toml.get(path), from_file.get(path)
    if a != b:
        ok = False
        print(f'MISMATCH {path}\n  toml:     {a}\n  _headers: {b}')
print(f"build.publish = {toml['build']['publish']!r}, rules: {len(from_toml)}")
print('PASS _headers == netlify.toml' if ok else 'FAIL')
sys.exit(0 if ok else 1)
