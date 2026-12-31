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

### Task 5: Grammars are read as written: done

- Evidence: 16 tests failed first (one of them the collision of `C_1`, `T_a_1` and `S0` in the old CNF code); 200 random grammars keep their language through ε-, unit- and useless-rule removal and CNF. Browser test "text that is no grammar is reported".
- Decision, to review: the plan reads an alternative without spaces letter by letter. Then `F -> ( E ) | id` in the built-in arithmetic grammar, and in an existing LL(1) test, would mean `i d`. In a grammar written with spaces, a lower-case word is therefore one symbol if the grammar knows none of its letters. `S -> a S b | ab` still gives `a b`.
- Decision: `[x]` stays three symbols; only names with three parts such as `[p,A,q]` are one symbol. `^` no longer means ε, since the plan's list does not contain it.

### Task 6: LL(1) and SLR(1) do not pretend: done

- Evidence: 9 tests failed first; LL(1), SLR(1) and the definition agree on 300 random grammars wherever the table has no conflict (at least 20 such grammars each).
- An ε-rule now has a leaf ε in the parse tree, for both parsers.

### Task 7: PDA to grammar, and transducers: done

- Evidence: 15 tests failed first; languages compared on all words up to length 6 for five PDAs and all three ways to accept; 100 random Mealy machines give the same output through Moore and back.
- Decision: rules are made only for triples that derive a word. All states cubed would pass the 5,000 rules that M7 allows much earlier.
- Found on the way and fixed: grammar → PDA mixed up a variable called `Z` with the bottom of the stack.
- Changed test: "throws error for invalid input symbol" is now "keeps the finished steps when there is no transition", as planned.

### Task 8: The pumping game does not lie: done

- Evidence: 13 unit and 2 browser tests failed first. With the functions in place and the old word, only `ww` still failed, which confirms G12.

### Review of Milestone 2: findings handled

A fresh reviewer compared the code with its own brute-force versions (hundreds of random automata, grammars and transducers): no critical finding, no wrong language in any conversion. All five important and both minor findings were fixed, each with a test that failed first:

1. CYK read `id` as two letters, so the built-in arithmetic grammar rejected `id+id*id`. It now reads terminals the way LL(1) and SLR(1) do.
2. "Apply" in the grammar wizard lost the empty word, because the editor went on starting with `S` instead of the new `S0`.
3. `AB -> b` in a grammar with spaces counted as one variable, so unrestricted grammars were called context-free. A left side is now one variable only if it is used as one, or has a letter the grammar does not know otherwise.
4. NFA → DFA named the new states after internal ids. They now carry the names, `{q0,q1}`.
5. A two-line pushdown automaton (`ε, ε; A` and `a, A; ε`) used up all memory on `aa`; the test run crashed the same way. A run now stops at 3,000 configurations and says "No result yet". A chain of 130 ε-moves is no longer called rejected. Milestone 4 replaces this engine.
6. Fast and batch run say "Finished" for Mealy and Moore machines, like the panel.
7. `$` can be a letter of a grammar; the end marker is then `$_1`.

For Milestone 7: state elimination in the given order grows steeply (97 million characters at 25 states for "divisible by n"). Besides the better order it needs a limit.

Screenshots at 1440 and 820 px were looked at for the grammar, LL(1) and pumping screens: nothing is covered. At 820 px the old headers wrap tightly; Milestones 5, 8 and 9 replace these screens.

**Milestone 2: done.**

## Milestone 3: typed documents, saving, undo and JFLAP files

### Task 1: Document types and label text: done

- Evidence: 53 tests failed first, among them every row of the plan's table and a round trip of 200 seeded sets of labels per kind.
- Decision: empty parts between or after commas are ignored (`0, 1,` is two symbols, not an extra ε). ε next to other symbols has to be written out.
- Decision: two messages the plan does not list. `0 1` in a finite automaton gets "Separate symbols with commas, for example 0, 1."; `ab` in a Mealy or Moore machine gets "A transition reads one letter, but "ab" has 2.", because the document type allows one letter only.

### Task 2: Editing functions: done

- Evidence: the new modules' tests failed first (import missing), and the two spring-layout tests of the plan failed against the old code (28 px between two states, a different result each time). Invariants hold after 500 random edits for each of the five kinds; input documents are frozen in these tests.
- Decision: `connect` takes an optional id, so that opening an old file keeps the ids of its transitions.
- Found on the way and fixed: the circular layout put `q10` before `q2`.

### Task 3: Own file format: done

- Evidence: the module's 47 tests failed first (module missing). The three old fixtures were written by the old `serialize()` itself.
- Decision: the old editor labelled every new transition `ε`, whatever the machine was. Such a label is ignored when the kind is derived, so one forgotten label does not turn a Turing machine into a finite automaton full of notes. It is kept as a note.
- Decision: an old drawing with Moore outputs and no transitions opens as a Moore machine without a question, because only that kind has outputs. Without outputs the question offers one and two tapes.
- `tsconfig.app.json` lists the types of Vite, so that tests can load fixtures.

### Task 4: JFLAP files: done

