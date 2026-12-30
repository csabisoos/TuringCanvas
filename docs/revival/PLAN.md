# TuringCanvas revival: index

Spec: [2026-12-31-revival-design.md](../superpowers/specs/2026-12-31-revival-design.md). Findings: [AUDIT.md](AUDIT.md). Mockups: [design/](design/). Progress is recorded in `docs/revival/PROGRESS.md` by the executor.

Work on local branch `revival`. Do not push.

## Milestones

Run them in this order. Each leaves the app working and better than before. `npm run check` exists from Milestone 1, Task 1 on and is part of every proof.

| # | Plan | What the user gains | Needs | Proof, besides `npm run check` |
| --- | --- | --- | --- | --- |
| 1 | [Usable editor and safety net](../superpowers/plans/2026-12-31-01-usable-editor.md) | The editor opens and works; checks that check | nothing | `npx playwright test e2e/homework.spec.ts e2e/editor.spec.ts e2e/shell.spec.ts` |
| 2 | [Correct core](../superpowers/plans/2026-12-31-02-correct-core.md) | Right answers | 1 | `npx vitest run src/__tests__` and `npx playwright test e2e/results.spec.ts` |
| 3 | [Documents and files](../superpowers/plans/2026-12-31-03-documents-and-files.md) | No lost work; JFLAP files | 1, 2 | `npx playwright test e2e/files.spec.ts` |
| 4 | [Simulation engine](../superpowers/plans/2026-12-31-04-simulation-engine.md) | Same verdict everywhere, multi-tape, "No result yet" | 3 | `npx vitest run src/core/sim src/core/model` and `npx playwright test e2e/results.spec.ts` |
| 5 | [Identity and shell](../superpowers/plans/2026-12-31-05-identity-and-shell.md) | New look, start screen, examples, offline | 3 | `npx playwright test e2e/start.spec.ts e2e/shell.spec.ts e2e/offline.spec.ts` |
| 6 | [Editor and simulation](../superpowers/plans/2026-12-31-06-editor-and-simulation.md) | The new editor for every machine | 4, 5 | `npx playwright test e2e/run.spec.ts e2e/definition.spec.ts e2e/keyboard.spec.ts e2e/labels.spec.ts e2e/test-many.spec.ts e2e/layout.spec.ts` |
| 7 | [Conversions](../superpowers/plans/2026-12-31-07-conversions.md) | Step-by-step conversions of the own file | 6 | `npx playwright test e2e/conversions.spec.ts` |
| 8 | [Expressions and grammars](../superpowers/plans/2026-12-31-08-regex-and-grammars.md) | New screens, regular grammar ↔ automaton | 5, 7 (Tasks 1 to 4 need only 5, 6 Task 1 and 7 Task 1) | `npx playwright test e2e/regex.spec.ts e2e/grammar.spec.ts` |
| 9 | [Pumping, settings, help](../superpowers/plans/2026-12-31-09-pumping-settings-help.md) | Honest games, settings that work | 5 | `npx playwright test e2e/pumping.spec.ts e2e/settings.spec.ts e2e/help.spec.ts` |
| 10 | [Exports and finish](../superpowers/plans/2026-12-31-10-exports-and-finish.md) | Pictures, LaTeX, accessibility, speed, clean repository | 6; Task 5 needs 7, 8 and 9 | `npx playwright test` and `GITHUB_ACTIONS=true npm run test:e2e` |

**If something is blocked**

- 1 blocks everything: solve it before anything else.
- 2: its tasks are independent of each other except that all use Task 1. Skip a blocked one and go on. Milestones 7 and 8 need Tasks 2, 3, 5, 6 and 7 for the matching conversion or parser; leave out that menu item if its algorithm is still wrong.
- 3 and 4 are the base for 6. If only one format or machine kind resists, go on without it and leave it out of the menus.
- 5 blocked: 6 cannot start; do 9 Task 1's engine, 7's and 8's `src/core` parts and 10 Task 2's `src/core` part meanwhile.
- 6 blocked: 8 Tasks 1 to 4 (if 6 Task 1 is done), 9 and the `src/core` parts of 7 can still be done. Keep the old editor.
- 7, 8, 9 are independent of each other apart from the needs above; any of them may be skipped. Then 10 Task 5 deletes only what nothing uses any more.
- A skipped feature is not offered in the interface.

