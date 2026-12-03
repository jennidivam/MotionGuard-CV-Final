# Subagent file format (`.claude/agents/*.md`)

Reference notes for Milo. **Sourced** from the Claude Code subagents page (cached 2026-12-03; Claude Code 2.1.335 installed in the research container). Re-check the page before relying on version-specific fields.

## Shape

A Markdown file: YAML frontmatter between `---` lines (the opening `---` must be **line 1**), then the system prompt as Markdown. *"Only `name` and `description` are required."*

## Fields used by MotionGuard

| Field | Rule (Sourced) | MotionGuard use (Design choice) |
|---|---|---|
| `name` | Unique, ≤ 256 chars, can't contain `:`, can't start with `-`. Filename need not match. | kebab-case role name; file `NN-name.md` for ordering |
| `description` | *"When Claude should delegate to this subagent."* | Persona + when to use; **always double-quoted** (see validation note) |
| `tools` | Comma-separated string or YAML list; omitted = inherit all. If nothing resolves, the subagent usually fails to launch. | Explicit list for every agent; only `orchestrator` has `Agent(...)` |
| `disallowedTools` | Removed from inherited/specified list; `Bash(git push *)` removes the whole tool | Not used |
| `model` | `sonnet`, `opus`, `haiku`, `fable`, full ID, or `inherit` | Per roster: opus for orchestrator/wasm/meta, haiku for netlify-docs, sonnet otherwise |
| `skills` | Preloaded at startup; *"the full skill content is injected"*. Subagents can still invoke other skills via the Skill tool. | Shared contracts and rules preloaded per role |
| `color` | `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan` | One per agent (two pairs currently share; see audit) |
| `maxTurns` | Output returned marked partial at the limit; can be resumed | Not set |
| `memory` | `user`, `project`, or `local` | Not set (knowledge lives in `knowledge/`) |
| `effort`, `permissionMode`, `isolation`, `background`, `hooks`, `mcpServers`, `initialPrompt`, `omitClaudeMd`, `autoCompactWindow`, `experimental` | See the page | Not used |

## The `Agent(...)` allowlist

*"The `Agent(agent_type)` allowlist syntax applies only to an agent running as the main thread with `claude --agent`. In a subagent definition, listing `Agent` in `tools` lets that subagent spawn subagents of its own while the depth limit allows it, but any type list inside the parentheses is ignored."* So the allowlist on `orchestrator` only restricts anything when started as `claude --agent orchestrator`, and **no specialist may list `Agent`**.

## Files Claude Code skips (Sourced)

- No `name` → treated as documentation.
- Opening `---` not on line 1 → treated as documentation.
- `name` starting with `-`, containing `:`, or > 256 chars → skipped, error in debug log.
- `name` but no `description` → skipped.
- **YAML that doesn't parse → skipped**, parse error in the debug log (`claude --debug`).

## Scope and priority

Managed settings (1) > `--agents` CLI flag (2) > `.claude/agents/` (3) > `~/.claude/agents/` (4) > plugin `agents/` (5). A same-named user agent is shadowed by the project one.

## Sources

- https://code.claude.com/docs/en/sub-agents