- Evidence: the module's tests failed first (module missing). All nine real files open with the expected numbers of states and labels, and all fourteen fixtures give the same document after writing and reading again. 20 random documents of each kind do too.
- Unverified, as planned: several tapes, Mealy, Moore, grammars and regular expressions. No real sample was found; see `tests/fixtures/jflap/unverified/README.md`.
- Decision, to review: a pushdown automaton without any accepting state opens as "accept by empty stack" (`EmptyStack.jff`). The file cannot store it, and with final states it could accept nothing.
- Decision: a drawing in which two states are closer than 18 px is arranged on a circle instead of being scaled up more than five times.
- Decision: two more losses are named when saving as `.jff`: grammar symbols with several letters, and escaped operators in a regular expression.
- The old parser and serializer go in Task 6, together with their test.

### Task 5: Document store, library and autosave: done

- Evidence: both test files failed first (modules missing). Full and blocked storage are simulated by a `localStorage` that throws.
- Decision: `closeDocument` returns false and keeps the file open if its last edits cannot be saved, so that leaving the editor never drops them silently.
- Decision: after a conflict between two tabs the whole undo history moves to the copy. Otherwise undo would lead back to the other tab's file and overwrite it.
- Decision: old recent files for which only the kind is unclear use the kind the old list recorded. Entries that cannot be read stay in the old list, the others leave it, so nothing is imported twice.
- `savedAsCopy` is an extra field for the message that the spec asks for in 4.5.

### Task 6: The old UI on the new store: done

- Evidence: 52 unit tests failed before the change. Every flow in `e2e/files.spec.ts` passes through the real interface: reload, old files, broken file, JFLAP there and back, undo of every edit, unreadable label, full storage.
- Found by the browser test and fixed: the preferences were written on every change, so a full storage crashed the app at the first click.
- Changed expectations, as planned: parallel transitions are one with several labels; only finite automata start with ε, for other machines the label is asked for first; 100 steps of history. The store tests for `serialize`, `deserialize`, `importJFF` and `exportJFF` went with these functions; `json.test.ts`, `jff.test.ts` and `jffInterop.test.ts` check the same on the new modules.
- Decision: notes have no colour any more. The document of spec 4.2 has none, so a colour would be lost on reload.
- Decision: a machine converted into another kind, and an expression turned into an automaton, open as a new file. The file they came from stays as it is.
- Decision: an opened or converted drawing is stored at once, not only after its first edit.
- Decision: "Examples" on the start screen did nothing and is gone until Milestone 5 adds examples. "New" makes a finite automaton.
- Shortcut until Milestone 8: files with grammars or expressions are refused with a message, because their old screens do not work on documents.
- Until Milestone 5 adds addresses, a reload leads to the start screen; the file is first in "Recent files".
- If a drawing cannot be stored, the page asks before it closes or another file replaces the drawing.

### Published to `develop`

- On 2026-12-31 the owner allowed pushing the work to `develop`; this replaces "never push" for that branch only. `63d20c9` was pushed and created the branch. `main` was not touched.
- GitHub Pages deploys only from `main` (`.github/workflows/deploy.yml`), so the live site still shows `2384e96` of 2026-11-08. Checked in a browser: its start screen loads, its editor crashes with the missing `ReactFlowProvider` (finding A1, fixed on `develop`).

### Published to `main`

- Later on 2026-12-31 the owner corrected this: the work goes to `main`, the default branch. `7294150` was pushed there as a fast-forward, which starts the deployment. `develop` stays on GitHub at `63d20c9` until the owner decides about it.

### Milestone 3: done

- Review by a fresh reviewer: 2 critical, 5 important and 3 minor findings, all confirmed in the code. Fixed test-first: 16 unit tests and 3 browser tests failed before.
  - A conversion or a new file no longer replaces a drawing that cannot be saved. `openDocument` refuses, and only `discardEdits`, after the user's yes, gets past that.
  - Old recent files keep their kind although a label is wrong. The kind that reads most labels wins; the recorded kind decides between equals. It cannot always win, because the old version recorded the kind that was open before the file.
  - A comma alone is an error instead of ε, and a converted machine whose symbols do not fit into labels is refused with a message.
  - Completing, determinising, minimising, eliminating and comparing are offered for finite automata only.
  - Text in a note is saved while it is typed.
  - Batch results disappear when the machine changes, a Moore state named `a/b` survives confirming its text, and notes with equal ids get new ones.
- Left to Milestone 4, which has tests for both: the old runner ignores "accept by empty stack" and splits `<T_a>` into letters.
- Known limit until Milestone 6, Task 6: the rows of the batch window are not part of the file, so a reload loses them.
- Published: `7294150` on `main` was deployed on 2026-12-31. The live start screen and finite automaton editor open without errors.

## Milestone 4: Simulation engine

### Task 1: Engine and finite automata: done

- Evidence: the test file failed first (module missing). 200 random automata agree with an independent simulation on every word up to 6 letters.
- Decision: `Simulation` has two more functions than the spec, `acceptedId()` and `result(id)`. The spec's `TapeView` shows at most 41 cells, so the whole tape has to come from elsewhere.
- Decision: the reason for a rejection looks at the whole run. A branch may have read all the input and stopped long before the last one got stuck.

### Task 2: Pushdown automata: done

- Evidence: 14 tests failed first. aⁿbⁿ with 200 letters is accepted within a second, and a loop that pushes for ever ends without a verdict in under two.
- Corrected expectation: the plan says `WwrPDA.jff` accepts `abba`. The machine in that file has no loop on q2, so it accepts only `aa` and `bb`. The engine follows the file.
- The comparison with random grammars uses 80 seeds instead of 60: about a third of these grammars recurse without end and can never be decided, so 60 seeds gave only 38 of the 40 required.
- `toPda` turns "empty stack" into "empty stack and accepting state" when it splits a longer pop. The stack can be empty for a moment inside such a chain, and that must not accept.