## Decisions made while planning

- The rule "components never import core" is replaced: pure core functions may be called from the interface; core never imports React, stores or the DOM. Lint enforces it.
- Existing algorithms keep working on `nodes`/`edges` through `src/core/model/adapters.ts`; rewriting them for the new types would risk sound code for no gain to the user.
- Turing machines accept on entering an accepting state (textbook convention). JFLAP's default could not be verified; the help page states the rule.
- "Save" writes to the browser by itself; "Save a copy" downloads. The File System Access API is not used: it works in one browser family only.
- React Flow's own connecting is replaced by a small state machine, because loops and click-click on touch need it.

## Every audit finding

M3.6 means Milestone 3, Task 6. D1 to D8, E1 to E6 and F1 to F5 number the bullets of sections D, E and F of the audit in their order (E5 and E6 are the last two bullets).

| Finding | Where it is fixed |
| --- | --- |
| A1 crash on opening | M1.2 |
| A2 orphaned sidebar | M1.2, final M6.4 |
| A3 double shell | M1.2, final M5.3 |
| A4 navigation covers content | M1.2, final M5.3, M6.7 |
| A5 dead menu items | M1.2, final M5.3 |
| A6 New and Examples do nothing | M5.4 |
| B1 star of `ab*` | M2.2, shown in M7.3 |
| B2 stuck PDA accepted | M2.4, final M4.2 and M4.6 |
| B3 TM at the limit accepted | M2.4, final M4.3 |
| B4 fast and batch run use the FA engine | M2.4, final M4.6, M6.6 |
| B5 Mealy and Moore cannot be stepped | M2.4, final M4.4, M6.5 |
| B6 ε in the computation tree | M2.3, final M4.1 and M6.5 |
| B7 PDA → CFG loses the language | M2.7, M7.5 |
| B8 TM transitions overwrite each other | M4.3, M4.5 |
| B9 output `init` | M2.7, M7.5 |
| B10 spaces around `\|` | M2.5 |
| B11 one split is no proof | M2.8, M9.1 |
| B12 silent PDA limit | M4.2 |
| C1 reload loses the drawing | M3.5, M3.6 |
| C2 JSON without machine kind | M3.3 |
| C3 `.jff` only for FA | M3.4 |
| C4 junk JSON accepted | M3.3, M3.6 |
| C5 dragging deletes Moore output | M1.3, final M3.2 |
| C6 dangling transitions | M1.3, final M3.2 |
| C7 edits that cannot be undone | M1.3 (dragging), M3.5, M3.6 |
| C8 Clear resets preferences | M3.6 |
| C9 `completeDFA` changes its input | M2.3 |
| D1 GNF, building-block TM, LR(1) | Won't fix: out of the approved scope. README says so (M10.6); no menu offers them (M5.4) |
| D2 multi-tape TM not connected | M4.3, M4.6, M6.5 |
| D3 `.jff` and LaTeX export without a button | M3.6 (`.jff`), M5.3 (both in the File menu), M10.2 |
| D4 "File System Access API", Save As | M3.6, M5.3: automatic saving plus "Save a copy". The API itself: won't fix, see the decisions above |
| D5 CFG ↔ PDA only for a sample | M7.5, M8.5 |
| D6 settings without effect | M5.1, M9.2 |
| D7 regular grammar ↔ FA; brute-force parser; bottom-up CFG → PDA | Regular grammar ↔ FA: M8.5. The other two: won't fix, out of the approved scope |
| D8 icons, favicon, manifest | M5.5 |
| E1 store mixes everything | M3.5, M4.6, M5.1, removed in M10.5 |
| E2 transitions as free text | M3.1 |
| E3 two spellings of ε | M3.1, M3.2 |
| E4 "never import core" broken | M3.6 (new rule in lint), M10.6 (documents) |
| E5 orphans `MainMenu.tsx`, `dummy.test.ts`, others | M5.3, M5.4, M10.5 |
| E6 contradicting documents, licence | M10.6 |
| Design: look, card list, category names, small text, icons, split tools | M5.1 to M5.4, M6.1 to M6.7, M8, M9, checked in M10.3 and M10.7 |
| F1 type-check checks nothing | M1.1 |
| F2 CI without lint, format, browser tests | M1.1 |
| F3 105 unformatted files | M1.1 |
| F4 no browser or component tests | M1.1, M1.2, M5.2 |
| F5 645 kB bundle | M10.4 |
| G1 nothing can be selected | M1.3, final M6.2 |
| G2 self-loops invisible | M1.4, final M6.1 |
| G3 opposite transitions overlap | M1.4, final M6.1 |
| G4 active accepting state | M6.1, M6.5 |
| G5 notes cannot be dragged | M1.3, final M6.2 |
| G6 `ε` as default label everywhere | M3.6, final M6.3 |
| G7 parallel duplicate edges | M3.2, final M6.2 |
| G8 ids shown to the user | M4.6 (tape), M6.4, M7.2, M7.3 |
| G9 multi-tape on the one-tape engine | M2.4 (says it cannot run), M4.3, M4.6 |
| G10 DFA badge on other machines | M4.5, M4.6, final M6.4 |
| G11 long names spill out | M6.1 |
| G12 `ww` example | M2.8 |
| G13 minimising partial DFAs | M2.3, M7.2 |
| G14 100-subset limit | M2.3, M7.2, M7.4 |
| G15 PDA rejects over 100 letters | M4.2 |
| G16 LL(1), SLR(1) step limits | M2.6, M8.4 |
| G17 `λ`, empty alternative | M2.5, M2.7, M3.1 |
| G18 non-grammar accepted | M2.5, M8.2 |
| G19 `aA -> b` called regular | M2.5 |
| G20 CNF names collide | M2.5, M8.3 |
| G21 multi-letter labels | M4.1, M4.2, M7.1 |
| G22 Mealy conflicts and missing moves | M2.7, M4.4, M4.5 |
| G23 TM acceptance | M4.3 |
| G24 conflicts taken silently | M2.6, M8.4 |
| G25 SVG without escaping | M10.1 |
| G26 dark, ambiguous pictures | M10.1 |
| G27 TikZ names and escaping | M10.2 |
| G28 unreadable file unhandled | M3.6 |
| G29 `.jff` without `<automaton>` | M3.4 |
| G30 L-system defects | Won't fix: the owner chose to remove L-systems. Removed in M5.4 |
| G31 spring layout overlaps | M3.2 |
| G32 dialogs and keyboard | M5.2, M6.4, M10.3 |
| G33 slow dragging | M6.2, measured in M10.4 |
| G34 `npm audit` | M1.1 |
| G35 invalid icon path | M1.1 |

