# TuringCanvas revival: design

Date: 2026-12-31. Status: scope, visual direction, architecture and design approved by the owner on 2026-12-31.
Known defects: `docs/revival/AUDIT.md` (ids such as B7 or G13 refer to it). Mockups: `docs/revival/design/`.

## 1. Goal

A student opens TuringCanvas in a browser, draws the machine from their homework, runs it, converts it and hands it in, without installing JFLAP. A teacher shows the same thing on a projector. What the app says must be true, what the user draws must not be lost, and everything the app offers must be reachable and work.

Audience: university students and teachers of formal languages. One person at a time, no backend, no accounts, works offline. Interface language: English.

**Definition of done:** a feature exists when a browser test completes it through the real interface, starting from the start screen, with no uncaught error. The project once had 299 passing unit tests and an editor that crashed on open.

## 2. Release scope

In scope:

| Area | Included |
| --- | --- |
| Finite automata | DFA, NFA, ε-NFA; run, step, test many, computation tree; NFA → DFA, minimise, automaton → regular expression, compare two automata, complete a DFA |
| Regular expressions | parse, test words, expression → ε-NFA |
| Pushdown automata | nondeterministic runs with stack; acceptance by final state, empty stack or both; PDA → CFG |
| Turing machines | 1 to 5 tapes, nondeterministic allowed |
| Transducers | Mealy, Moore, and conversion both ways |
| Grammars | Chomsky type; remove ε-rules, unit rules and useless symbols; CNF; CYK, LL(1), SLR(1) with tables, steps and parse tree; CFG → PDA; **new:** regular grammar ↔ finite automaton |
| Pumping lemma | regular and context-free games |
| Files | autosave in the browser, `.json` (own format), `.jff` import and export, SVG, PNG and LaTeX (TikZ) export |
| Everything | new design, light and dark theme (light is the default), presentation view, desktop and tablet; usable on a phone |

Not in scope (say so in the README, do not leave stubs): L-systems (removed; the code stays in Git history), GNF, LR(1), building-block Turing machines, brute-force parser, bottom-up CFG → PDA, accounts, sharing, telemetry, translations.

## 3. Approaches considered

1. **Rescue: keep the algorithms, rebuild model, stores and UI (chosen).** Random comparison showed most of `src/core/` to be sound. Trade-off: a temporary facade keeps the old UI alive while the new one is built.
2. **Rewrite from scratch.** Cleaner, but throws away verified algorithms and has nothing to show until late in the night.
3. **Patch in place.** Fastest first result, but the free-text transitions and the guessed machine kind cause most of the wrong results and would remain.

## 4. Architecture

### 4.1 Modules

```
src/types/            shared types (document.ts, sim types live in core/sim/types.ts)
src/core/             pure TypeScript: no React, no store, no DOM
  model/              labels.ts edit.ts diagnose.ts adapters.ts notation.ts edgeGeometry.ts
  sim/                engine.ts and one file per machine family
  conversions/ grammar/ regex/ pumping/ layout/ (existing algorithms)
  io/                 json.ts jff.ts svg.ts tikz.ts  (may use DOMParser, nothing else of the DOM)
src/examples/         example documents
src/platform/         download, file picking, PNG rasterising, clipboard
src/store/            documentStore.ts sessionStore.ts settingsStore.ts library.ts
src/ui/               theme/ components/ shell/ canvas/ editor/ conversions/ grammar/ regex/ pumping/ settings/ help/
e2e/                  Playwright tests and page objects
tests/fixtures/       sample files
```

Rules, enforced by ESLint (`no-restricted-imports`, `no-restricted-globals`) from Milestone 3 on:

- `src/core`, `src/types` and `src/examples` import nothing from `react`, `zustand`, `@xyflow/react`, `src/store`, `src/ui`, `src/platform`; they do not use `window`, `document`, `localStorage`.
- `src/store` does not import `src/ui`.
- `src/ui` may call pure functions from `src/core`. This replaces the old rule in `AGENTS.md` ("components never import core"), which 18 files broke and which gained nothing.
- Only `src/platform` and `src/store/library.ts`, `src/store/settingsStore.ts` touch browser storage, files or downloads.

