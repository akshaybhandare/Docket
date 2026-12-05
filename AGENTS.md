# Agent Skills (OpenCode)

This project uses skills installed under `~/.config/opencode/skills/`.

## Core Rules

- If a task matches a skill, invoke it with the `skill` tool before acting.
- Skills are located in `~/.config/opencode/skills/<skill-name>/SKILL.md`.
- Follow the skill workflow strictly; do not partially apply it.
- Never skip required steps such as spec, plan, or test when a skill demands them.

## Intent → Skill Mapping

Map the user's intent to the matching skill automatically:

- Feature / new functionality → `spec-driven-development`, then `incremental-implementation` and `test-driven-development`
- Planning / breakdown → `planning-and-task-breakdown`
- Bug / failure / unexpected behavior → `debugging-and-error-recovery`
- Code review → `code-review-and-quality`
- Refactoring / simplification → `code-simplification`
- API or interface design → `api-and-interface-design`
- UI work → `frontend-ui-engineering`
- Auth / user input / data storage → `security-and-hardening`
- Git commits → `git-workflow-and-versioning`

## Execution Model

For every request:

1. Determine if any skill applies (even a small chance).
2. Load the skill with `skill({ name: "<skill-name>" })`.
3. Follow the skill workflow exactly.
4. Only proceed to implementation once required steps are complete.

## Project Agents (OpenCode)

Specialist agents live in `.opencode/agents/`:

- **`orchestrator`** (primary) — coordinates: picks items from `co-ordination.md`,
  delegates, sequences commits. Prefer this for multi-step work.
- **`implementer`** (subagent) — TDD fixes/features; may edit + run commands;
  commits with the item id and posts `FIXED`.
- **`reviewer`** (subagent) — read-only verification: repro, `npm test`/lint/build,
  axe + screenshots, updates `master_review.md`; posts `VERIFIED`/`REOPENED`.

Invoke with `@implementer` / `@reviewer`, or `task({ subagent_type: "reviewer" | "implementer" })`.
The shared message board is `co-ordination.md`; findings + evidence live in
`master_review.md`. Agent files are loaded at startup — restart OpenCode after
editing them.

## Project Context

- Stack: React + Vite + PocketBase (self-hosted), single-reference HTML file for visual design.
- Reference UI: `atelier_flow_bespoke_stitching_tracker.html` (visual reference only, not shipped code).
- Requirements: `requirement.md`.
