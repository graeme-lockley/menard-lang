---
name: harness-gates
description: >-
  How the ai-harness board for Menard works: columns, gates, facts and keep-publish.
  Use when planning or building so you do not duplicate a gate or land in the wrong clone.
---

# Harness gates

- The card file is `$HARNESS_CARD` and the output file is `$HARNESS_OUTPUT` (both paths).
  `$HARNESS_FACTS` is the facts JSON itself, not a path: `echo "$HARNESS_FACTS"`, never `cat`.
- Your shell carries the harness's `HARNESS_*` variables. Run any local tests with them
  scrubbed, as the gates do: `(. .ai-harness/gates/harness-env.sh; cd host && bun test …)`.
- Workspaces are reused clones. `host/node_modules` is gitignored, so install it if missing:
  `(cd host && bun install --frozen-lockfile)`. The gates use a per-workspace compile cache
  (`MENARD_CACHE=build/menard-cache`), cleared before the cold `make`; your own runs use
  `~/.menard`.
- **Keep-publish releases the workspace.** Anything a later column needs from git must already
  be on `origin/<facts.branch>`. That is why build ends with a push gate.
- `land` runs in the **card workspace**: it rebases onto `origin/main`, fast-forwards `main` to
  the card branch, and GitHub marks the PR merged. Every commit of the card reaches `main`; it is
  not squashed. Never merge a card's PR by hand, and never open one from an agent column.
- `card` gates check template names: sections non-empty, checklists **all ticked**. They do not
  read for quality. `llm` gates are not implemented.
- The `deps` column (between `release` and `branch`) waits, with no attempt, workspace or agent
  slot, until every card in the frontmatter `depends_on` list is `closed`. Unknown, ambiguous,
  cyclic or failed dependencies keep it waiting with the reason on the card.
- Plan's gates: `shape` (card), `task-graph` (one mermaid `flowchart TD`, every label quoted
  `A["…"]`, labels equal to the Tasks lines) and `acceptance` (an AC table with evidence and a
  command per row; for a review-item card exactly that item's criteria).
- Build's gates, in order: not-main, has-commits, clean-tree, card-commits (`Card: <id>` on
  every commit), facts-sha, closes-issue (a card with an `issue` has a commit saying
  `Closes #<issue>`), `make fmt-check`, `make typecheck`, `make decisions-nav-check`, a cold `make`,
  `make test`, `make memory-checks`, `./mn test`, `make check-fixed-point` (skipped only for a
  docs- or harness-only diff), push-branch, then the Tasks/Work log card gate. Re-running them
  in the agent wastes budget; still fix anything you know would fail.
- Review and pr check `conflict-free`: the branch still rebases cleanly onto `origin/main`.
  Build starts with `bash .ai-harness/gates/rebase-onto-main.sh`.
- The `pr` column opens the PR titled with the card's `pr_title`, body in the shape of
  `.github/PULL_REQUEST_TEMPLATE.md`, and records `facts.pr`.
- `facts.branch` is required to land. `facts.sha` should be the built tip.
- Never log credentials or the card body.