`src/components/` is the old UI. No new file goes there. It is deleted piece by piece and is gone after Milestone 10.

### 4.2 Document model: `src/types/document.ts`

```ts
export type GraphKind = 'fa' | 'pda' | 'tm' | 'mealy' | 'moore';
export type DocumentKind = GraphKind | 'grammar' | 'regex';
export type Move = 'L' | 'R' | 'S';

export interface DocState { id: string; name: string; x: number; y: number; initial: boolean; accepting: boolean; output?: string }
export interface FaLabel { read: string }                                   // '' is ε
export interface PdaLabel { read: string; pop: string[]; push: string[] }    // [] is ε; index 0 is the top of the stack
export interface TmLabel { read: string[]; write: string[]; move: Move[] }   // one entry per tape; blank is '□'
export interface MealyLabel { read: string; write: string }                  // write '' is ε
export interface MooreLabel { read: string }                                 // one letter, never ε
export interface LabelByKind { fa: FaLabel; pda: PdaLabel; tm: TmLabel; mealy: MealyLabel; moore: MooreLabel }
export type AnyLabel = LabelByKind[GraphKind];
export interface DocTransition<L = AnyLabel> { id: string; from: string; to: string; labels: L[] }
export interface DocNote { id: string; x: number; y: number; text: string }
export interface DocTest { id: string; input: string; expected: 'accept' | 'reject' | null }

interface DocBase { id: string; name: string }
interface GraphBase<K extends GraphKind> extends DocBase { kind: K; states: DocState[]; transitions: DocTransition<LabelByKind[K]>[]; notes: DocNote[]; tests: DocTest[] }
export type FaDocument = GraphBase<'fa'>;
export interface PdaDocument extends GraphBase<'pda'> { acceptance: AcceptanceCriteria }   // from src/types/pda.ts, default 'finalState'
export interface TmDocument extends GraphBase<'tm'> { tapes: number }                      // 1..5
export type MealyDocument = GraphBase<'mealy'>;
export type MooreDocument = GraphBase<'moore'>;
export type GraphDocument = FaDocument | PdaDocument | TmDocument | MealyDocument | MooreDocument;
export interface GrammarRule { id: string; left: string; right: string }                   // right is text, alternatives split by |
export interface GrammarDocument extends DocBase { kind: 'grammar'; rules: GrammarRule[] } // start symbol: left side of the first rule
export interface RegexDocument extends DocBase { kind: 'regex'; expression: string; tests: DocTest[] }
export type TcDocument = GraphDocument | GrammarDocument | RegexDocument;
```

Invariants, kept by every function in `core/model/edit.ts` and checked when a file is read: at most one transition object per ordered pair (`from`, `to`), with one or more labels and no duplicate label; every transition end exists; at most one initial state; `output` exists only in Moore documents, where a missing value means the student has not set it yet and `''` is ε; TM label arrays have length `tapes`.

ε has one representation inside the app: the empty string or empty array. The letter ε appears only in text shown to or typed by the user. `ε`, `λ` and an empty field all mean ε on input.

### 4.3 Label text: `src/core/model/labels.ts`

| Kind | One label | Several labels in one field |
| --- | --- | --- |
| FA, Moore | `a` | commas or new lines: `0, 1` |
| PDA | `a, Z; aZ` (read, pop; push) | new lines or ` \| ` |
| TM, one tape | `0; 1, R` (read; write, move) | new lines or ` \| ` |
| TM, k tapes | `a, □; a, a, R, R` (k reads; k writes, k moves) | new lines or ` \| ` |
| Mealy | `0/1` | commas or new lines |

