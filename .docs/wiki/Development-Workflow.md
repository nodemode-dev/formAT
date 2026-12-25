# Development Workflow

How changes are made in FormAT. The branch model and tag format are in `.docs/BRANCHING.md`; what each change is checked for is on [[Checks]]; the release steps are on [[Releasing]].

## Conventions

- **HASHOUT logs, not comments.** Near-zero comments in code. The reasons live in `backend/HASHOUT_LOG.md`, `frontend/HASHOUT_LOG.md` and `android/HASHOUT_LOG.md`, with an entry (refers-to, kind, logged) for every file touched. Planning documents and BUILD_NOTES ship in the planning sidecar, not in this tree.
- **Surgical edits.** Single-region hand edits; no sed, patch, git apply or scripted edits of repository files.
- **Zero flash.** Layout shift 0 under 4x CPU and a slow network; no visible scrollbars; z-index only through `--z-*` tokens; inline `currentColor` SVG icons, no icon libraries.
- **Versions** are `vX.Y.Z` with dots.
- **Commits** are Conventional Commits with no attribution trailers. nodemode-ai's own work has one author and committer, `nodemode-ai <mackin@nodemode.ai>`; a contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased.
- **Text rules.** No emoji, no em dash in Markdown (CI checks every tracked Markdown file).
- **Commands.** A new command goes into the engine's registry; after any command change run `./format agents sync`, and `--check` must exit 0.

## What CI runs

`.github/workflows/ci.yml`:

| Job | What it runs |
|---|---|
| frontend | `npm ci`, `npm audit`, `npm run typecheck`, `npm run build` in `frontend/` |
| backend | `pip install`, `compileall` of the engine, then boots the engine and probes `/api/health` |
| test | The engine tests (`python -m pytest tests`) and `setup/notices.py --check` |
| window | Builds the window and runs the window smoke (F7) in `frontend/tests/window` with Playwright's Chromium |
| scripts | `bash -n` on every shell script, and no em dash or emoji in tracked Markdown |

`.github/workflows/wiki.yml` publishes `.docs/wiki` to the GitHub wiki on pushes to main that touch it.

## Pull requests

Branch from main (`feat/...`, `fix/...`, `docs/...`), keep one change per branch, open a pull request into main, and merge it with a merge commit. The owner pushes and merges. Packaging and releases are left to formcompiler.

## Related

[[Getting-Started]] · [[Checks]] · [[Releasing]] · [[Troubleshooting]]