## Existing tests whose expectation changes

| Test | Why it is wrong | New expectation |
| --- | --- | --- |
| `cfgPdaConversions.test.ts` "converts a simple PDA into a CFG using the triples construction" | only checks that something comes out | same language, M2.7 |
| `computationTree.test.ts`, both ε tests | use `''`, the canvas stores `'ε'` | both spellings, M2.3 |
| `cfPumping.test.ts` | does not check that `ww`'s word cannot be pumped | every split of every word fails, M2.8 |
| `transducers.test.ts` "throws error for invalid input symbol" | throws the finished steps away | steps kept, M2.7 |
| `store.test.ts` "should default the symbol to ε" | wrong for all kinds but FA | empty field, M3.6 |
| `store.test.ts` "should accumulate multiple edges" | allows parallel duplicates | one transition, several labels, M3.6 |
| `undoRedo.test.ts` "caps history stack at 50 entries" | limit is now 100 | 100, M3.5 |
| `gnfa.test.ts`, results with `+` | interface writes `\|` | `a\|b`, M7.3 |

## What cannot be checked in this environment

Opening exports in the original JFLAP, the unverified `.jff` parts (Mealy, Moore, multi-tape, grammar), compiling the LaTeX output, real screen readers and touch hardware, Safari and Firefox, and the live GitHub Pages deployment.