In pop and push every letter is a stack symbol (`aZ` is a on top of Z). A symbol with several letters stands in angle brackets: `<T_a><C_1>`. A comma, semicolon, slash or bar cannot be a symbol; the parser says so.

Invalid text never enters the document. The label field stays open and shows what is wrong. Labels that cannot be read while opening an old file become a note next to the transition (`q0 → q1: "ε"`), and a notice says how many.

### 4.4 Simulation: `src/core/sim/`

One lazy, breadth-first engine for all five graph kinds. It serves stepping, run and batch; the UI never decides acceptance.

```ts
export type Outcome = 'accepted' | 'rejected' | 'limit';
export interface TapeCell { index: number; symbol: string }
export interface TapeView { cells: TapeCell[]; head: number }              // cells: written area plus 3 blanks on both sides, at most 41 cells around the head
export interface Configuration { id: number; parentId: number | null; transitionId: string | null; stateId: string; position: number; stack?: string[]; tapes?: TapeView[]; output?: string }
export interface SimStep { index: number; configurations: Configuration[]; outcome: Outcome | null; reason: string | null }
export interface Simulation {
  readonly input: string;
  steps(): readonly SimStep[];          // computed so far, always at least step 0
  next(): SimStep | null;               // computes one more step; null when an outcome exists
  outcome(): Outcome | null;
  extend(extraSteps: number): void;     // after 'limit': clears the outcome and raises the limit
}
export function createSimulation(doc: GraphDocument, input: string, options?: { maxSteps?: number; maxConfigurations?: number }): Simulation;
export interface RunResult { outcome: Outcome; reason: string; steps: number; output?: string; tape?: string; path: Configuration[] }
export function runToEnd(sim: Simulation): RunResult;
export function runBatch(doc: GraphDocument, inputs: string[]): RunResult[];
export function pathTo(sim: Simulation, configurationId: number): Configuration[];
```

- One step applies one transition (ε-moves included) in every live branch. A configuration already seen in the run is not explored again, so ε-loops end.
- Finite automaton: accepted when the whole input is read in an accepting state.
- PDA: the whole input is read and the document's acceptance criterion holds.
- TM: **accepted on entering an accepting state**, whatever is on the tape. This is the textbook convention. Rejected when no branch can move, or when every branch only repeats earlier configurations.
- Mealy, Moore: `accepted` means the input was read to the end; the UI calls this "Finished" and shows the output. `rejected` means there was no transition for the next letter; the output so far stays visible.
- Rejected means every branch was explored. `limit` means the engine stopped early. Default `maxSteps`: FA, Mealy, Moore `(input.length + 1) * (states + 1)`, so never reached; PDA and TM `1000 + 10 * input.length`. `maxConfigurations`: 50,000 in total. "Run 10,000 more steps" calls `extend(10_000)`, which also adds 50,000 configurations.
- Stacks and tapes are immutable linked cells, interned per run, so a configuration's identity key has constant size and long runs stay cheap.
- `reason` is a complete English sentence for the user, using state names.

`diagnose(doc): Diagnostic[]` in `core/model/diagnose.ts` lists problems that prevent a run (no state, no or several initial states, two transitions for the same letter in a transducer, a Moore state without output) and facts for the definition panel (deterministic, missing transitions, unreachable states).

### 4.5 Stores

- `documentStore`: `{ doc, fileId, past, future }`. Every change goes through `edit(recipe, options)`, where `recipe` is a pure function from `core/model/edit.ts`. Undo covers everything in the document: states, transitions, notes, tests, settings, layout, applied conversions. Limit 100 entries. Dragging becomes one entry on drop; typing in one field becomes one entry.
- `sessionStore`: route, tool, selection, current run (`Simulation` plus displayed index and selected configuration), open dialog, notice. Never saved.
- `settingsStore`: `theme: 'light' | 'dark' | 'system'`, `showGrid: boolean`, `playbackMs: number`. Nothing else: every other old setting had no effect.
- `library`: files in `localStorage`, one key per file (`turingcanvas-file:<id>`) plus an index (`turingcanvas-files`). Autosave 500 ms after a change and at once on `pagehide`. If storage is full or refused, a visible notice says the file is not saved and offers Save a copy. The old `turingcanvas_recent_files` list is imported once.

