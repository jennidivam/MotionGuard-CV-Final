#!/usr/bin/env python3
"""Audit MotionGuard's Claude Code team: .claude/agents/*.md and .claude/skills/*/SKILL.md.

Usage:  python3 audit_team.py /path/to/repo        (needs PyYAML: pip install pyyaml)
Exit code: 0 = no errors (warnings allowed), 1 = errors found, 2 = bad usage.

Checks (rules from https://code.claude.com/docs/en/sub-agents and /skills, plus MotionGuard design choices):
  agents  - frontmatter starts on line 1 and parses as YAML; name present, unique, no ':' / leading '-', <=256 chars,
            kebab-case; description present; model valid and as expected; color valid; tools known;
            only the orchestrator has the Agent tool; every preloaded skill exists and can be preloaded
  skills  - SKILL.md parses; name matches folder; description present; under 500 lines; preloaded by >=1 agent
  CLAUDE.md - team table lists the same agent names and models as the files
  docs/agent-brains.md - model column matches every agent file
"""
import pathlib, re, sys
import yaml

EXPECTED_MODELS = {  # Design choice: from docs/agent-brains.md (also checked against that table below)
    'orchestrator': 'fable', 'opencv-expert': 'fable', 'wasm-worker-expert': 'fable',
    'indexeddb-expert': 'sonnet', 'webcam-media-expert': 'sonnet', 'ui-designer': 'sonnet',
    'ux-accessibility-designer': 'sonnet', 'qa-tester': 'sonnet', 'netlify-docs-expert': 'haiku',
    'meta-agent': 'sonnet',
}
DELEGATOR = 'orchestrator'
VALID_MODELS = {'sonnet', 'opus', 'haiku', 'fable', 'inherit'}
VALID_COLORS = {'red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'}
KNOWN_TOOLS = {'Agent', 'Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash', 'Skill', 'TodoWrite', 'WebFetch',
               'WebSearch', 'NotebookEdit', 'AskUserQuestion', 'SendMessage', 'TaskCreate', 'TaskUpdate',
               'TaskList', 'TaskGet', 'TaskStop', 'Monitor'}
NAME_RE = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')

errors, warnings = [], []
def err(msg): errors.append(msg)
def warn(msg): warnings.append(msg)

def split_frontmatter(path):
    text = path.read_text(encoding='utf-8')
    lines = text.split('\n')
    if not lines or lines[0].strip() != '---':
        return None, None, text
    try:
        end = lines.index('---', 1)
    except ValueError:
        return None, None, text
    raw = '\n'.join(lines[1:end])
    return raw, '\n'.join(lines[end + 1:]), text

def parse(path):
    raw, body, text = split_frontmatter(path)
    if raw is None:
        err(f'{path.name}: frontmatter missing or does not start on line 1')
        return None, None, text
    try:
        data = yaml.safe_load(raw) or {}
    except yaml.YAMLError as e:
        err(f'{path.name}: YAML does not parse ({str(e).splitlines()[0]}). Claude Code skips such files. '
            f'Quote values containing ": ".')
        return None, raw, text
    if not isinstance(data, dict):
        err(f'{path.name}: frontmatter is not a mapping')
        return None, raw, text
    return data, raw, text

def as_list(v):
    if v is None: return []
    if isinstance(v, list): return [str(x).strip() for x in v]
    # comma-separated string, but keep commas inside Agent(...) together
    return [t.strip() for t in re.split(r',\s*(?![^()]*\))', str(v)) if t.strip()]

