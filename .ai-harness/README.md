# Menard — ai-harness project definitions

This tree tells an [ai-harness](https://github.com/graeme-lockley/ai-harness) server how to
deliver Menard's work. The server reads it from `origin/main`, so a change here takes effect
once it is pushed (and the server reloads the board).

| Path | Role |
|---|---|
| `harness.yaml` | Project binding: `integration: branch`, board `build` |
| `boards/build.board.yaml` | Delivery path (plan → auto-release → deps → branch → build → rebase → review → pr → land) |
| `templates/story.md` | Card shape: `item`, `issue`, `phase`, kind, estimate, AC table, plan/build/review sections |
| `prompts/` | Agent instructions per column, and `session.md` for the operator's interactive session (self-contained: they carry the skill rules, so board agents do not re-read skill files) |
| `gates/` | Deterministic command gates, `create-branch.sh`, `rebase-onto-main.sh`, `rebase-before-review.sh`, `fixup.sh`, `cardlib.py` |

Pi skills live in [`.pi/skills/`](../.pi/skills/). Models `reasoning` and `fast` must be mapped
in the server's `$SYSTEM_HOME/server.yaml`. Board agents load the workspace skill directory but
the column prompts carry their own rules and do not tell an agent to read a skill file as a
startup step.

The project session is the operator's interactive Pi in `workspaces/<project>/session/`; its
prompt lives at `.ai-harness/prompts/session.md` with the longer how-to in
`.pi/skills/harness-session/`.

## Cards are the work queue

Every piece of work is a card on the `build` board; there is no separate backlog file. A card's
column is its status: `draft` (not scheduled), a column of the delivery path, or `closed`.

The specification is the [Build F review](../docs/reviews/2026-10-24-build-f.md). A card that
delivers a review item sets:

- `item` — the review id (`LANG-05`). The planner reads its `### LANG-05 —` section, and the
  `acceptance` gate holds the plan to exactly that section's `- [ ]` criteria. Do not tick the
  review's checkboxes; it is a point-in-time document.
- `issue` — the GitHub issue, when there is one. The `closes-issue` gate requires a commit that
  says `Closes #<issue>`, so landing closes it.
- `phase` — the review's phase (§9). The `release` column auto-approves a planned card to
  `deps`; the phase is advisory and the planner keeps the order in the review's own sequence.
- `depends_on` — the cards for the item's prerequisites. The `deps` column holds the card until
  every one is `closed`; the plan `shape` gate also verifies the ids resolve.

Priority is the card header's `priority` (`high` for the review's P0 items).

| Phase | Theme |
|---|---|
| 0 | Truth, trust and the unsafe edges (closed) |
| 1 | Daily loop and language decisions |
| 2 | Standard library |
| 3 | Operational concurrency |
| 4 | Project and ecosystem |
| 5 | Later |

**Definition of done:** every acceptance criterion of the item is met with named evidence, the
build gates below are green on the head, the named docs are updated, the issue is closed by a
commit, and review passed.

Create a card in the web UI (**New card**) or with the CLI:

```sh
cat > /tmp/lang-08.md <<'EOF'
---
title: The eight-argument closure limit is enforced only by the backend
item: LANG-08
issue: "81"
phase: "1"
kind: defect
---

## Scope

Implements [LANG-08](https://github.com/graeme-lockley/menard-lang/blob/main/docs/reviews/2026-10-24-build-f.md#lang-08) from the Build F review.
EOF
harness card new --project graeme-lockley/menard-lang --board build --template story --from /tmp/lang-08.md
harness card submit <id>
```

## Delivery path

Entry is `plan`. Keep-publish **releases the workspace and slot**, so anything a later column
needs from git must already be on `origin/<facts.branch>`.

| Column | Who | Model | What | After |
|---|---|---|---|---|
| `plan` | agent | `fast` | Cursor-grade Solution, Approach, mermaid Task graph, unticked Tasks, AC evidence table | `shape` (incl. resolved deps), `task-graph`, `named-tests`, `acceptance`, `pr-title` |
| `release` | auto-approve | — | No action: a planned card passes straight through to `deps` | — |
| `deps` | coordinator | — | Wait until every card in `depends_on` is `closed` | `dependencies` |
| `branch` | command | — | Branch `card/<slug>-<idprefix>` from `origin/main`, push, `facts.branch` | `on-branch` |
| `build` | agent | `fast`, then one `reasoning` retry | Rebase onto main, walk the Task graph as conventional commits | see below |
| `rebase` | command | — | Rebase and push the card branch onto `origin/main` before review; a conflict reworks to `build` | no gates; rework `rebase → build` |
| `review` | agent | `fast` | Criterion-by-criterion review; tick Quality honestly | `conflict-free`, Review + Quality; rework `review → build` |
| `pr` | command | — | `gh pr create` with the card's `pr_title`, in the PR template's shape; `facts.pr` | `conflict-free`, `pr-open`; rework `pr → rebase` |
| `land` | coordinator | — | `publish: land` onto `main`; GitHub marks the PR merged | — |

Build's gates are the repo's own checks, cheap ones first: not-main, has-commits, fixup
(mechanically formats the `.mnd` files the branch changed and stamps `facts.sha`), clean-tree,
card-commits, facts-sha, closes-issue, `done` (card: Work log present and every Tasks box
ticked), `make fmt-check`, `make typecheck`, `make decisions-nav-check`, a cold `make`,
`make test`, `make memory-checks`, `native-test` (`./mn test`), `make check-fixed-point`
(skipped only when the diff is docs or harness definitions), push.
Build is parallel (WIP 5): one gate run is about 10–15 minutes. `rebase` (WIP 3) and `review`
(WIP 5) are parallel too because they are cheap and read-only, so cards do not queue behind a
long build.

The fixup gate owns `facts.sha` and mechanical formatting, so the build agent neither writes
`facts.sha` nor runs `mn fmt`; a forgotten format or an agent-misquoted SHA cannot bounce the
card.

Each gate that builds or tests sources `gates/menard-env.sh`: it installs `host/node_modules`
and sets `MENARD_CACHE` to the workspace's gitignored `build/menard-cache`, which the `mn` gate
clears first. The cold build never touches the host's `~/.menard`.

Each card's commits (one per Task, each with a `Card:` footer) land on `main` un-squashed; the
board fast-forwards `main` after review, and GitHub marks the PR merged.