Two tabs with the same file: the last save wins; before saving, if the stored version is newer than the one loaded, the app saves its own version as a new file named "<name> (copy)" and says so.

### 4.6 Files

**JSON, version 2:** `{ "format": "turingcanvas", "version": 2, "document": TcDocument }`. Extension `.json`. Reading validates every field and returns errors with a path; nothing changes when a file is refused. Files with a higher version are refused with "made with a newer TuringCanvas".

**Old JSON:** `{ nodes, edges, annotations? }` without a kind. The kind is derived when exactly one kind fits all labels; otherwise a dialog asks, listing the kinds that fit. This includes a drawing without transitions.

**JFLAP `.jff`:** `parseJff` and `serializeJff` for `fa`, `pda`, `turing` (1 to 5 tapes), `mealy`, `moore`, `grammar`, `re`. Verified against real JFLAP 7.1 files (OpenDSA, `tests/fixtures/jflap/opendsa/`): empty element means ε for FA and PDA and blank for TM; Z is the bottom of the stack; the `<automaton>` wrapper is optional on input. **Unverified**, written from memory and marked so in the fixtures: the elements for Mealy, Moore, multi-tape machines and grammars. JFLAP files cannot store notes, tests, or the PDA acceptance criterion; export says so when it matters.

### 4.7 Routes

Hash routes, so reload and the browser's Back button work on GitHub Pages without server rules: `#/`, `#/file/<id>`, `#/pumping/regular`, `#/pumping/context-free`, `#/settings`, `#/help`. An unknown route or missing file goes to `#/` with a notice.

### 4.8 Dependencies

No new runtime dependency. New development dependencies: `@types/node` (the type-check needs it), `@axe-core/playwright` (accessibility checks). Fonts are files in the repository.

## 5. Visual design

Direction **Definition** (chosen by the owner), plus the tape-head marker from direction B and the presentation view from direction C. Look at `docs/revival/design/definition-screens.html` (all screens), `direction-a-definition.html` (start, edit, run) and the PNGs in `docs/revival/design/screenshots/`. Where a mockup and this text differ, this text wins.

**Idea:** the drawing and its formal definition are one thing seen twice. The left panel ("the margin") writes M = (Q, Σ, δ, q₀, F) and the transition table while the user draws. During a run it writes the computation: (q₁, bb, aaZ) ⊢ (q₁, b, aZ). Selecting a transition marks its table cell and the other way round. Everything else stays quiet.

### 5.1 Tokens

Defined once, in `src/ui/theme/tokens.css`, as CSS variables on `:root` and `:root[data-theme="dark"]`, and exposed to Tailwind with `@theme inline`. Components use only these names, never raw colours.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `ink` | `#16202B` | `#E9EFF2` | text, diagram lines |
| `soft` | `#51606E` | `#A9B7C0` | secondary text |
| `line` | `#C3CDD5` | `#3B4953` | dividers (decorative) |
| `edge` | `#6B7985` | `#81919C` | borders of controls |
| `margin` | `#EAF0F3` | `#1D272F` | left panel |
| `paper` | `#FFFFFF` | `#131B21` | canvas, dialogs, fields |
| `spot` | `#00616B` | `#74CBD2` | primary action, selection, active state |
| `on-spot` | `#FFFFFF` | `#06262A` | text on `spot` |
| `wash` | `#D3E8EA` | `#1F4247` | hover on margin and menus |
| `ok` / `ok-wash` | `#1E6B34` / `#E0F0E4` | `#86D39A` / `#1B3724` | accepted |
| `no` / `no-wash` | `#A3221F` / `#F9E4E2` | `#F3A09A` / `#46211F` | rejected, errors |
| `warn` / `warn-wash` | `#7A4B00` / `#FBEBCF` | `#F0C070` / `#40300F` | limit reached, differences |

