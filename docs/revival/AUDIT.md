# TuringCanvas audit (2026-12-30, commit 2384e96)

**What this repo is:** a browser-based, offline JFLAP replacement for one student or teacher at a time: draw automata, simulate them, convert them, work with grammars. No backend, no accounts.

**Verdict:** rescue, do not rewrite. Most algorithms in `src/core/` are worth keeping. The app shell, the store and the wiring between UI and core are broken. `docs/PLAN.md` marks everything done, and that is not true.

**Baseline:** 299/299 tests pass, lint has 0 errors and 20 warnings, the build passes, and the main feature crashes on open. No test renders a component. Treat green checks here as weak evidence.

Labels: **[run]** = reproduced by running the code or app. **[read]** = found by reading the code; reproduce it with a failing test before fixing.

## A. Broken app (first priority)

| #   | Finding                                                                                                                                                                                                                                                                                                     | Where                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A1  | **[run]** Opening any canvas machine (FA, PDA, TM, multi-tape, Mealy, Moore) blanks the whole app, locally and on the live GitHub Pages site. `useOnSelectionChange` runs without a `ReactFlowProvider`. Git history points to the 2026-10-05 commits `f220dc1` / `b92e776`. No error boundary contains it. | `canvas/AutomataCanvas.tsx`, `App.tsx`   |
| A2  | **[run]** `ui/Sidebar.tsx` is imported nowhere. It holds the only controls for add state, add transition, mark initial/accepting, simulate, batch run, layout, notes and most conversions. Fixing A1 alone still leaves an editor you cannot edit in.                                                       | `ui/Sidebar.tsx`, `views/EditorView.tsx` |
| A3  | **[read]** `EditorView` renders `Topbar` and `AppSidebar`, and so does `App`. Duplicate key handlers would undo twice per Ctrl/Cmd+Z.                                                                                                                                                                       | `App.tsx`, `views/EditorView.tsx`        |
| A4  | **[run]** The fixed 256 px navigation covers the left side of every view, and `main` starts at x=0. The collapse toggle changes only its icon.                                                                                                                                                              | `ui/AppSidebar.tsx`                      |
| A5  | **[run]** Menu items File, Edit, Machine Types and Tools are not real views and fall back to the dashboard.                                                                                                                                                                                                 | `ui/AppSidebar.tsx`                      |
| A6  | **[read]** Dashboard "New" and "Examples" both only open the editor. There are no examples.                                                                                                                                                                                                                 | `views/Dashboard.tsx`                    |

## B. Wrong results (a teaching tool must not do this)

| #   | Finding                                                                                                                                                                                                                 | Where                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| B1  | **[run]** `starRegex('ab*')` returns `ab*` instead of `(ab*)*`; `a+b*` is wrong too. Automaton → regex gave a wrong language for 6 of 200 random NFAs.                                                                  | `core/regexFormatter.ts`                     |
| B2  | **[run]** A PDA that gets stuck with input left over is shown as accepted if its last state is accepting (`a, Z; Z` on input `aab`). The stepper recomputes acceptance from the state and ignores the engine's answer.  | `stepForward`, `jumpToStep` in the store     |
| B3  | **[run]** Same cause: a TM that hits the step limit in an accepting state is shown as accepted, while the engine says it did not halt.                                                                                  | same                                         |
| B4  | **[run]** Fast Run and Batch Run always use the finite-automaton engine, so PDA and TM results are wrong.                                                                                                               | `runFastSimulation`, `runAllTestCases`       |
| B5  | **[run]** Mealy/Moore simulation cannot be stepped: acceptance is set at the start, which blocks stepping.                                                                                                              | `startSimulation`                            |
| B6  | **[run]** The computation tree ignores ε-transitions: the canvas stores `'ε'`, the builder looks for `''`.                                                                                                              | `core/computationTreeBuilder.ts`             |
| B7  | **[run]** CFG → PDA → CFG loses the language for `S -> a S b \| a b`. **[read]** The converter silently drops transitions that push 3+ symbols; it also mishandles ε-pop and does not normalise final-state acceptance. | `core/conversions/pdaToCfg.ts`               |
| B8  | **[run]** Two TM transitions with the same state and symbol: one silently overwrites the other. No warning.                                                                                                             | `core/TM.ts`                                 |
| B9  | **[run]** Mealy → Moore loses its initial state when an output symbol is literally `init` (generated ids collide).                                                                                                      | `core/conversions/transducerConversions.ts`  |
| B10 | **[run]** In `S -> aSb \| ab`, the space around `\|` makes `aSb` one terminal.                                                                                                                                          | `core/grammar/Grammar.ts`                    |
| B11 | **[read]** The pumping game claims a language is proven non-regular / non-context-free after one partition. The lemma requires a contradiction for every valid partition.                                               | `core/pumping/`, `views/PumpingGameView.tsx` |
| B12 | **[read]** PDA ε-exploration stops at a silent cap, so "rejected" can mean "gave up". Results need a third outcome: limit reached.                                                                                      | `core/PDA.ts`                                |

