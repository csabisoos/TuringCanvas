# TuringCanvas revival: progress

Permanent record of the plan in [PLAN.md](PLAN.md). Newest entries are at the end of each section. Trust this file and `git log` over memory.

## Baseline (2026-12-31, commit d860153)

Working tree clean, branch `revival`. 299/299 unit tests pass; lint 0 errors, 20 warnings; build passes; `type-check` checks 0 files; `format:check` fails (117 files); 0 vulnerabilities in runtime dependencies. This matches the audit.

## General decisions

- This file replaces the separate git-ignored ledger that `superpowers:executing-plans` keeps. Reason: the prompt names it as the permanent record. Two records would drift.
- During the work the parts of `npm run check` run at the same time from a script outside the repository, with the same commands. `npm run check` itself is run at the end of each milestone's proof when it matters that the script works.

## Milestone 1: Usable editor and safety net

### Task 1: Tooling that checks: done

- Evidence: `const wrong: number = 'x'` in `App.tsx` gives TS2322, removed again. `e2e/shell.spec.ts` failed first with the invalid SVG path, then passed. Format, lint, types, 299 unit tests and the browser test pass.
- `npm audit` still lists 7 moderate findings, development only: `minimatch`, `glob`, `workbox-build` and `vite-plugin-pwa`. Their only fix is `--force` with an older `vite-plugin-pwa`, which the plan forbids.
- Decision: the audit fix brought a newer `typescript-eslint` that reports 12 more errors (type-only imports, unneeded annotations, one deprecated and unused action). Fixed in the code, no rule was changed. `returnToMenu` had no caller and is gone.
- Decision: the dashboard had a second `main` inside the app's `main`; it is now a `div`.