Measured contrast: every text pair used is at least 5.5:1 in both themes, control borders at least 3.9:1.

- **Type.** STIX Two Text (with STIX Two Math for symbols) for headings, notation, state names, labels and typed inputs; PT Sans for controls and prose. Scale in px: 14, 15, 16 (body), 20 (notation), 24 (panel title), 38 (screen title). Nothing below 14 px. Sentence case everywhere. Files: `docs/revival/design/fonts/*.woff` are copied to `src/ui/theme/fonts/`. STIX Two is under the SIL Open Font License 1.1, PT Sans under the ParaType Free Font License; both texts go next to the fonts.
- **Space.** 4 px base: 4, 8, 12, 16, 24, 28, 40. Panel padding 28.
- **Shape.** Radius 4 for controls, 6 for floating toolbars and popovers, 8 for dialogs, 0 for panels. One shadow, only for popovers and dialogs: `0 6px 20px rgb(22 32 43 / .13)`.
- **Motion.** 120 ms ease-out for opening and state changes that answer an action; none otherwise. With `prefers-reduced-motion: reduce` all durations are 0. Playback speed is a setting, not an animation.
- **Icons.** The 20 × 20, 1.75 px stroke set in `docs/revival/design/shared.js` (`ICONS`), drawn for this project. No emoji, no icon font.

### 5.2 Diagram notation

- State: circle, radius 32, line 1.75. Accepting: second circle 5 px inside. Initial: arrow from the left, 46 px outside.
- Names like `q12` are shown as italic q with subscript 12. A name longer than 5 characters goes below the circle, cut with … after 18 characters; the full name is in the tooltip and accessible name.
- Transition: straight line with a filled arrowhead. If the opposite transition exists, both bend outward by 26 px. Self-loop above the state. Several transitions between the same states are one arrow with several labels.
- Labels never touch their line: distance 20 px plus half the label width projected on the normal (see `draw` in `shared.js`). FA, Moore and Mealy labels in one line; after 4 labels `+n` and the rest in the tooltip. PDA and TM labels one per line, all shown.
- Moore state: name above a divider, output below it.
- **Selected:** `spot` line, 3.5 px, bold label; states get a dashed ring outside. **Active in a run:** filled with `spot`, name in `on-spot`; an accepting active state keeps its inner circle in `on-spot`. **Next transition:** line 3.5 px and bold label. All are visible without colour.
- Tape: cells in a row, the head is a filled cell with a triangle below. Read input letters are struck through. Stack: vertical cells, top filled.
- Exports always use the light theme.

### 5.3 Layout

| Width | Rule |
| --- | --- |
| ≥ 1100 px | header 56 px; margin 376 px; canvas fills the rest; tools and zoom float over the canvas; run bar at the bottom of the canvas |
| 700 to 1099 px | margin becomes a panel that slides over from the left, opened by "Definition" (during a run: "Computation"); File, Convert, Check, Help move into one Menu |
| < 700 px | as above, tool buttons show icons only (with accessible names), run bar wraps, dialogs fill the screen |

No horizontal page scrolling at 375 px or more. Controls are 40 px high, 44 px when `pointer: coarse`. Long tables and long computations scroll inside the margin; the table shows 8 rows and then "Show all n rows". The canvas never gets a focus trap.

### 5.4 Components (`src/ui/components/`)