### Task 3: Turing machines with one to five tapes: done

- Evidence: 12 tests failed first. A machine that writes for ever stops after 1,000 steps without a verdict and goes on for 10,000 more when asked.
- Corrected expectation: the plan says `TManbncn.jff` accepts `abc`. That file writes blanks as the letter `#`, also in front of the input, so no input is accepted. The test pins this, and also that the machine is right once `#` is a real blank.
- Decision: a tape moves with the head, so "repeats itself" also covers a machine that runs along an empty tape. The part shown is the written area with 3 blanks on both sides, stretched to the head if that is further out.

### Task 4: Mealy and Moore machines: done

- Evidence: 6 tests failed first, among them 100 random Mealy machines converted to Moore and back with equal outputs.

### Task 5: Diagnosis: done

- Evidence: the test file failed first (module missing); 25 cases cover every code and all five kinds.
- Decision: pushdown automata and Turing machines are "Deterministic: never more than one possible move". "One move for each symbol" would be wrong for them, as they may have none.
- Decision: missing transitions are listed for deterministic automata only, and the plan's code `no-accepting` got the sentence "No state is accepting, so no input is accepted".

### Task 6: Old interface on the new engine, old engines removed: done

- Evidence: the store, tree and browser tests failed first. AC05 (nine OpenDSA files, each also saved as `.jff` and opened again), AC07, AC08, AC09 and AC10 pass in the browser. Screenshots at both widths showed two defects, now fixed: the tape's head was outside the visible part, and the branch list stuck out of its panel.
- AC07 is still open in one point: the acceptance of a pushdown automaton can be stored and is respected, but there is no control for it until Milestone 6, Task 4.
- Corrected expectation: a Turing machine that runs along an empty tape (`□; □, R`) used to have "no result yet". The spec rejects a machine that only repeats configurations, so that browser test now uses a machine that writes.
- Corrected expectation: a transducer without a transition for the next letter is "No transition" with its output so far, not an error.
- Decision: a step is now one transition, ε-moves included, as the spec says. The fast run lists the branch that decided the result instead of sets of states.
- Decision: the old interface computes all steps at the start because it shows their number. The new one in Milestone 6 can compute them one at a time.
- Removed with the old engines: `src/types/tm.ts`, `multiTapeTM.ts` and `computationTree.ts`, which nothing used any more. The cases of the six deleted test files live in `src/core/sim/__tests__` and `src/store/__tests__`.
- Batch window: another input or expectation clears the old result of its row, and `ε` in an imported list is the empty word.

### Milestone 4: done

- `cb05929` was pushed to `main` (the user allowed plain pushes of checked commits to `main`), deployed by the existing workflow, and the live page was opened: start screen and canvas appear, no page errors.
- Design and accessibility pass on screenshots of the simulate panel: two defects fixed in Task 6 (tape head outside the visible part, branch list wider than its panel). Its contrast, names and keyboard order are not improved further, because Milestone 6 replaces the panel.
- A fresh reviewer compared the engine with its own simulators on about 120,000 runs without a difference in a verdict, and reported 14 findings about what surrounds the engine. Every fix below had a failing test first, except the three marked "no test".
  - Fixed, important: the computation tree called branches that join another one "Dead end"; a step with thousands of branches froze the page (at most 100 are listed now); batch results kept whole simulations in memory until the tab crashed; long words could stop a finite automaton or transducer with "It may never stop".
  - Fixed, minor: Fast Run shows every tape (window: no test, engine tested); ε typed as input is the empty word everywhere; the batch window says "No transition" for transducers (no test); sentences about reads with several letters; results survive moving a state and disappear when the acceptance changes; a refused conversion no longer marks an unsaved drawing as saved; at most 100 stack symbols are drawn (no test); old Moore files keep their outputs even if a label cannot be read.
  - Corrected test: moving a state used to be expected to end a run. The machine is the same, so the run stays.
  - Deferred to Milestone 6, Task 6, whose plan has it: batch rows run in small portions so that the page stays usable. Until then very many undecided rows block it for seconds.
  - Not changed: the step limit of 1000 + 10 per letter comes from the spec, so a slow Turing machine shows "No result yet" in a batch and can only go on in the stepper.
- Found on the way and fixed: an error message stayed on screen and covered the title after going to Settings or Help.

## Milestone 5: Visual identity, shell and start screen

### Task 1: Tokens, fonts, settings: done

- Evidence: the contrast test and the settings tests failed first, then passed. Two browser tests: the stored theme is there before the app's own code runs, and "Same as the system" follows the operating system while the app is open.
- The old views keep their own dark colours until they move to the new shell and components.
- Decision: the app starts with the light theme, as the plan says; the old one was always dark. The grid is off by default.
- Fonts: the superscripts ᵏ ᵐ ᵖ ᴿ and the brackets ⟨ ⟩ are missing from the subsets and are shown in the fallback font.
- Test races found under load and fixed in the tests: a test went on before the chosen file had been read, so it worked on the drawing that was open before. Reproduced by slowing file reading by 400 ms (8 of 9 failed, then all passed). The app itself was right.