Random comparison found no errors in NFA → DFA (200 NFAs, words up to length 6). CYK and SLR agreed on two small grammars.

## C. Lost work

| #   | Finding                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **[read]** Only preferences persist. A reload loses the drawing. The auto-save setting does nothing.                                                     |
| C2  | **[run]** Saved JSON omits the machine type. A reopened PDA has no type.                                                                                 |
| C3  | **[run]** `.jff` import accepts only `fa`; export writes every machine as `fa`.                                                                          |
| C4  | **[run]** Opening a JSON file with junk nodes is accepted and corrupts the store. **[read]** Errors from opening a bad file are unhandled and not shown. |
| C5  | **[run]** Dragging a Moore state deletes its output value.                                                                                               |
| C6  | **[run]** Deleting a state through the store action leaves its edges, which then break simulation.                                                       |
| C7  | **[run]** Drag and drawn transitions are not undoable. **[read]** Neither are notes, New or import.                                                      |
| C8  | **[run]** Clear All also resets preferences and wipes undo history.                                                                                      |
| C9  | **[run]** `completeDFA` mutates its input edges, **[read]** which corrupts the undo snapshot taken after it.                                             |

## D. Marked done, but missing or unreachable

- GNF conversion, building-block TMs and LR(1) do not exist (only SLR(1) does).
- The multi-tape TM engine and visualizer are not connected to the app.
- `.jff` export and LaTeX export have no button anywhere, not even in the orphaned sidebar.
- "File System Access API" is a file input plus a download; Save As equals Save.
- The CFG ↔ PDA modal shows a sample PDA, not the user's **[read]**.
- Settings: `autoSave`, `showGrid`, `snapToGrid`, `animationSpeed`, `edgeCurvature`, `handleSize`, `debugMode`, `telemetry`, `defaultMachineType` and `startupView` have no effect; `theme` appears to change nothing app-wide **[read]**.
- Never built from the gap analysis: regular grammar ↔ FA, brute-force parser, bottom-up CFG → PDA.
- PWA: `public/` does not exist, so the manifest icons, favicon and touch icon are missing.

## E. Structure

- `useAutomataStore.ts` (1297 lines) mixes document, history, simulation, seven modal flags, navigation, preferences, file dialogs and downloads.
- Transitions are free text (`"a, Z; AZ"`, `"0; 1, R"`, `"0/1"`), re-parsed everywhere. The machine kind is guessed from punctuation. This is the root of B2, B4, C2 and C3.
- ε has two representations (`''` and `'ε'`): the root of B6.
- The "components never import core" rule is broken in 18 component files. Either enforce it with lint or replace it with a rule worth keeping (for example: pure functions may be called; core never imports React, store or DOM). `core/io` already uses the DOM and localStorage.
- Orphans: `ui/MainMenu.tsx`, `__tests__/dummy.test.ts`. `Sidebar.tsx`, `MultiTapeTM.ts` and `MultiTapeVisualizer.tsx` are orphans to connect, not delete.
- Five overlapping planning documents contradict the code. `AGENT_INSTRUCTIONS.md` duplicates `AGENTS.md`. README describes only FA. `package.json` says ISC, `LICENSE` says MIT.

## Design

The owner dislikes the current look and wants a full professional redesign. Today it is a default dark slate-and-indigo theme: a tall list of identical cards as the landing page, developer category names shown to users ("formal-languages"), very small text (10 to 11 px), broken icon paths, and tools split between a navigation menu and an unreachable sidebar.

## F. Checks that do not check

- **[run]** `npm run type-check` checks 0 files: the root `tsconfig.json` has `files: []`. `npm run build` does type-check.
- CI runs tests and build only. No lint, no format check, no browser test. Every push to `main` deploys.
- `npm run format:check` fails on 105 files.
- `@playwright/test` is installed but there are no browser tests. `@testing-library/react` is installed but unused.
- The single JS bundle is 645 kB.

