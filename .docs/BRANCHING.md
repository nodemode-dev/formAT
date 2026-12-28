# Branching Model

How branches, pull requests and releases work in FormAT, as the repository runs today. One owner and a co-owner, so the process is light: main is the release branch, and every change reaches it through a pull request.

The older `BRANCHING.md` at the repository root describes fast-forward and squash merges from the time FormAT was built straight on main. Recent changes have landed as pull requests merged with a merge commit (`Merge pull request #26`, `#27`); this file describes that flow, and the root file should be brought in line with it in a later change.

## The branches

```
main ────●──────────●──────────●──────── the release branch, tagged vX.Y.Z
          \        /  \        /  \
           fix/...     feat/...    compile_vX.Y.Z   (cut once per release, never moved)
```

| Branch | Role | Rules |
|---|---|---|
| `main` | Released work; every commit builds | Receives pull requests only. CI (`ci.yml`) must pass. |
| `feat/<short-name>` | One feature or gap | Branch from main, pull request back to main. |
| `fix/<short-name>` | One fix (`fix/android-build-0.44.1`) | Branch from main, pull request back to main. |
| `docs/<short-name>` | Documentation only | Branch from main, pull request back to main. |
| `compile_vX.Y.Z` | The release cut that formcompiler builds | Cut from the release commit on main, pushed once, never moved. |

## Workflow

1. `git switch main && git pull`, then `git switch -c fix/<short-name>`.
2. Commit with Conventional Commits (`feat(engine)`, `feat(window)`, `fix(...)`, `docs`, `chore(release)`), no trailers, no emoji. nodemode-ai's own work has one author and committer, `nodemode-ai <mackin@nodemode.ai>`; a contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased.
3. Push and open a pull request into main.
4. Merge with a **merge commit**. Do not squash or rebase.
5. Delete the branch.

## Releasing and tags

A version ends with `chore(release): X.Y.Z, <what it is>`, which bumps every version site and adds the CHANGELOG section (see [[Releasing]] in the wiki). Then `compile_vX.Y.Z` is cut from that commit and pushed, and formcompiler builds the release. Tags read `vX.Y.Z`, always with dots (`v0.44.1`), on main only.

## Keeping branches healthy

- Merge main into your branch when it drifts; resolve conflicts on the branch.
- Branches live days, not weeks.
- History on main and on `compile_v*` is never rewritten once pushed.