### Task 2: Components: done

- Evidence: 19 tests failed first (no files), then passed: menu and tab keys, linked errors, names of icon buttons, notices with their timing, state names. The real focus behaviour of dialogs is tested in the browser with the first dialog, in Task 3.
- `notices.ts` also has `clearNotices()`, for opening another file.

### Task 3: Addresses and shell: done

- Evidence: unit tests for addresses and grammar text, and the browser tests of `e2e/shell.spec.ts`, failed first, then passed: own address with reload, Back and Forward; Back during a run and with an open dialog; missing file and unknown address; rename; delete; focus in dialogs; menus with the keyboard; Ctrl+S; the header at 1440, 1024, 768 and 390 px with a name of sixty characters.
- Grammars and expressions are documents from now on (planned for Task 4), because every open file needs an address. They are saved, can be undone, and grammar and expression files can be opened.
- Defect found on the way and fixed: a grammar without rules crashed the whole grammar view.
- Removed here instead of in Task 4: the six L-system files, which no address leads to.
- The test `collapsing the navigation gives the space to the content` went with the navigation bar, which the plan deletes. The new header tests cover the layout.
- Left for Milestone 6, where their parts are built: the keys V, S, T, N and the run keys, "Presentation view", and the panel that slides over from the left.
- Left as it is: losing a drawing that cannot be saved is asked with the browser's own question (`window.confirm`), because every caller needs the answer at once.
- `Settings` is also in the Help menu, so that the theme can be changed while a file is open.

### Task 4: Start screen and examples: done

- Evidence: `e2e/start.spec.ts` and the tests of the examples failed first (no such screen, no such files), then passed: all eleven names open a working screen; recent files with reload and delete; an example is a new file every time; all twelve examples open; a dropped `.jff` opens; 200 files; a browser without storage; no name covers another one at 1440, 1100, 768 and 390 px. The unit test runs every example against its own expected results.
- Compared with `direction-a-definition-start.png`: same layout. Differences: the names sit closer together between 1100 and 1279 px, where "Machines with output" stands below the picture instead of overlapping it.
- Names that create a file are buttons, and names that lead to a place (pumping lemma, recent files) are links, so that a screen reader says what will happen. They look the same.
- Below 1100 px only three recent files are listed before "Show all", so that the classes stay on the first screen.
- An example that writes output or never stops has tests without an expected result, because accept and reject say nothing there.
- Corrected tests: two tests that open a second file now wait for its address. They used to go on with the file that was still open, which failed once under load.

### Task 5: Installable and offline: done

- Evidence: `e2e/offline.spec.ts`. The icon test failed first (two manifest links, no icons), then passed, at `/` and at `/TuringCanvas/`. AC19 already passed when its test was written: the service worker worked before, only without icons. The test also draws a state, waits for it to be saved and checks that the font is there without a network.
- `scripts/make-icons.mjs` draws the PNG files from `public/icons/icon.svg`; run it again only if the picture changes.

### A push without a green check

`a873336` was pushed to `main` although one unit test (`agree with grammars turned into automata`) had timed out in the local run. The script that chains checks, commit and push read the exit code of a `grep` instead of the check. The test needs 1.2 s alone and passed 5 s only because too many processes ran at once; the test and its limit are unchanged. The local scripts now start fewer browsers and refuse to commit or push files that a full green run has not seen.

### Milestone 5: done

- `f6036bd` was deployed and the live start screen and editor opened without a page error.
- Design and accessibility pass on screenshots at 1440, 820 and 390 px, light and dark: the start screen, header, menus, dialogs and settings follow the mockups. All of them work with the keyboard, the focus is visible, every text colour is checked by `tokens.test.ts`, and targets are 40 px, or 44 px for a coarse pointer. Not checked: screen readers and real touch devices.
- The findings of the review are handled below.

## Milestone 6: Editor and simulation

### Task 1: Diagram components: done

- Evidence: the tests of the notation and the shapes failed first (no files), then passed. Every example is drawn with one arrow for each transition, and no label covers any state. All ten machines were also looked at in a browser, with selected, active and next marks, next to the mockups.
- `drawingBounds` was added to `notation.ts`, because the dialogs now and the export in Milestone 10 need the same rectangle. `edgeGeometry` also returns the place of the arrowhead.

- The test "agree with grammars turned into automata" ran out of its 5 s twice more, also without the browser tests beside it. Profiling showed pure computation (80 grammars with 31 words each in one case), 1.3 s alone and about 3 s in the full suite while other programs kept the computer busy. It is now four cases of 20 grammars with the same seeds and checks; each block must decide at least 10, which is stricter than 40 in all. The time limit is unchanged. The local check runs the unit tests before the browser tests.

### Tasks 2 to 7: done, switched over together