| Component | Variants and states |
| --- | --- |
| `Button` | `primary`, `outline`, `plain`, `tool`; default, hover (`wash`, or 10 % darker `spot`), focus (3 px `spot` outline, offset 2), pressed (`tool`: `ink` background, `aria-pressed`), disabled (60 % opacity, `disabled`). Icon-only buttons require `label` |
| `Field` | text, textarea, select, number; default, focus, invalid (2 px `no` border, message below, `aria-invalid`, `aria-describedby`), disabled |
| `Menu` | button with `aria-haspopup="menu"`; arrow keys, Home, End, Escape, focus returns; disabled items keep a reason in small text |
| `Dialog` | native `<dialog>` with `showModal()`: focus trap, Escape, focus return, `aria-labelledby`; sizes `small` 480, `medium` 760, `large` 1320 px, max 100 % minus 32 px |
| `Tabs` | `role="tablist"`, arrow keys |
| `Notice` | `info`, `error`, `success`; below the header, centred; `role="status"` or `role="alert"`; stays until dismissed, except success (6 s, paused on hover or focus) |
| `ResultBar` | accepted, rejected, limit, finished: icon, word, sentence, optional action; `role="status"` |
| `Tape`, `Stack` | text alternative as `role="img"` label |
| `StepList` | ordered list of configurations, current one `aria-current="step"` |
| `DefinitionPanel`, `TransitionTable` | empty, normal, long; cells are buttons that select the transition |
| `StaticGraph` | read-only diagram for dialogs and previews |

### 5.5 Screens and their states

| Screen | Content | States to build |
| --- | --- | --- |
| Start | recent files left; nested language classes right, each link creates a file; "Machines with output" outside the classes | no recent files ("Your files will appear here."), storage refused, file dragged over the page |
| Editor | as in the mockup | empty canvas (invitation with "Add a state" and "Open an example"), editing, selection, label popover valid and invalid, many states |
| Run | computation or branches in the margin; tape, controls | running, several branches, accepted, rejected, limit, finished, cannot start (sentence naming the problem, with "Show it") |
| Test many | table with expected and actual | empty, mixed results, limit |
| Conversion dialogs | source left, result right, explanation, Back / Next step / Finish all steps / Open result as new file | first step, middle, done, not possible (reason) |
| Regular expression | expression, words, ε-NFA preview | empty, invalid (position marked), valid |
| Grammar | tabs Rules, Simplify, Parse, Convert | empty, line with error, conflict, parsing, accepted, rejected, limit |
| Pumping lemma | quantifier list left, word split right | choose word, invalid word, split, contradiction, no contradiction, full proof |
| Settings, Help | theme, grid, playback speed, delete all files; guide and shortcuts | |

On narrow screens the start screen shows the same classes as a nested list instead of ovals.

### 5.6 Words

Plain verbs, sentence case, the same name for an action everywhere. Errors say what happened and what to do, and never apologise. Terms: state, transition, input, stack, tape, accepting state, initial state, rule (grammar), word (language contexts). Fixed strings used by tests: "Accepted", "Rejected", "No result yet", "Finished", "Saved in this browser", "Not saved", "Step through", "Run", "Test many", "Next step", "Back", "Start", "Play", "Pause", "Skip to result", "Stop and edit", "Open result as new file".

### 5.7 Accessibility: WCAG 2.1 AA

- Everything works from the keyboard. The canvas: Tab reaches each state, then each transition, in creation order; Enter opens the name or label field; arrow keys move a selected state by 10 px; `T` on a focused state starts a transition, then Tab or arrow keys choose the target and Enter confirms, Escape cancels; Delete removes.
- Global keys: V, S, T, N tools; Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, Ctrl/Cmd+Y; Ctrl/Cmd+S saves a copy; in a run Left, Right and Space. Single-letter keys act only when focus is not in a field. No other shortcuts.
- States and transitions have accessible names: "q0, initial, accepting", "Transition q0 to q1 on 0, 1". Step changes are announced in a polite live region: the configuration, then the outcome.
- Focus is always visible. Page language, landmarks and one `h1` per screen. Zoom to 200 % loses nothing. axe reports no serious or critical issue on any screen in either theme.

## 6. Main user flows