def main(root):
    agents_dir, skills_dir = root / '.claude' / 'agents', root / '.claude' / 'skills'
    if not agents_dir.is_dir() or not skills_dir.is_dir():
        print(f'usage: audit_team.py REPO_ROOT  (no .claude/agents or .claude/skills under {root})'); return 2

    # ---- skills ----
    skills = {}
    for d in sorted(p for p in skills_dir.iterdir() if p.is_dir()):
        f = d / 'SKILL.md'
        if not f.exists():
            err(f'skills/{d.name}: no SKILL.md'); continue
        data, raw, text = parse(f)
        n_lines = text.count('\n') + 1
        if data is None: continue
        skills[d.name] = data
        if data.get('name', d.name) != d.name:
            warn(f'skills/{d.name}: name "{data.get("name")}" differs from folder name')
        if not data.get('description'):
            err(f'skills/{d.name}: no description (Claude uses it to decide when to load the skill)')
        if n_lines >= 500:
            warn(f'skills/{d.name}: {n_lines} lines; docs advise keeping SKILL.md under 500')

    # ---- agents ----
    agents, colors, preloaded = {}, {}, {}
    for f in sorted(agents_dir.glob('*.md')):
        data, raw, _ = parse(f)
        if data is None: continue
        name = data.get('name')
        if not name:
            err(f'{f.name}: no name (Claude Code treats it as documentation)'); continue
        name = str(name)
        if ':' in name or name.startswith('-') or len(name) > 256:
            err(f'{f.name}: invalid name "{name}" (":" / leading "-" / >256 chars)')
        if not NAME_RE.match(name):
            warn(f'{f.name}: name "{name}" is not kebab-case')
        if name in agents:
            err(f'{f.name}: duplicate name "{name}" (also in {agents[name]["_file"]})')
        data['_file'] = f.name
        agents[name] = data
        if not data.get('description'):
            err(f'{f.name}: no description (Claude Code skips the file)')

        model = data.get('model')
        if model is None:
            warn(f'{f.name}: no model (falls back to the subagent model order)')
        elif str(model) not in VALID_MODELS and not str(model).startswith('claude-'):
            err(f'{f.name}: unknown model "{model}"')
        if name in EXPECTED_MODELS and model != EXPECTED_MODELS[name]:
            err(f'{f.name}: model {model}, roster says {EXPECTED_MODELS[name]}')

        color = data.get('color')
        if color is not None:
            if color not in VALID_COLORS: err(f'{f.name}: invalid color "{color}"')
            colors.setdefault(color, []).append(name)

        tools = as_list(data.get('tools'))
        base = [re.sub(r'\(.*\)$', '', t) for t in tools]
        for t in base:
            if t not in KNOWN_TOOLS and not t.startswith('mcp__'):
                warn(f'{f.name}: tool "{t}" not in the known-tools list (check spelling)')
        if 'Agent' in base and name != DELEGATOR:
            err(f'{f.name}: has the Agent tool; only {DELEGATOR} may delegate')
        if name == DELEGATOR:
            if 'Agent' not in base:
                err(f'{f.name}: orchestrator lacks the Agent tool')
            m = re.search(r'Agent\(([^)]*)\)', ', '.join(tools))
            allowed = {a.strip() for a in m.group(1).split(',')} if m else set()
            if m:
                expected = set(EXPECTED_MODELS) - {DELEGATOR}
                if allowed != expected:
                    err(f'{f.name}: Agent() allowlist differs from roster: missing {sorted(expected - allowed)}, '
                        f'extra {sorted(allowed - expected)}')
        if data.get('tools') is None:
            warn(f'{f.name}: no tools field, so it inherits every tool (including Agent)')

        for s in as_list(data.get('skills')):
            preloaded.setdefault(s, []).append(name)
            if s not in skills:
                err(f'{f.name}: preloads unknown skill "{s}"')
            elif skills[s].get('disable-model-invocation') is True:
                err(f'{f.name}: preloads "{s}", which sets disable-model-invocation and cannot be preloaded')

    for n in EXPECTED_MODELS:
        if n not in agents: err(f'roster agent "{n}" has no file in .claude/agents')
    for n in agents:
        if n not in EXPECTED_MODELS: warn(f'agent "{n}" is not in the roster list in this script')
    for s in skills:
        if s not in preloaded: warn(f'skill "{s}" is not preloaded by any agent (unused?)')
    for c, names in colors.items():
        if len(names) > 1: warn(f'color "{c}" shared by {", ".join(names)} (hard to tell apart in the UI)')

    # ---- docs/agent-brains.md table ----
    ab = root / 'docs' / 'agent-brains.md'
    if ab.exists():
        brows = dict(re.findall(r'^\|\s*`([a-z0-9-]+)`\s*\|\s*\*\*[^|]+\*\*\s*\|\s*`(\w+)`', ab.read_text(), re.M))
        for n, d in agents.items():
            if n not in brows: err(f'docs/agent-brains.md has no row for "{n}"')
            elif brows[n] != d.get('model'): err(f'docs/agent-brains.md says {n} uses {brows[n]}, file says {d.get("model")}')
        for n in brows:
            if n not in agents: err(f'docs/agent-brains.md lists "{n}" but there is no such agent file')
    else:
        warn('docs/agent-brains.md not found')

    # ---- CLAUDE.md team table ----
    cm = root / 'CLAUDE.md'
    if cm.exists():
        rows = re.findall(r'^\|\s*`([a-z0-9-]+)`\s*\|\s*\*\*[^|]+\*\*\s*\|\s*(\w+)\s*\|', cm.read_text(), re.M)
        table = dict(rows)
        for n, d in agents.items():
            if n not in table: err(f'CLAUDE.md team table has no row for "{n}"')
            elif table[n] != d.get('model'): err(f'CLAUDE.md says {n} uses {table[n]}, file says {d.get("model")}')
        for n in table:
            if n not in agents: err(f'CLAUDE.md lists "{n}" but there is no such agent file')
    else:
        warn('no CLAUDE.md at repo root')

    # ---- report ----
    print(f'Agents: {len(agents)}  Skills: {len(skills)}')
    for s in sorted(skills):
        print(f'  skill {s:24} preloaded by {len(preloaded.get(s, []))}: {", ".join(preloaded.get(s, [])) or "-"}')
    print(f'\nERRORS ({len(errors)})'); [print('  - ' + e) for e in errors]
    print(f'WARNINGS ({len(warnings)})'); [print('  - ' + w) for w in warnings]
    return 1 if errors else 0

if __name__ == '__main__':
    if len(sys.argv) != 2:
        print(__doc__); sys.exit(2)
    sys.exit(main(pathlib.Path(sys.argv[1]).resolve()))