- Evidence: unit tests of `connect`, `definition`, `setTapes`, `movesAfter`, the session store, configuration texts and test lists failed first. The new browser specs `labels`, `definition`, `keyboard`, `run`, `test-many` and `layout` were written after the components; they found these defects, which are fixed: a new note needed two undos; Enter in the input field also pressed "Next step"; Space did not start playback while the canvas listened to it; the conversion between Mealy and Moore machines had no menu entry.
- AC01, AC02, AC03, AC07 to AC10 and AC17 pass in the browser, AC18 for the homework flow. The layout tests run the homework at 1440 × 900, 1024 × 768, 768 × 1024 and, with taps, at 390 × 844.
- Compared with the mockups on screenshots at 1440 and 820 px, also dark and in the presentation view. Fixed: the "…" of a long tape was cut off, tape titles were not counted in its width, a grey box behind "React Flow" in the dark theme.
- Decision: no hidden route `?editor=new`. The new editor replaced the old one in one step, because every push goes live and two editors would have needed two page objects.
- Decision: transitions are not edges of React Flow. They are drawn in one own `<svg>` in the viewport, because they then need no handles and come after the states in Tab order.
- Decision: a tape shows as many cells as fit instead of always 15, and the number of tapes is a select from 1 to 5 instead of a number field.
- Changed browser tests: `e2e/app.ts` drives the new editor, and older specs use its names. None was removed. "Clear all" does not exist any more, so its undo case became "delete several"; every case also checks Redo now. The comma test starts from the regular expression file, because the window in the old side bar is gone.
- Removed: the files the plan names, `types/simulation.ts` and `types/batchTest.ts` with the simulation half of `useAutomataStore`. The tests of that half went with it; the engine, session store and browser tests cover the behaviour. Its editing actions stay until Milestone 10, Task 5.

### Review of Milestone 5: handled

A fresh reviewer read `bf54759..a873336` and tried it in a browser: 1 critical, 6 important, 9 minor findings. Every fix below has a browser or unit test that failed first (15 browser tests failed before the fixes).

- **C1, lost text (was live):** a preset or "Apply" in the grammar wizard was merged with the typing before it, so Undo did not bring the user's text back. Presets and transformations are now steps of their own. The old test had hidden this with a reload.
- **I1:** a long file name without spaces pushed the buttons out of the delete dialog. Dialog titles now break anywhere.
- **I2, M4 in part:** the list of recent files follows the storage, and the open file is saved before the start screen shows.
- **I3:** a line without an arrow came back from a reload as a rule for ε. It now stays a line without an arrow and is reported again; an empty right side is stored as ε. The unit test "writes an empty right side as ε" was changed for that. Comments are still not kept, and the view says so. Milestone 8 replaces the text field by rows.
- **I4:** a new empty file is stored at once, so a reload and Back work. It is not listed until it holds something or has a name, and it is dropped after a day. The unit tests that expected empty files not to be stored were changed.
- **I5:** the start screen shows a drawing that could not be saved, and refusing to lose it leads back to it. Nobody is asked about an empty one.
- **I6:** a file that another tab changed is loaded again when it is opened.
- **Minor, fixed:** titles and focus after a change of the screen (M2), files dropped on the editor (M3), the open question after Back (M5), settings of two tabs and the colour of the title bar (M7), removing a damaged file (M8), the name of the grammar conversion (M9).
- **Minor, left:** clicks without effect in the old grammar view (M1, replaced in Milestone 8), old windows that open again after Back and Ctrl+Z behind them (M5, M6, replaced in Milestone 7), a name still being typed when the browser's Back is used (M4). "Playback speed" gets its use in Milestone 6.

### Review of Milestone 6: handled

A fresh reviewer read `c3a07dc..76d53fe` and tried it in a browser: no critical, 8 important, 12 minor findings. Each important one has a test that failed first; for the pinch the test was seen failing with the fix taken out.

- **I1:** the browser's Back in the presentation view left the start screen without a header. **I2:** Delete reached the drawing behind the old windows (only the LaTeX window is left of them). **I3:** T on a clicked state now chooses the Transition tool, so the mouse can finish. **I4:** steps back and forth stay on the chosen branch; the result still shows the branch that accepts.
- **I5, I6:** the drawing keeps at least 45 % of its column, a long result scrolls, tapes keep their height, and active states that would leave the view when the drawing gets smaller bring the whole drawing back into it. **I7:** leaving a field without typing changes nothing; only Enter in an empty field means ε. **I8:** a second finger cancels a transition being drawn.
- **Minor, fixed:** Shift+click (M1), undoing the target while drawing (M2), the chosen branch is scrolled into view (M3), "Test many" works 12 ms at a time (M6), the tree pauses playback (M8), long names in the δ table (M11), "Step through this word" fills the input (M12).
- **Minor, left for Milestone 10, Task 3 or later:** an empty note leaves an undo step (M4), focus after some deletions (M5), focus can leave the open margin on narrow screens (M9), Ctrl+S ignores a label still being typed (M10). M7 stays as it is: "No result yet" is not what was expected, so it is marked.

### Milestone 6: done

`76d53fe` was deployed, its CI run was green, and the live editor opened without a page error.

## Milestone 7: Conversions

### Tasks 1 to 5: done

