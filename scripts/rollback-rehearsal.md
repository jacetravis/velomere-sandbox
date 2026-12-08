# Rollback rehearsal

This was a local rehearsal in a disposable clone. It was not pushed. Shared sandbox `main` was still `6fad13154d00e9b35536b993d33877065ce6f2e8` when the rehearsal finished. No reset, force, or data change was used.

## What was rehearsed

The example was the docs-only commit `6fad13154d00e9b35536b993d33877065ce6f2e8` (`Write a candid sandbox release note.`), which added `scripts/sandbox-release.md` and nothing else.

A separate clone was made from the local sandbox checkout. Its remotes were removed before the revert was committed, so the scratch copy had nowhere to push. `git revert` of `6fad131` completed there as `66c70e9bf4d613d67893d5050089c842fccb86a3`. That commit's only change is deleting `scripts/sandbox-release.md`. The note was absent in the scratch copy and still present in the source checkout.

## Guard checks

- Source `HEAD` stayed `6fad13154d00e9b35536b993d33877065ce6f2e8`.
- `git ls-remote` for sandbox `refs/heads/main` stayed the same SHA.
- Source status stayed the existing untracked `node_modules` only.
- The scratch clone had no remote after the remotes were removed.
- The revert commit was not pushed.

## What a real rollback would still need

A git revert of one markdown file does not prove an app rollback. Before undoing a behavior change, confirm the commit, keep the revert as a new commit, and fast-forward only if that undo is meant to land. Do not reset or force.

Still check, outside this rehearsal: the working tree, conflicts with later commits, `npm run test:accept` as the focused set only, and the reader-visible path that the commit actually changed. A revert does not rewind journals, readings, decks, migrations, or a deployed copy. This rehearsal did not run the app, the tests, or a browser.
