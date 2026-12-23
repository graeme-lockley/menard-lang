---
name: incremental-commits
description: >-
  Walk a mermaid Task graph as small green commits. Use when building a released
  card. One node per commit; tick that Task after the commit.
---

# Incremental commits

The **Task graph** on the card is the program. You are the interpreter.

1. Find the next unticked Task whose dependencies (incoming edges) are ticked.
2. Implement only that node, in both front ends if the behaviour lives in both. Its tests go in
   the same commit.
3. Run the narrow check for that node, and format the `.mnd` files you touched.
4. `git add` the files that node owns — not the whole tree “while you are here.”
5. Commit with Conventional Commits and `Card: <guid>`.
6. Tick that one box on `$HARNESS_CARD`.
7. Repeat until the checklist is complete.

If a node is blocked by a missing fact in the plan, stop with stuck naming the node. If a gate
fails outside the graph (another area, the environment, the harness), stop with stuck and the
evidence — do not add an off-graph commit. Do not invent a commit the graph does not have. Do
not push `main`. Do not push the card branch (the rebase script and a gate do).