- Evidence: 25 unit tests of the conversions failed first (no files), then passed; `e2e/conversions.spec.ts` covers the flows of the plan with AC11 and AC13 (without CFG → PDA and regular grammars, which are Milestone 8).
- Compared with the mockup at 1440 and 820 px. Two defects showed on the screenshots and are fixed: a transition past a state ran straight through it, so its label could not be read (it now bends around, with a test that failed first), and notices covered the tools.
- Decision: a step is computed when it is shown (`steps` holds functions), because thousands of drawings at once would fill the memory. The construction itself runs once. The dialog draws at most 300 states and 200 table rows; larger results still open as a file.
- Decision: `current` of a table names one cell, as in the mockup, instead of a flag for each row. The explanation stands above the table and not below it, so that a long table does not hide it.
- Decision: results leave the marks of the plan's texts but add the sizes ("Step 5 of 7"). An expression over 20,000 characters is refused with the advice to minimise first.
- Decision: minimising leaves out states that can never accept, and says so. A missing transition means the same.
- Decision: a Mealy machine that becomes a Moore machine gets an initial state with the output ε only when its initial state is entered by a transition; the step explains it.
- Changed tests: `a+b` became `a|b` in `gnfa.test.ts` as the plan says; completing and Mealy → Moore now go through the dialog in `definition.spec.ts` and `files.spec.ts`.
- Removed: the six windows in `src/components/conversions/` that the plan names, and their switches in `useAutomataStore`. The grammar view has no "Convert to/from PDA" button until Milestone 8.

### Review of Milestone 7: handled

A fresh reviewer read `76d53fe..8459f29`, compared 1,500 random automata and 400 PDAs with an own simulator, and tried the dialogs: no critical, 6 important, 8 minor findings. Each fix has a test that failed first.

- **I1:** a PDA that reads capital letters gave a grammar with another language, because a grammar reads capitals as variables. It is refused now, with the reason. **I2:** NFA → DFA could mark a wrong cell of its table; the letters are now taken in sorted order. **I3:** the table under a split of "Minimise" already had the new groups; it shows the ones the sentence talks about. One loop over 100 random machines now compares sentence and table for both.
- **I4:** arranged states of a layer stand 150 px apart instead of 110, so a loop and its label fit between them. **I5:** the sentence of a step no longer scrolls away with a long table, and the table head stays. **I6:** files with the same name are "this file" and "the other file", and the list says when each was edited.
- **Minor, fixed:** M1 (advice when an expression is too long), M2 (sets are D0, D1, … when the states are called A, B, …), M3 (states without a way through), M4 (split labels are mentioned), M5 (a window closes when its file is left), M7 (the keyboard starts at "Next step").
- **Minor, left:** M6: in dense drawings some curves still cross a state or a label (fewer since I4); students can move states. M8: Mealy → Moore may add one state more than needed; the result is right.

## Milestone 8: Expressions and grammars

### Task 1: Regular expression screen: done

- Evidence: `toNfa.test.ts` failed first (no file), then passed: 200 random expressions agree with JavaScript's `RegExp`; `e2e/regex.spec.ts` covers AC12, the last valid drawing, kept test words and the 60 state limit. Compared with the mockup at 1440 and 820 px.
- Decision: the construction joins the end of one part with the start of the next, like the mockup (11 states for `(a|b)*abb` instead of 14), and places the states by the structure of the expression.
- Decision: a wrong bracket is named as the spec asks, with the position; this changed one expected text in `conversions.test.ts`.
- Decision: what a test word should give is typed after two spaces, as in "Test many", because the margin has no room for another field.
- Decision: an expression with a letter such as `,` can be tested but not opened in the editor, because labels use it as a separator.
- Removed: `RegexEditorView.tsx`, as planned, with its four presets.

### Tasks 2 to 5: grammar editor, simplify, parse, conversions: done

- Evidence: the 11 tests of `e2e/grammar.spec.ts` all failed on a copy of the commit before and pass now. New unit tests: `fromDocument`, `simplifySteps`, `parseSteps`, `grammars`. Each was seen failing first, except that `grammars.test.ts` was first run together with its code. Screenshots at 1440 and 820 px compared with `definition-screens-grammar-rules.png` and `definition-screens-grammar-parse.png`; the only difference found, a narrower left field, is corrected.
- Decision: the four tasks are one commit, because the screen, its tabs and the menus only work together.
- Decision: `rowsFromText` is the existing `rulesFromText`; a second function would do the same.
- Decision: the tabs Simplify and Parse stay selectable for a grammar that is not context-free, and show the reason. A disabled tab cannot be reached with the keyboard, so nobody would hear why.
- Decision: a parse follows the input while it is typed; there is no Run button, as in the mockup.
- Decision: results that say why there is none ("limit") are used for SLR(1) with more than 300 rules, for CYK with very long input and for ε-removal with more than 20,000 rules.
- Decision: the buttons with preset grammars are gone with the old view. The examples on the start screen replace them.
- Changed tests: the grammar tests of `shell.spec`, `start.spec` and `grammar.spec` use the new fields. `conversions.test` reads the grammar through `grammarOf`, because rows no longer have spaces between symbols of one character. `text.test` no longer expects a line without an arrow to be kept: it is reported before.
- Found: the test of 60 grammars took 16 s, because left recursion runs to the limit of 50,000 configurations. It now uses a limit of 2,000; the words without a result were left out before too.
- Deleted (named by the plan): `src/components/grammar/`, `src/components/views/GrammarEditorView.tsx`.
- Changed meaning: in files saved before, a line of a grammar without an arrow was kept as a row with an empty right side. Such a row now means ε. Only unfinished rules are concerned.
- Changed test: "a line without an arrow is still reported after a reload" became "a rule without a variable …", because rows have no arrow to forget.

## Milestone 9: Pumping lemma, settings and help

### Tasks 1 to 3: pumping games, settings, help: done

