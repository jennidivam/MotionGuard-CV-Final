# Shared knowledge (read by every agent)

Read these before any MotionGuard task:

- [`../../CLAUDE.md`](../../CLAUDE.md): team structure and how work flows through the orchestrator
- [`../../docs/README.md`](../../docs/README.md): project summary, architecture, key decisions, sources
- [`../../docs/07-privacy-responsible-design.md`](../../docs/07-privacy-responsible-design.md): privacy rules (also the `privacy-guardrails` skill)
- [`../../docs/expert-roster.md`](../../docs/expert-roster.md): who owns what (§5.3), contracts (§5.1–5.2), workflow (§6)

Rule: **read your own `knowledge/<agent-name>/` folder (README → docs/ → examples/) before answering, and prefer it over memory.** Every note cites official sources; every example records its test status. Project-wide facts live in `docs/`; agent-specific references and examples live in the agent's folder.

## Index of agent knowledge folders
| Agent | Folder |
|---|---|
| orchestrator | [../orchestrator/](../orchestrator/README.md) |
| opencv-expert | [../opencv-expert/](../opencv-expert/README.md) |
| wasm-worker-expert | [../wasm-worker-expert/](../wasm-worker-expert/README.md) |
| indexeddb-expert | [../indexeddb-expert/](../indexeddb-expert/README.md) |
| webcam-media-expert | [../webcam-media-expert/](../webcam-media-expert/README.md) |
| ui-designer | [../ui-designer/](../ui-designer/README.md) |
| ux-accessibility-designer | [../ux-accessibility-designer/](../ux-accessibility-designer/README.md) |
| qa-tester | [../qa-tester/](../qa-tester/README.md) |
| netlify-docs-expert | [../netlify-docs-expert/](../netlify-docs-expert/README.md) |
| meta-agent | [../meta-agent/](../meta-agent/README.md) |
