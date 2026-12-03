# Meta-agent knowledge (Milo)

Read this folder before creating, changing or auditing agents and skills, and prefer these notes over memory.

## Reference notes (`docs/`)

| File | Covers |
|---|---|
| [docs/subagent-file-format.md](docs/subagent-file-format.md) | Frontmatter fields, `Agent(...)` allowlist scope, files Claude Code skips, scope priority |
| [docs/skill-file-format.md](docs/skill-file-format.md) | SKILL.md fields, 500-line / 1,536-char limits, `user-invocable` vs `disable-model-invocation`, preloading |
| [docs/validation-and-yaml-pitfalls.md](docs/validation-and-yaml-pitfalls.md) | What `claude plugin validate` checks, the unquoted `: ` pitfall (tested), quoting rules |
| [docs/audit-procedure.md](docs/audit-procedure.md) | 8-step team audit and how to record it |

## Examples (`examples/`)

| File | Shows | Test status |
|---|---|---|
| [examples/audit_team.py](examples/audit_team.py) | PyYAML audit: parse, names, models vs roster, colours, tools, Agent only on orchestrator, skill refs, unused skills, CLAUDE.md table | Tested 2026-12-03 on the repo: 0 errors, 2 warnings (shared colours), exit 0. On a copy with 4 injected faults: all 4 caught, exit 1 |
| [examples/agent-template.md](examples/agent-template.md) | Template for a new agent file + checklist | Filled in and audited in a scratch copy, 2026-12-03 (expected roster/table findings only) |

Run the audit from the repo root:
```bash
python3 -I knowledge/meta-agent/examples/audit_team.py .
```

## Working files

- [`audit-log.md`](audit-log.md): append-only audit history

## Project links

- [`../../docs/expert-roster.md`](../../docs/expert-roster.md): source of truth for agents, skills, ownership
- [`../../CLAUDE.md`](../../CLAUDE.md): team operating rules
- Claude Code subagents: https://code.claude.com/docs/en/sub-agents
- Claude Code skills: https://code.claude.com/docs/en/skills