- Evidence: `game.test.ts` was seen failing before `game.ts` existed. It plays all ten languages with 40 seeds, tries every short word against its explanation and every split for m = 1 to 5 against the cases of the full proof. Browser: `pumping.spec` (AC15, every language in both games), `settings.spec`, `help.spec`. The browser tests were written before the screens but first run after them.
- Evidence: screenshots at 1440 and 820 px compared with `definition-screens-pumping.png`.
- Decision: a "Check" button decides a round; the pumped word is shown for every i before that. Without it, every i on the way to the wanted one would count as an answer.
- Decision: `Game` also holds the family and the language, and a word may have at most 40 letters. A test shows that for such words every split that can be beaten is beaten by some i ≤ 20.
- Decision: the proofs write i as text ("p + 1" for prime numbers), because it depends on the word.
- Decision: the count of files leaves out blank ones, as the start screen does. "Delete all files" deletes those too.
- Decision: the help has a fifth example, for grammars.
- Found: jumping to a section of the help scrolled the header away. Hidden text for screen readers stood outside of the scrolling area; `main` is now its frame. A test failed before the fix.
- Removed with the old view: `validatePartition`, `evaluatePump`, `validateCFPartition`, `evaluateCFPump` and their tests; the computer chooses the split now, so nothing calls them.
- Deleted (named by the plan): `PumpingGameView.tsx`, `SettingsView.tsx`, `HelpView.tsx`.

### Review of Milestone 8: handled

A fresh reviewer found 1 critical, 5 important and 6 minor points, all reproduced. All but one minor are fixed; the tests failed before the fixes.

- **Critical:** SLR(1) took a typed `$` for the end of the input and accepted `a$`. This was live from `7fe1551` until this commit.
- **Important:** a result with a long symbol alone on a right side was read letter by letter when opened as a file (it is written `id ε` now, which already meant one symbol); a typed `ε` was no empty word; the explanation of grammar to PDA named other labels than the drawing if the grammar has a variable Z; large grammars froze the screen (the table is made once for each grammar, names are found faster, CYK keeps two ways for each cell); the used cell of the parse table was covered by the names of the rows.
- **Minor, fixed:** 4,000 nested brackets in an expression; a wrong comment; cut names of variables; a rule written twice counted as a conflict; "cannot be reached" was said without its condition.
- **Minor, left:** a grammar whose first row is `aA → b` starts with the first variable that stands alone. Such a grammar has no other start symbol to offer.

## Milestone 8: done

CI of `7fe1551`: success. Milestone 7 is done as well (CI of `004d1c0`: success).

### Review of Milestone 9: handled

A fresh reviewer checked the languages, proofs and results against own implementations and found no mistake in them. 4 important and 9 minor points; all are fixed, each important one with a test that failed before.

- **Important:** on narrow screens the panel stayed open over the game after choosing a language; after "Delete all files" the browser's Back showed the last drawing as saved; typing over i gave 12 instead of 2; the help named new lines as separators where a field has one line.
- **Minor:** wrong values of i are refused with a message, focus is kept where buttons switch themselves off, a refused word is read aloud, the proof states the whole lemma, the odd lengths in the proof of ww, small exponents, texts of the shortcut list and of the JFLAP section, the title in the header.
- The test for i ≤ 20 covers words of up to four blocks too. A test in `run.spec` typed before the opened file was there; it waits now.

## Milestone 10: Exports and finish

### Tasks 1 and 2: SVG, PNG and LaTeX: done

- Evidence: `svg.test.ts`, `tikz.test.ts`, `export.spec.ts` (AC16: both themes, a name like `a<b&c`, a drawing that is too large for a PNG at full size, copy and save of the LaTeX text). The unit tests were written before the code but first run with it. Pictures of the examples were looked at.
- Decision: labels without `+n` break after eight symbols. Notes are exported too, also to LaTeX.
- Decision: bends in TikZ have the angle that gives the height of the curve on screen.
- Not checked: no TeX is installed here, so the LaTeX text was never compiled.
- Removed: `imageExporter.ts`, `TikZExporter.ts`, `ExportLatexModal.tsx` with `fileOps.test.ts` and `tikzExporter.test.ts`; `svg.test.ts` and `tikz.test.ts` cover their cases.

### Milestone 9: done

Commits `7d0a245` and `d2968c8` (review findings); CI of `7d0a245` succeeded and deployed.

### Task 5, step 1 and 2: old code removed

- Deleted: the old store, the transducer adapter and engines, their test files, and from
  `src/core/PDA.ts` the simulation and the label parser. `openConverted` had no caller left.
  Lint now allows no warnings (96 were left; the return types were written out).
- The commit message lists the deleted test cases and what covers them.
- Tests that used the old engines as a yardstick (`transducerConversions`, `cfgPdaConversions`)
  now run the converted machines on the engine the app uses.
- **Deviation:** `src/core/validation.ts` and its test stay. `src/core/trapStateGenerator.ts`
  imports it, and that file is not named by the plan and was there before this project. The app
  uses neither (it uses `conversions/complete.ts` and `model/diagnose.ts`); only unit tests do.
  Both can go when the user agrees.

### Task 3 Accessibility: done; AC21 (Task 5, step 3): done

- `e2e/screens.ts` lists 31 states of the screens. `e2e/accessibility.spec.ts` checks each in light
  and dark with axe 4.14 (WCAG 2.1 A and AA). The tests found, and these are fixed: the grey link
  to React Flow (contrast, 10 px), Moore states, the current step and examples whose spoken name
  left out visible text, key hints of 13 px, subscripts of 10.8 px.
