# Releasing

## Version

`v*.*.*`. Bump all of these together:

- `backend/app/__init__.py` (`__version__`)
- `frontend/src/version.ts` (`VERSION`)
- `frontend/package.json` (`version`) and both `version` fields at the top of `frontend/package-lock.json`
- `src-tauri/Cargo.toml` (`version`), the `format` package entry in `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json` (`version`)
- the README badges: the version badge and the green status badge (`status-Live%20--%20v<VERSION>`)
- the newest `## X.Y.Z ·` heading in `CHANGELOG.md`
- the `Current build version` and `Last updated` lines of both HASHOUT logs

## Before committing

1. HASHOUT entries for every file touched (refers-to, kind, logged).
2. `CHANGELOG.md`: what changed for people using Format, then an Engine line with new commands and the command count.
3. README, CLAUDE.md, NOTICE.md (any new dependency with its licence) and the manual in `docs/` where the change shows.
4. `./format agents sync` if any command changed; `./format agents sync --check` must then exit 0.
5. The checks in [[Checks]].

The last release commit, `chore(release): 0.44.1, the Android build fetches Chaquopy's runtime from a second source` (`git show --stat 4ed81a7`), touched exactly the sites listed above: `CHANGELOG.md`, `README.md`, both HASHOUT logs, `backend/app/__init__.py`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/version.ts`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`.

## Commits and tags

Conventional Commits. nodemode-ai's own work is committed like this; a contributor, and any chat or agent working for one, uses the contributor's own name and GitHub email instead:

```bash
git -c user.name=nodemode-ai -c user.email=mackin@nodemode.ai commit -m "feat(engine): ..." -m "body"
```

Usually three per release: `feat(engine)`, `feat(window)` and `chore(release): X.Y.Z, <what it is>` (recent release subjects carry no v, for example `chore(release): 0.44.1, ...`). The work lands on a `feat/...` or `fix/...` branch and reaches main through a pull request merged with a merge commit (the owner's fpush flow), as the last releases did (`Merge pull request #26`, `#27`). See `.docs/BRANCHING.md`. Nobody else's commits are re-authored, re-signed, squashed or rebased, and no commit has a `Co-Authored-By` or `Claude-Session` trailer.

**Releases.** Format builds nothing in this repository. After the version bump lands on main, push a branch `compile_vX.Y.Z` cut from that commit. CI runs on it, and formcompiler (the nodemode-dev/formcompiler repository) picks it up on its next 8-hourly watch run, or at once when its watch is run by hand. It builds macOS, Linux and Windows bundles and opens a draft release `format-vX.Y.Z` on formcompiler's release page (its formai-build workflow). The Android APK comes from formcompiler's experimental android extra, which runs `setup/build_android`; v0.44.0 and v0.44.1 note the APK as not built or run here. Review the draft, then publish it there.

## Hand-back

Each release goes back as a repository zip (with `.git`, without `node_modules`, `dist`, `venv`, `data`, `.env`, `target`, `__pycache__`), the planning sidecar zip, the parity tracker and screenshots. The parity tracker keeps two rows, claude.ai and the current build, regraded in place; the score history lives in BUILD_NOTES.