## G. Findings from the planning session (2026-12-30)

The planner closed the former "Not checked" list. Labels as above. **[run*]** = reproduced in a throwaway copy with A1 patched (`ReactFlowProvider` added) and `ui/Sidebar.tsx` rendered in the editor, because the shipped app crashes first.

### G1. Editor, behind the A1 crash

| #   | Finding | Where |
| --- | --- | --- |
| G1  | **[run*]** Nothing can be selected. The store drops React Flow `select` changes, and nodes are controlled, so a clicked state never becomes selected. Mark Initial, Mark Accepting, Delete and "connect two selected states" stay disabled for ever, and Backspace does nothing. Fixing A1 and A2 alone still leaves no way to mark an accepting state. | `onNodesChange`, `onEdgesChange` |
| G2  | **[run*]** A self-loop is drawn as a straight line through its own state, so it is invisible apart from two stubs, and its label is covered. | `canvas/EditableEdge.tsx` |
| G3  | **[run*]** A→B and B→A lie on top of each other; one label hides the other. The offset counts only edges in the same direction. | `useParallelEdgeOffset` |
| G4  | **[run*]** An active accepting state loses its double circle during simulation. | `canvas/StateNode.tsx` |
| G5  | **[run*]** Notes cannot be dragged. The store applies position changes to states only. | `onNodesChange` |
| G6  | **[run*]** A new transition is labelled `ε` in every machine. For a TM this silently becomes "read the letter ε, write nothing, move R"; for Mealy it is a format error; for Moore `ε` becomes an input letter. | `onConnect`, `addTransition` |
| G7  | **[run*]** Drawing a second A→B transition makes a second parallel edge instead of adding to the existing one. | `onConnect` |
| G8  | **[run*]** Internal UUIDs are shown to the user: the TM tape panel and the state-elimination table. | `tm/TapeVisualizer.tsx`, `StateEliminationModal.tsx` |
| G9  | **[run*]** Multi-tape machines run on the one-tape engine and report "Rejected". | `startSimulation` |
| G10 | **[run*]** The DFA/NFA badge is shown for PDA, TM and transducers, where it is meaningless ("DFA (1 missing)" on a TM). | `ui/ValidationBadge.tsx` |
| G11 | **[run*]** Labels of long state names spill out of the circle. | `canvas/StateNode.tsx` |

### G2. Wrong results

| #   | Finding | Where |
| --- | --- | --- |
| G12 | **[run]** The pumping example for `{ww}` uses `aᵐ b aᵐ b`, which can be pumped (for m = 3: u=`aa` v=`a` x=`b` y=`a`). The exercise cannot be won and the shown proof is false. All other languages were checked exhaustively for m ≤ 8 (regular) and m ≤ 6 (context-free) and are sound. | `core/pumping/CFPumpingGame.ts` |
| G13 | **[run]** Minimising a partial DFA is not minimal, and equivalent states are reported as distinguishable (3 states instead of 2 when a dead state exists). Missing transitions must be treated as going to a trap state. | `core/DFAMinimizer.ts` |
| G14 | **[run]** NFA → DFA stops silently after 100 subsets. The 9-state NFA for "8th letter from the end is a" gives an incomplete DFA that can still be applied. The equivalence checker uses the same function, so its verdict can be wrong too. | `completePowerset` |
| G15 | **[run]** A PDA rejects every input longer than 100 symbols (`aⁿ` loop: 100 accepted, 101 rejected). | `core/PDA.ts` `maxSteps` |
| G16 | **[run]** SLR(1) parsing stops at 200 steps and reports rejection; LL(1) has the same cap at 150 **[read]**. | `simulateSLR1`, `simulateLL1` |
| G17 | **[run]** `λ` in a grammar or in a PDA push field is read as an ordinary symbol. `S -> a \|` silently drops the empty alternative. | `Grammar.fromString`, `buildPDAFromCanvas` |
| G18 | **[run]** Text that is not a grammar gives no error: lines without an arrow are skipped and the result is labelled "Type 3: Regular". | `Grammar.fromString` |
| G19 | **[run]** `aA -> b` is classified as regular (every left side is registered as a variable). | `classifyChomsky` |
| G20 | **[run]** CNF helper variables can collide with the user's: a grammar with `C_1` gains the word `ad`. `T_x_n` and `S0` are built the same way **[read]**. | `GrammarTransformations.ts` |
| G21 | **[run]** Multi-letter labels, legal in JFLAP files, never match: an edge `ab` rejects `ab`. A two-letter PDA pop never matches either. | `simulationAdapter.ts`, `core/PDA.ts` |
| G22 | **[run]** Two Mealy transitions on the same input: the first wins silently. A missing transition throws away the whole run instead of showing it up to that point **[read]**. | `core/transducers/` |
| G23 | **[run]** A TM accepts only if it stops in an accepting state, so one that keeps moving in its accepting state is never accepted. The textbook convention is that entering an accepting state halts and accepts. **[read]** JFLAP's `TMConfiguration` supports acceptance by final state and by halting; its exact default was not verified. | `core/TM.ts` |
| G24 | **[run]** LL(1) simulation of a grammar with conflicts silently takes the first table entry: `S -> a S \| a` rejects `a`. SLR(1) takes the first entry as well **[read]**. | `LL1Parser.ts`, `LRParser.ts` |

