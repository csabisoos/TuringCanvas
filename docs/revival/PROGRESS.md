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

### Task 2: One shell, an editor that opens: done

- Evidence: 9 of 10 tests in `e2e/shell.spec.ts` failed on the old build (no canvas for any machine, navigation over the content, dead items), all 10 pass now. `ErrorBoundary` has 3 component tests. 302 unit tests pass.
- Found by the browser test: in the bounded shell the centred start page ran under the header. The page now keeps its natural height.
- Decision: undo and redo accept Ctrl or Cmd on every system instead of guessing the system from the user agent.
- Decision: the test setup imports `@testing-library/jest-dom/vitest`, because the plain import has no types for Vitest.
- Decision: a single browser action times out after 5 s (as `expect` does), so that a failing test reports in seconds.

### Task 3: Select, mark, move and delete: done

- Evidence: 5 new store tests and 4 browser tests (`e2e/editor.spec.ts`) failed first, all pass.
- Decision: deleting with the keyboard goes through React Flow's `onBeforeDelete` into `deleteSelected`, not through `remove` changes. React Flow reports a state and its transitions as separate changes, so one deletion would have needed several undos.
- Decision: notes are part of the selection, and the sidebar ignores them when it marks or connects states. Undo for notes comes with the document store (M3.5).
- Found on the way: the label field selected its text one frame late, so a fast key press replaced the whole label. It now selects at once.

### Task 4: Visible self-loops and opposite transitions: done

- Evidence: `src/core/model/__tests__/edgeGeometry.test.ts` (17 tests) failed first (no module); the browser test "loops and opposite transitions are readable" passes. Before the change the loop's label could not even be clicked.
- Decision: Tasks 3 and 4 share one commit, because the Task 3 test that deletes a state with a self-loop needs the visible loop of Task 4.
- Limit: two different states on exactly the same spot are drawn like a self-loop.

### Task 5: The first student flow: done

- Evidence: `e2e/homework.spec.ts` draws the machine for multiples of 3 with the mouse, `110` is Accepted and `101` Rejected; the drawing survives switching between simulate and edit.
- Found by the second test: all edges disappeared for a frame whenever a state changed, because React Flow drops a node's handle positions when the node object comes without `measured`. The canvas now passes the size.

### Review of Milestone 1

A fresh reviewer found nothing critical and two important points, both fixed test-first: undo after drawing a transition also removed the last state (`onConnect` wrote no history), and the selection could not be seen on the canvas. Two minor points were fixed too, because this canvas stays until M6: notes blinked when the selection changed, and selecting text in a note moved the note.

- Deferred to M5.2: Backspace deletes the selected state while a conversion dialog without a focused field is open. Undo brings it back. The shared dialog must stop this.
- Design and accessibility (screenshots at 1440 and 820 px): nothing covered, clipped or unreadable. Known and replaced by M5 and M6: 10 px help text, low contrast of disabled items, the malformed Help icon.

### Milestone 1: done

Fresh run: format, lint (0 errors), types, 361 unit tests, build, 20 browser tests, and the same 20 under `/TuringCanvas/`.

## Milestone 2: Correct core

### Task 1: Seeded generators: done

- Evidence: `random.test.ts` failed first (no module), 5 tests pass. `accepts` and `derives` do not call `src/core`.

### Task 2: Automaton to regular expression keeps the language: done

- Evidence: 14 new tests failed first; 300 seeds over {a, b} and 50 seeds over {+, *, (} now keep the language in the round trip.
- Decision: the parser reads the text as typed instead of a copy without spaces, so error positions fit the user's text. An unclosed parenthesis is reported at the opening one.

### Task 3: Determinise, minimise, compare, complete: done

- Evidence: 13 of 20 new tests failed first, all pass; 200 random partial DFAs keep their language when minimised and have no equivalent states left.
- Decision: the minimiser is rewritten as round-by-round partition refinement, because M7 shows one partition per round. `distinguishablePairs` is computed only when read; it grows with the square of the states.
- `automataEquivalence.ts` needed no change: it already used a trap and both alphabets, only its inputs were cut off at 100 subsets.

### Task 4: The old simulator shows the engine's answer: done

- Evidence: 3 browser tests (`e2e/results.spec.ts`) and 10 unit tests failed first, all pass.
- Decision: `runLegacy` returns the steps as well as the verdict, so single, fast and batch run share one result and the store lost about 200 lines.
- Decision: Mealy and Moore machines end with "Finished", not "Accepted", since they have no verdict.
