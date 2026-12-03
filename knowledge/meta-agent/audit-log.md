# Audit log (append-only)

| Date | Checked | Findings | Changes |
|---|---|---|---|
| 2026-12-03 | `audit_team.py` (knowledge/meta-agent/examples) on 10 agents + 12 skills; `claude plugin validate` behaviour re-checked in a scratch folder | 0 errors. Warnings: colour purple shared by orchestrator + meta-agent; green shared by indexeddb-expert + netlify-docs-expert. All 12 skills preloaded by ≥ 2 agents. `claude plugin validate` (2.1.335) passed an unquoted `description: … Use when: …` that PyYAML rejects | None (report only; colour change is optional, for the orchestrator to decide) |
| 2026-12-03 | Models and personalities per docs/agent-brains.md; audit_team.py also checks that table | audit_team.py: 0 errors, 2 colour warnings; broken copy (netlify haiku→sonnet) caught by 3 checks, exit 1 | Set models (fable ×3, sonnet ×6, haiku ×1), added Working personality sections |
