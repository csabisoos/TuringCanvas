# Milestone 6: Editor and Simulation for Every Machine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One editor in the approved design draws, explains and runs all five machine kinds, with mouse, touch and keyboard, from phone to projector.

**Architecture:** New components in `src/ui/canvas/` and `src/ui/editor/` read `documentStore` and `sessionStore` directly. React Flow handles viewport, dragging and selection; connecting states is our own pointer code, so mouse, touch, click-click and keyboard share one path. The old editor stays in place until Task 7 switches over, so each commit works.

**Tech Stack:** React 19, React Flow 12, Zustand 5, Tailwind 4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-31-revival-design.md`. Findings such as G13 are in `docs/revival/AUDIT.md`.

## Global Constraints

- Work on local branch `revival`. Never push; every push to `main` deploys.
- No new runtime dependency. Development dependencies: only those a task names.
- `src/core` never imports React, stores, UI or DOM globals (`DOMParser` in `src/core/io` is the only exception).
- Strict TypeScript: no `any`, no `@ts-ignore`, no new lint suppressions. Tailwind classes only, except `src/ui/theme/*.css`.
- Interface text is English, sentence case. States are named by their name, never by their id.
- Every browser test imports `test` and `expect` from `e2e/fixtures.ts`, starts on the start screen, uses only the real interface, and fails on any page error.
- Full check: `npm run check` (format, lint, type-check, unit tests, build, browser tests). Run it before each milestone is called done.
- Commit messages end with the co-author line your harness gives you.

## Review Focus

- Typing a letter shortcut (`s`, `t`, `v`, `n`) inside any field must not switch tools (Task 4).
- Pressing Escape, or clicking elsewhere, with an invalid label: the old label stays and nothing is half saved (Task 3).
- Deleting the state from which a transition is being drawn (Task 2).
- Playing at full speed into a step limit, then switching the browser tab (Task 5).
- 60 nondeterministic branches: the margin scrolls and says how many there are (Task 5).

Mockups: `direction-a-definition.html` (`#edit`, `#run`) and `definition-screens.html` (`empty`, `accepted`, `rejected`, `limit`, `error`, `long`, `test-many`, `tm-run`, `presentation`, `edit-dark`, `tablet`, `phone`).

---

### Task 1: Diagram components

Findings: G2, G3, G4, G11.

**Files:** Create `src/ui/canvas/StateShape.tsx`, `src/ui/canvas/TransitionShape.tsx`, `src/ui/canvas/StaticGraph.tsx`, `src/core/model/notation.ts`, `src/core/model/__tests__/notation.test.ts`, `src/ui/canvas/__tests__/shapes.test.tsx`

**Interfaces:**

```ts
// core/model/notation.ts, also used by the export in Milestone 10
export const STATE_RADIUS = 32; export const BEND = 26; export const LINE_HEIGHT = 22; export const ARROW = 11;
export function nameParts(name: string): { base: string; index: string | null };                       // 'q12' → 'q', '12'
export function placeName(name: string): { text: string; below: boolean };                              // more than 5 characters: below, cut after 18 with …
export function labelLines(kind: GraphKind, labels: AnyLabel[]): { lines: string[]; hidden: number };   // fa, moore, mealy: one line, 4 labels then +n
export function measureText(text: string): number;                                                      // estimated width in px: 9.5 per character at 21 px
export function transitionLayout(doc: GraphDocument, transition: DocTransition, position: (id: string) => Point): EdgeGeometry & { lines: string[]; hidden: number };
// shapes: plain SVG, used on the canvas, in dialogs and in the export
export type StateMark = 'none' | 'active' | 'next';
export function StateShape(props: { state: DocState; kind: GraphKind; mark?: StateMark; selected?: boolean }): ReactElement;      // centred on 0,0
export function TransitionShape(props: { layout: ReturnType<typeof transitionLayout>; mark?: 'none' | 'next' | 'used'; selected?: boolean }): ReactElement;
export function StaticGraph(props: { doc: GraphDocument; label: string; marks?: ReadonlyMap<string, 'active' | 'next' | 'used'>; selectedIds?: ReadonlySet<string> }): ReactElement;   // role="img", fits its box, minimum scale 0.35, then scrolls
```

- [ ] Tests: `nameParts`, `placeName`, `labelLines` (`0, 1, 2, 3, +7`); an active accepting state renders two circles; a selected state has a dashed ring and an active one has none; `StaticGraph` for every example renders one arrow per transition and its labels do not overlap states (use `transitionLayout` numerically). Fail, implement by spec 5.2, pass. Commit: `feat: textbook notation as SVG components`.

### Task 2: Canvas

Findings: G1, G5, G7, G33, part of C7.

**Files:** Create `src/ui/canvas/Canvas.tsx`, `src/ui/canvas/StateNode.tsx`, `src/ui/canvas/TransitionEdge.tsx`, `src/ui/canvas/NoteNode.tsx`, `src/ui/canvas/connect.ts`, `src/ui/canvas/__tests__/connect.test.ts`; Modify `src/store/sessionStore.ts`

**Interfaces:**

```ts
// sessionStore additions
tool: 'select' | 'state' | 'transition' | 'note'; selection: ReadonlySet<string>; editing: { id: string; field: 'name' | 'label' | 'note' | 'output' } | null;
connecting: { from: string; over: string | null; at: Point } | null; dialog: string | null; presenting: boolean;
export function setTool(tool): void; export function select(ids: Iterable<string>): void; export function startEditing(id, field): void; export function stopEditing(): void;
// connect.ts, pure
export type ConnectEvent = { type: 'down' | 'move' | 'up'; stateId: string | null; at: Point } | { type: 'cancel' };
export function connectStep(current: SessionState['connecting'], event: ConnectEvent): { next: SessionState['connecting']; connect: { from: string; to: string } | null };
export function Canvas(props: { readOnly: boolean }): ReactElement;
```

Connecting: press on a state arms it; release on another state connects; release on the same state without having left it keeps it armed, and the next click on a state (also the same one) connects, so a loop is two clicks or a drag out and back; empty canvas or Escape cancels. A dashed preview line follows the pointer. The new transition opens its label field at once (Task 3); it enters the document only with a valid label. Hit testing: `document.elementFromPoint(...).closest('[data-state-id]')`.

React Flow: `nodesConnectable={false}`, `nodeOrigin={[0.5, 0.5]}`, drag positions in component state, written with one `moveItems` edit on drop; `StateNode`, `TransitionEdge`, `NoteNode` are `memo`; an edge re-renders only when its own ends move. Double-click on the empty canvas adds a state (`zoomOnDoubleClick={false}`); the State tool adds one per click; the Note tool a note. Grid points only if `showGrid`. No minimap. Viewport is kept per file for the session; first opening fits the drawing, at most 100 %. Zoom buttons as in the mockup.

- [ ] Unit tests for `connectStep`: drag, click-click, loop both ways, cancel, press on nothing. Render the canvas on the hidden route `#/file/<id>?editor=new` until Task 7 (only in this milestone; Task 7 removes it) so that browser tests can use it. Commit: `feat: new canvas with one way to connect for mouse and touch`.

### Task 3: Fields on the canvas

Findings: G6, C5, G10 (label side).

**Files:** Create `src/ui/editor/LabelPopover.tsx`, `src/ui/editor/StatePopover.tsx`; Test `e2e/labels.spec.ts`

A click on a transition selects it; a double-click, Enter, or creating it opens the popover: title "Read on q₁ to q₂" (fa, moore), "Read, pop; push on …", "Read; write, move on …", "Input/output on …"; one `Field` with `formatLabels`, hint from `labelHint`, error from `parseLabels`. PDA and TM use a multi-line field: Enter saves, Shift+Enter starts a new line. Enter saves; Escape closes; clicking elsewhere saves if valid, otherwise keeps the old labels. An emptied field for a kind that needs a label shows the error. The popover is inside the window at every size and does not cover its own transition label (below or above it; `edit` in the mockup). Selecting one state shows a bar with Rename, Initial, Accepting (toggle buttons with `aria-pressed`), for Moore Output, and Delete; double-click or Enter renames in the circle, errors from `renameProblem`.

- [ ] Browser tests for each kind: valid label, the exact error for an invalid one, Escape, click elsewhere; `a second transition between the same states adds a label`; rename to an existing name shows the message; Moore output `ε` and empty. Commit: `feat: edit labels and states in place with exact errors`.

### Task 4: Editor frame, definition panel, keyboard

Findings: A2 (final), G8, G10, G32 (graph), Design.

**Files:** Create `src/ui/editor/EditorScreen.tsx`, `src/ui/editor/ToolPalette.tsx`, `src/ui/editor/DefinitionPanel.tsx`, `src/ui/editor/TransitionTable.tsx`, `src/ui/editor/definition.ts`, `src/ui/editor/RunBar.tsx`, `src/ui/editor/EmptyCanvas.tsx`, `src/ui/shell/shortcuts.ts`, `src/ui/editor/__tests__/definition.test.ts`; Test `e2e/definition.spec.ts`, `e2e/keyboard.spec.ts`

**Interfaces:**

```ts
export interface DefinitionRow { symbol: string; value: string }                       // 'Q', '{q0, q1}' …
export interface TableCell { text: string; transitionIds: string[] }
export function definitionRows(doc: GraphDocument): DefinitionRow[];
export function transitionTable(doc: GraphDocument): { columns: string[]; rows: { stateId: string; initial: boolean; accepting: boolean; cells: TableCell[] }[] } | null;   // fa, mealy, moore; pda and tm list the moves instead
export function transitionList(doc: PdaDocument | TmDocument): { text: string; transitionId: string }[];  // 'δ(q0, a, Z) = (q0, aZ)', nondeterministic targets as separate lines
```

Titles and tuples: Finite automaton M = (Q, Σ, δ, q₀, F); Pushdown automaton (Q, Σ, Γ, δ, q₀, Z, F) with a select "Accepts by": Final state, Empty stack, Both; Turing machine (Q, Σ, Γ, δ, q₀, □, F) with a number field "Tapes" 1 to 5 (changing it with existing labels asks "Change to 2 tapes? Every transition gets a blank and S for the new tape." or, for fewer tapes, "… The labels of the last tape are removed."; add `setTapes(doc: TmDocument, tapes: number): TmDocument` to `edit.ts` with tests); Mealy (Q, Σ, Γ, δ, λ, q₀), Moore the same with outputs as a table column. No initial state: `?` in place of its name. Tables over 8 rows show "Show all 12 rows"; more than 8 columns scroll inside the table. Facts: `diagnose`, icon by severity. Check menu: Test many, Complete with a trap state (fa), Compare (Milestone 7); Arrange: Circle, Layers, Spring in a menu next to the zoom buttons.

Keyboard: spec 5.7. A state's element has `tabIndex=0`, `role="button"`, the name from spec 5.7 and `data-state-id`; transitions likewise.

- [ ] **Step 1: Failing tests.** Unit: rows and tables for every example. Browser: `AC02` (draw, compare the table's text, click a cell, the transition is selected); `AC18` first half: flow 1 with the keyboard alone; `letters typed into a field do not change the tool`; undo after every kind of edit (`AC03`); empty canvas shows the invitation and disabled run buttons.
- [ ] **Step 2–4:** Fail, implement, pass; compare screenshots with `direction-a-definition-edit.png`, `definition-screens-empty.png`, `definition-screens-long.png`, `definition-screens-edit-dark.png`. Commit: `feat: editor with a live formal definition and full keyboard use`.

### Task 5: Running

Findings: B2, B3, B5, G4, G9, D2 (multi-tape view).

**Files:** Create `src/ui/run/RunMargin.tsx`, `src/ui/run/RunControls.tsx`, `src/ui/run/Tape.tsx`, `src/ui/run/StackView.tsx`, `src/ui/run/ResultBar.tsx`, `src/ui/run/Branches.tsx`, `src/ui/run/configurationText.ts`, `src/ui/run/__tests__/configurationText.test.ts`; Test `e2e/run.spec.ts`

**Interfaces:** `configurationText(doc: GraphDocument, configuration: Configuration, input: string): string`: fa `(q0, 110)`, pda `(q1, bb, aaZ)`, tm `10 q1 10` (one line per tape for more tapes), mealy and moore `(q1, 01 | output 10)`; empty parts are ε. Text over 24 characters is cut in the middle for display, whole in the accessible name.

"Step through" calls `startRun` and shows step 0; "Run" shows the result step at once, with the computation in the margin. One branch: the chain with ⊢, future steps not shown until computed. Several branches: the current step lists all live configurations; choosing one shows its path (`pathTo`) and a "Show tree" button opens the computation tree in a dialog (levels = steps, first 200 configurations, then "Showing the first 200 of 1,340 configurations"). On an accepted result the accepting path is selected. Active states and the next transitions are marked by spec 5.2. Tape window: 15 cells at 1440 px, keeps the head in view. `StackView`: at most 12 cells, then "+ 88 below". Playback: `playbackMs` per step, pauses at the result, when the page is hidden, and when the student steps by hand. Transducers show the output row under the input. Result bar texts: engine reasons; titles `Accepted`, `Rejected`, `No result yet` (action "Run 10,000 more steps"), `Finished`, `No transition` for a stuck transducer. `aria-live="polite"` announces the configuration text and then the result. A start that is impossible shows `firstError` in the run bar with "Show it", which selects the states.

- [ ] **Step 1: Failing tests:** unit: `configurationText` for each kind. Browser: `AC07`, `AC08`, `AC09` drawn or opened in the new editor; accepted, rejected and limit with their sentences; Left, Right, Space; `an accepting active state keeps its double circle`; editing is impossible during a run and "Stop and edit" returns with the same input and selection.
- [ ] **Step 2–4:** Fail, implement, pass; compare with `direction-a-definition-run.png`, `definition-screens-accepted.png`, `-rejected.png`, `-limit.png`, `-tm-run.png`, `-tm-run-dark.png`. Commit: `feat: run every machine with its computation, tape and stack`.

### Task 6: Test many

Findings: B4.

**Files:** Create `src/ui/run/TestMany.tsx`, `src/ui/run/testList.ts`, `src/ui/run/__tests__/testList.test.ts`; Test `e2e/test-many.spec.ts`

**Interfaces:** `parseTestList(text: string): { input: string; expected: DocTest['expected'] }[]`: one input per line, optional tab or two spaces and `accept`/`reject`; an empty line in the middle is ε, trailing empty lines are ignored; `ε` is ε. Rows belong to the document (`setTests`, one undo step per field). Transducers: the column "Output" replaces Expected. Rows run with `runBatch` in chunks of 20 per animation frame so the page stays responsive; a `limit` row says "No result yet". Summary: `5 tested against expectations, 1 differs`.

- [ ] Browser test `AC10` in the dialog: PDA, TM and FA examples; type, paste, expect, differs; tests survive a reload. Fail, implement, pass; compare with `definition-screens-test-many.png`. Commit: `feat: test many inputs with expectations`.

### Task 7: Small screens, presentation view and the switch

Findings: A4, Design (narrow screens), dead old editor code.

**Files:** Create `src/ui/run/Presentation.tsx`; Modify `src/App.tsx`, `src/ui/editor/EditorScreen.tsx`, `e2e/app.ts`; Delete `src/components/canvas/`, `src/components/simulation/`, `src/components/pda/`, `src/components/tm/`, `src/components/transducers/`, `src/components/ui/`, `src/components/views/EditorView.tsx`, `src/__tests__/batchTest.test.ts` (its case "marks actual as error when the automaton is invalid" becomes a browser test in `e2e/test-many.spec.ts`: the dialog shows `firstError` and runs nothing); Test `e2e/layout.spec.ts`

The old conversion dialogs in `src/components/conversions/` and `ExportLatexModal` stay reachable from the Convert and File menus until Milestones 7 and 10; they still read the projection. Presentation view: no header, no margin, `requestFullscreen` if allowed (a refusal is ignored), diagram scaled to fit at up to 1.7, tape cells and text 1.5 times larger, the current configuration as text, "Show definition", "Leave presentation view" (also Escape).

- [ ] **Step 1: Failing tests:** `AC17`: homework flow at 1440 × 900, 1024 × 768, 768 × 1024, 390 × 844 (the last with `hasTouch`, using taps); in each: no page-wide scrolling, and `elementFromPoint` at the centre of every visible button is that button; `AC01` through the new page object; the presentation view steps with the right arrow key.
- [ ] **Step 2:** Switch the file route to `EditorScreen`, remove the hidden address of Task 2, rewrite the bodies in `e2e/app.ts`, move selectors in older specs to roles and names. No older browser test may be deleted; `every navigation item opens its own view` now loops over the header menus.
- [ ] **Step 3:** Remove the simulation projection from `useAutomataStore` and what only the deleted files used. `npm run check` passes. Compare with `definition-screens-tablet.png`, `-phone.png`, `-presentation.png`. Commit: `feat: new editor replaces the old one on every screen size`.