- Windows keep the focus inside, close with Escape and give the focus back; 720 x 450 works;
  nothing moves with reduced motion.
- `e2e/controls.spec.ts` (AC21) clicks every control of 24 screens. It found that during a run the
  states, transitions and notes were still announced as buttons, although a click did nothing. They are
  pictures now. The header says which page is open (`aria-current`).
- Decision: controls that are off need a reason. Menus show it as text; for buttons such as
  "Next step" at the end of a run the test names it in a table.
- axe finds about a third of the possible problems. No screen reader was used.
- Left as they are: arrow-key moves in a row are one undo step; Ctrl+S does not save a label that
  is still being typed; "Show it" does not move the view; after some deletions the focus starts again
  at the top.

### Task 4 Speed and size: done

- AC20: with 200 states and 400 transitions the 95th percentile frame is 16.7 ms on this Mac (limit
  50 ms, 167 ms before the project). The test runs alone after all others and is skipped on CI.
- The start screen loads 317 kB of scripts instead of 681 kB (limit 420 kB, tested). The other screens
  are loaded on demand, and all of them in the background once the first one is complete.
- A screen whose script cannot be fetched says so and offers "Load again" (seen failing first).
- AC19 now opens every kind of screen without a connection.
- Loading on demand broke five browser tests. One was a real fault, fixed: the last screen stayed
  hidden in the page while the next one loaded, and kept the focus. The others counted before the
  screen was there; they wait now, their expectations are the same.

### Task 6 Documents: done

- `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` and `docs/USER_GUIDE.md` are new. A script checked that
  every link, path and npm command in them exists.
- Deleted as planned: `AGENT_INSTRUCTIONS.md`, `docs/PLAN.md`, `docs/ROADMAP_AND_PROMPTS.md`,
  `docs/JFLAP_GAP_ANALYSIS.md`, and the empty `src/components/`.
- Correction to the spec: PT Sans is under the ParaType Free Font License.

### Task 7 Acceptance run: done

- Every one of AC01 to AC21 has a browser test.
- Screenshots of the 31 screen states, light and dark, at 1440 × 900 and 768 × 1024 (the file menu and
  the regular expression only at 1440): nothing covered, clipped or unreadable, and they match the
  mockups. They showed one fault, fixed with a test: screens already loaded still showed "Loading…"
  for 300 ms.
- `GITHUB_ACTIONS=true npm run test:e2e` before the review: 298 passed.

### Review of milestone 10

A fresh reviewer found one critical and five important faults. All fixed, each with a test seen failing:

- Critical: the first PNG after the page was opened lost every text with a sign that STIX Two Text lacks,
  such as □ in Turing machines, without a word. It was live since `d2968c8`.
- At 200 % zoom on a 1280 px screen conversions could not be read. The window scrolls now.
- If the script of the conversions was lost, the working editor disappeared. The error now shows in a
  window, and only when a conversion is opened. A lost stylesheet offers "Load again" too.
- Labels of pushdown automata and Turing machines ran together for screen readers. AC18 now also covers
  a pushdown automaton, two tapes and unusual names.

Minor ones, also fixed: Chinese, Japanese and Korean text was cut in pictures; "Stop and edit" gave the
focus to Undo or Redo; Copy in the LaTeX window did nothing without https; AC21 could not notice a dead
menu item (it does now, and presses the menus Convert, Check and Help as well); a sentence in `AGENTS.md`.

Changed expectation: a name of five emoji now stands below the circle, because it is wider than it.

Not fixed: a name of many W or M may be cut a little in pictures; AC20 is not measured on GitHub.

A run under `/TuringCanvas/` after these fixes failed once in `AC14 LL(1)` (316 passed). The test pressed
"Skip to result" while the table still belonged to the input before; no fault for a person. The table is
now `aria-busy` meanwhile, and the test waits for that.

The run of `3de0c0f` on GitHub failed in the browser tests, so it was not published. Locally all 318
passed. Its log needs a sign-in; the likely cause is the test that presses every control of an open
drawing: 71 s of its 90 s even here, since it also waits for saving. It is now shared by four tests (21 s
at most) that press the same controls; the limit is unchanged. Failures on GitHub now show next to the run.

Confirmed with the log: that test ran out of time at its 33rd control; nothing else failed. `290ab72` passed
on GitHub and was published.

### Live page

80 browser tests against https://csabisoos.github.io/TuringCanvas/ in a window of 1280 px: 79 passed. One
found a real fault: at that width a notice lay over the open menu File, so after "Save as JFLAP" the item
Open could not be clicked until the notice was closed. Menus now lie above notices (tested at five widths;
only 1280 px had failed). After `9f5a7d4` was published, 130 tests passed on the live page.

## Milestone 10: done

`9f5a7d4`: lint, types, build, 906 unit and 338 browser tests pass here, and the same checks on GitHub.
AC01 to AC21 pass in the production build. Nothing is blocked. Still open, for the owner:

- The branch `develop` on GitHub is unchanged at `63d20c9`.
- Never checked: compiling the LaTeX, opening exports in JFLAP itself, touch devices, screen readers,
  Firefox.

After the end the owner agreed to delete `src/core/validation.ts` and `src/core/trapStateGenerator.ts` with
their tests. The test with 100 random incomplete DFAs now runs on `conversions/complete.ts`, which the app uses.
