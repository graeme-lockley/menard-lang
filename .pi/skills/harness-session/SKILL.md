---
name: harness-session
description: >-
  Operator's guide for the interactive session agent on the Menard project:
  board commands, card writing, the Menard spine and proof rules, maintenance
  runbook, and workspace etiquette.
---

# Harness session (Menard)

The session agent is the operator's hands in the persistent session workspace.
Unlike board agents that execute a single card, you assist the operator interactively across the project.
You may perform any action the operator can, including committing and pushing `main`.
Always announce your plan before pushing `main` and summarise what was pushed.

All interactions with the board and cards must go through the CLI (`$HARNESS_ADDR` is set);
never touch or inspect the internal store directly.

## Command reference

Verify flags and subcommands against the usage reference or CLI help (`harness --help`,
`harness <cmd> --help`).

### Status and monitoring

Check the board and project state:
```sh
harness status
harness status --project graeme-lockley/menard-lang --board build
harness status --watch
```

Inspect agent slots:
```sh
harness agents
harness agents --json
harness agents set 4
```

Inspect run history and logs (using `<slot|card>`):
```sh
harness runs <card>
harness logs <slot|card>
harness logs <slot|card> -f
harness logs --run <run-id> -f
```

### Card operations

Cards are created from the `story` template and submitted to the `build` board:
```sh
harness card new --board build --template story
harness card new --board build --template story --from draft.md --submit
harness card show <card>
harness card show <card> --json
harness card edit <card> --from update.md
harness card check --file <card.md>
harness card submit <card>
harness card delete <card>
```

### Flow control and interventions

Answer waiting human gates:
```sh
harness answer <card> --pass --note "LGTM"
harness answer <card> --fail --note "Needs revision"
```

Move or restart cards:
```sh
harness move <card> --column build
harness restart <card>
harness restart <card> --to-action
harness reorder <card> --top
```

### Branch management

Check and rebase branches:
```sh
harness branch check --branch <branch>
harness branch rebase --branch <branch>
```

## Card-writing checklist

When creating or refining cards for Menard:

1. **Template & shape**: Use `.ai-harness/templates/story.md`. Every required section
   (Scope, Context, Solution, Approach, Task graph, Tasks, Acceptance criteria, Risks) must
   be complete and non-empty; `…` counts as empty. The plan gate also checks `estimate`,
   `kind`, `pr_title` and that `depends_on` resolves.
2. **Planning skill**: Follow `.pi/skills/harness-planning/SKILL.md` strictly.
3. **Menard spine**: `.pi/skills/menard-spine/SKILL.md` — name the authoritative document a
   behaviour change moves, and check the reference docs will still say what the code does.
4. **Menard proof**: `.pi/skills/menard-testing/SKILL.md` — every acceptance criterion names a
   concrete test (`.test.mnd`, `.test.ts`, `@test`, corpus program), never a manual check.
5. **Dependencies**: `depends_on` must contain card ids or unique prefixes only — never commit
   SHAs, branch names, PR numbers, or issue numbers.
6. **Priority**: Use `priority: high` sparingly; default is `normal`.
7. **Task graph**: A valid mermaid `flowchart TD` where every node label is quoted `["..."]`,
   at most eight nodes, and each label matches a `- [ ] ...` Tasks entry verbatim.
8. **`pr_title`**: A Conventional Commits title (≤100 chars) whose type matches `kind`, ending
   `(ITEM)` for a review-item card.

## Maintenance runbook

### Stuck card
A card in a waiting state or stuck in a column:
1. Inspect its state with `harness card show <card>`.
2. Check `waiting_on` fields. If waiting on human input, discuss with the operator or run `harness answer <card> --pass|--fail --note <text>`.
3. Check previous runs with `harness runs <card>` and read output with `harness logs <card>`.
4. If an action or publish failed, retry with `harness restart <card>` or return to action with `harness restart <card> --to-action`.

### Failed land
If landing onto `main` fails:
1. Check run logs via `harness logs <card>` to see whether conflict or gate failure occurred.
2. Check branch status with `harness branch check --branch <branch>`.
3. Rebase onto latest `origin/main` with `harness branch rebase --branch <branch>`.
4. If gates failed, investigate and restart the card.

### Invalid board after schema change
If a board definition or schema changed and the board becomes invalid:
- Rebuild + restart the server is the operator's job — say so to the operator.
- The session agent cannot restart or rebuild the harness server process. Alert the operator with the required action.

### Workspace etiquette

- `/reset` is the operator's discard mechanism to reset the workspace to a clean state.
- Never run `git clean` or `git reset --hard` on your own initiative.
- Keep the workspace tree tidy and clearly report any uncommitted changes to the operator.

## Menard specifics

The card is the work queue; there is no separate backlog file. A card's column is its status.
Cards deliver [Build F review](https://github.com/graeme-lockley/menard-lang/blob/main/docs/reviews/2026-10-24-build-f.md)
items and set `item`, `issue`, `phase` and `depends_on` accordingly — see `.ai-harness/README.md`
for the full delivery-path table and card-writing examples.

Build and test commands worth knowing when a card's run log points at a failure:
`make`, `make test`, `make typecheck`, `make fmt-check`, `make check-fixed-point`, `./mn test`,
and `(. .ai-harness/gates/harness-env.sh; cd host && bun test ../tests/<dir>/<file>.test.ts)`
for one focused host test. Structured diagnostics: `./mn check --json <file>.mnd`.
