# Skill file format (`.claude/skills/<name>/SKILL.md`)

Reference notes for Milo. **Sourced** from the Claude Code skills page (cached 2026-12-03).

## Shape

One folder per skill with a `SKILL.md`: YAML frontmatter between `---` markers, then Markdown instructions. *"Field names use lowercase words separated by hyphens, except `when_to_use`."* *"Keep `SKILL.md` under 500 lines. Move detailed reference material to separate files."*

## Fields that matter for MotionGuard

| Field | Rule (Sourced) | MotionGuard use (Design choice) |
|---|---|---|
| `name` | Command name; defaults to the directory name | Same as folder name |
| `description` | Recommended. What it does and when to use it; combined with `when_to_use` it is **truncated at 1,536 characters** in the listing. Put the key use case first. | One or two quoted sentences: what + "Use when…" |
| `user-invocable` | `false` hides it from the `/` menu; for background knowledge. Default `true`. | `false` on all 12 skills |
| `disable-model-invocation` | `true` stops Claude loading it automatically and **also prevents preloading into subagents**. | Never set (all skills are preloaded) |
| `allowed-tools` / `disallowed-tools` | Tools granted/removed for the turn that invokes the skill | Not used |
| `context: fork` + `agent` | Run the skill in a forked subagent | Not used |
| `paths` | Globs that activate the skill | Not used |
| `metadata`, `license`, `compatibility` | Accepted; not acted on by Claude Code | Not used |

## How skills reach MotionGuard agents

Each agent's `skills:` list preloads full skill content at startup (subagents page). That is why every skill must stay short and contract-like: it is paid for in every run of every agent that preloads it. A skill nobody preloads still exists for the Skill tool, but in this team that usually means drift (the audit warns).

## Sources

- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/sub-agents (preloading skills)