### G3. Output, files and other areas

| #   | Finding | Where |
| --- | --- | --- |
| G25 | **[run]** SVG export does not escape labels: a state named `a<b&c` gives invalid XML, and then PNG export fails too. | `core/io/imageExporter.ts` |
| G26 | **[read]** Exported images use a dark background with indigo strokes, have a fixed 32 px label box, draw every label with commas (ambiguous for PDA/TM) and leave out notes. | same |
| G27 | **[run]** TikZ export: `q-1` and `q_1` get the same node name; `#`, `%`, `_`, `{` are not escaped; symbols are outside math mode, so `\varepsilon` does not compile. | `core/io/TikZExporter.ts` |
| G28 | **[run]** An unreadable file causes an unhandled exception and no message on screen. | `openFile` |
| G29 | **[run]** `.jff` files without an `<automaton>` wrapper (older JFLAP) are refused. | `JFFParser.ts` |
| G30 | **[run]** The L-system engine cuts the string at 300,000 characters in the middle of a rewrite, without saying so. Repeated predecessors overwrite each other; stochastic rules, marked done, do not exist. The six presets draw plausible figures. | `LSystemEngine.ts` |
| G31 | **[run]** Spring layout puts states on top of each other in larger graphs (7 overlapping pairs at 30 states, 56 at 60) and is random on every run. Circular and layered layouts have no overlaps at 60. | `graphLayout.ts` |
| G32 | **[run*]** Only the NFA → DFA dialog closes with Escape. No dialog has `role="dialog"`, a focus trap or focus return. Graph states cannot be operated from the keyboard, and text of 10 to 11 px is common. | `components/conversions/` |
| G33 | **[run*]** Dragging one state in a 200-state, 400-transition graph drops frames (95th percentile 167 ms; at 50 states 50 ms). | store, `EditableEdge.tsx` |
| G34 | **[run]** `npm audit`: 0 vulnerabilities in runtime dependencies, 25 in development ones (2 critical, one of them in Vite's dev server). All have a non-breaking fix. | `package-lock.json` |
| G35 | **[run]** The console shows an invalid SVG path on every page (a navigation icon). | `ui/AppSidebar.tsx` |

### Checked and found sound

CNF + CYK found every word up to length 4 that a bounded derivation search found, on 150 random grammars. On the conflict-free ones LL(1) (20) and SLR(1) (40) agreed with CYK. The multi-tape engine ran a copy machine correctly. On 300 random complete DFAs the minimiser kept the language and gave the minimum number of states.

## Still not checked

Real touch hardware, screen readers, Safari and Firefox, and opening exported files in the original JFLAP (needs Java and a manual step).

## JFLAP file format: what is known

Real JFLAP 7.1 files exist for FA, PDA, one-tape TM and regular expressions at `https://opendsa-server.cs.vt.edu/ODSA/AV/OpenFLAP/machines/` (OpenDSA project, MIT licence). Observed: empty elements mean ε (`<read/>`, `<push/>`), `Z` is the bottom of the stack, and TM files with `<type>turing</type>` use `<state>` with `<read>`, `<write>`, `<move>`. A blank on the tape is an empty element (`<read/>`, `<write/>`), seen in `TMabc.jff`. Nine of these files are in `tests/fixtures/jflap/opendsa/`. No real sample was found for Mealy, Moore, multi-tape TM or grammar files; the structure used for those must be marked as unverified.
