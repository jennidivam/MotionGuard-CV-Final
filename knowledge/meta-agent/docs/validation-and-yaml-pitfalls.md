# Validating agent and skill files; the YAML colon pitfall

Reference notes for Milo.

## What the docs say (Sourced)

- *"YAML that doesn't parse: Claude Code reads no fields from the file, skips it, and writes the parse error to the debug log."* Run with `--debug` to see it. ([sub-agents](https://code.claude.com/docs/en/sub-agents))
- *"To find files in an `agents` directory whose frontmatter doesn't parse, run `claude plugin validate` against the directory."* It checks only the named directory and doesn't flag a parsed file with no `name`. (same page)

## What we observed (tested)

**Tested 2026-12-03, Claude Code 2.1.335, PyYAML 6.0.3**, in a scratch folder with two agent files:

```yaml
description: Reviews code. Use when: the user asks for a review        # bad-agent.md (unquoted)
description: "Reviews code. Use when: the user asks for a review"      # good-agent.md (quoted)
```

- `claude plugin validate agents` → `√ Validation passed`, exit 0 (for both files).
- PyYAML `safe_load` on bad-agent → `mapping values are not allowed here`; good-agent parsed.

So in this version the validator did **not** flag a description that a standard YAML parser rejects. *Verify:* whether Claude Code's own loader accepts or skips `bad-agent` was **not** tested (it would need `claude --debug` with an interactive session). Either way, a file whose validity depends on a lenient parser is a liability.

## Rules (Design choice)

1. **Double-quote every `description`** (and any value containing `: `, `#`, leading `*`, `&`, `!`, `[`, `{`, or `@`). Escape inner `"` as `\"`.
2. Run **both** checks after every change:
   ```bash
   claude plugin validate .claude/agents
   ```
   ```bash
   python3 -I knowledge/meta-agent/examples/audit_team.py .
   ```
3. Treat any audit **error** as blocking; record warnings in `audit-log.md`.
4. Lists: prefer YAML block lists for `skills:`; `tools:` as a comma string is fine but keep `Agent(a, b)` on one line.
5. No tabs in frontmatter; the opening `---` is line 1 (no BOM, no blank line before it).

## Sources

- https://code.claude.com/docs/en/sub-agents
- https://yaml.org/spec/1.2.2/ (plain scalars cannot contain ": "; not fetched in this session, *Verify*)