1. **Homework:** Start → Finite automaton → draw states and transitions → type input → Step through → Accepted, with the reason → Save as `.jff`.
2. **Return:** reload or come back tomorrow → the file is in Recent and opens as it was.
3. **From JFLAP:** open a `.jff` PDA → Run → result → Test many with expected results.
4. **Conversion:** draw an NFA → Convert → NFA to DFA → step or finish → Open result as new file → Minimise → Compare with the original → "Same language".
5. **Expression:** type `(a|b)*abb` → test words → Open in editor.
6. **Grammar:** type rules → see type and problems → Parse with LL(1) → conflict explained → SLR(1) → parse tree → Convert to PDA → open.
7. **Lecture:** open an example → Presentation view → Next step with the arrow key.
8. **Offline:** open once, disconnect, reload, work.

## 7. Acceptance criteria

Each has a Playwright test named after its number (`AC01 …`), runs against the production build, starts on the start screen and fails on `pageerror`, `console.error` or an unhandled rejection.

| # | Criterion |
| --- | --- |
| AC01 | From an empty start screen a student draws the DFA for binary multiples of 3 with the mouse; `110` is Accepted, `101` is Rejected, and the reason names the state |
| AC02 | While drawing, the margin shows Q, Σ, F and a transition table that match the drawing; clicking a table cell selects the transition |
| AC03 | After every kind of edit (add, move, rename, mark, connect, relabel, delete, note, layout) Undo restores the previous drawing and Redo brings the edit back |
| AC04 | After a reload the drawing, name, kind, notes and tests are unchanged |
| AC05 | Each of the nine OpenDSA `.jff` files opens; the machine gives the expected result for its test words; exporting and opening it again gives the same results |
| AC06 | An old-format JSON file opens as the right kind; an ambiguous one asks for the kind; a broken file shows a message and leaves the current drawing unchanged |
| AC07 | A nondeterministic PDA (`a, Z; Z` stuck on `aab`) is Rejected; aⁿbⁿ accepts 200 letters; acceptance by empty stack can be chosen and changes the result |
| AC08 | Binary increment turns `1011` into `1100`; a two-tape copy machine works; a machine that never stops reports "No result yet" and can go on |
| AC09 | A Mealy and a Moore machine can be stepped to "Finished" and show their output |
| AC10 | Test many gives the same outcomes as single runs for FA, PDA and TM, and marks differences from what was expected |
| AC11 | NFA → DFA, minimise, automaton → expression and complete DFA each open a result which Compare calls the same language as the source |
| AC12 | `(a\|b)*abb` gives an NFA that accepts and rejects the right words; an unbalanced expression shows where the problem is |
| AC13 | Mealy → Moore → Mealy, PDA → CFG, CFG → PDA and regular grammar ↔ FA each work from the user's own file and open as a new file |
| AC14 | A grammar can be typed, classified, simplified step by step and parsed with CYK, LL(1) and SLR(1); a conflict is reported as a conflict, not as a rejection |
| AC15 | Both pumping games can be played to a correct end for every listed language, and one lucky split is never called a proof |
| AC16 | SVG and PNG exports open as valid images with the notation above, also for names like `a<b&c`; the TikZ text has unique node names and escaped characters |
| AC17 | All flows work at 1440 × 900, 1024 × 768 and 768 × 1024 without covered controls or page-wide horizontal scrolling; flow 1 also works at 390 × 844 |
| AC18 | Flow 1 can be completed with the keyboard only; axe finds no serious or critical issue on any screen, light and dark |
| AC19 | After one visit the app reloads and works offline |
| AC20 | Dragging a state in a 200-state, 400-transition document keeps the 95th percentile frame time at or below 50 ms on the machine that measured 167 ms before |
| AC21 | Every menu item, button and link on every screen does something; no placeholder and no setting without effect exists |

Not checkable here and therefore not claimed: opening exports in the original JFLAP, screen reader behaviour beyond names and roles, real touch hardware, the live GitHub Pages deployment.
