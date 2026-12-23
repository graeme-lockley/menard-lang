# Menard — ai-harness project definitions

This tree tells an [ai-harness](https://github.com/graeme-lockley/ai-harness) server how to
deliver Menard's work. The server reads it from `origin/main`, so a change here takes effect
once it is pushed (and the server reloads the board).

| Path | Role |
|---|---|
| `harness.yaml` | Project binding: `integration: branch`, board `build` |
| `boards/build.board.yaml` | Delivery path (plan → release → deps → branch → build → review → pr → land) |
| `templates/story.md` | Card shape: `item`, `issue`, `phase`, kind, estimate, AC table, plan/build/review sections |
| `prompts/` | Agent and human instructions per column |
| `gates/` | Deterministic command gates, `create-branch.sh`, `rebase-onto-main.sh`, `cardlib.py` |

Pi skills live in [`.pi/skills/`](../.pi/skills/). Models `reasoning` and `fast` must be mapped
in the server's `$SYSTEM_HOME/server.yaml`.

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
- `phase` — the review's phase (§9). The human release column is the phase gate: release a
  card ahead of its phase only on purpose.
- `depends_on` — the cards for the item's prerequisites. The `deps` column holds the card until
  every one is `closed`.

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

| Column | Who | What | After |
|---|---|---|---|
| `plan` | agent (`reasoning`) | Solution, Approach, mermaid Task graph, unticked Tasks, AC evidence table | `shape`, `task-graph`, `acceptance` |
| `release` | **human** | Pass only if you would execute the plan as-is (`prompts/release.md`) | rework to `plan` |
| `deps` | coordinator | Wait until every card in `depends_on` is `closed` | `dependencies` |
| `branch` | command | Branch `card/<slug>-<idprefix>` from `origin/main`, push, `facts.branch` | `on-branch` |
| `build` | agent (`fast`, then one `reasoning` retry) | Rebase onto main, walk the Task graph as conventional commits | see below |
| `review` | agent (`reasoning`) | Criterion-by-criterion review; tick Quality honestly | `conflict-free`, Review + Quality |
| `pr` | command | `gh pr create` with the card's `pr_title`, in the PR template's shape; `facts.pr` | `conflict-free`, `pr-open` |
| `land` | coordinator | `publish: land` onto `main`; GitHub marks the PR merged | — |

Build's gates are the repo's own checks, cheap ones first: not-main, has-commits, clean-tree,
card-commits, facts-sha, closes-issue, `make fmt-check`, `make typecheck`,
`make decisions-nav-check`, a cold `make`, `make test`, `make memory-checks`, `./mn test`,
`make check-fixed-point` (skipped only when the diff is docs or harness definitions), push.
Build is linear (WIP 1): one gate run is about 10–15 minutes.

Each gate that builds or tests sources `gates/menard-env.sh`: it installs `host/node_modules`
and sets `MENARD_CACHE` to the workspace's gitignored `build/menard-cache`, which the `mn` gate
clears first. The cold build never touches the host's `~/.menard`.

Each card's commits (one per Task, each with a `Card:` footer) land on `main` un-squashed; the
board fast-forwards `main` after review, and GitHub marks the PR merged.
