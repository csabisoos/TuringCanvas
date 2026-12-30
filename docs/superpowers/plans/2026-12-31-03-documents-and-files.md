# Milestone 3: Typed Documents, Saving, Undo and JFLAP Files Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A drawing survives reload, every edit can be undone, and JSON and `.jff` files keep the machine kind and are checked before they replace anything.

**Architecture:** The typed document (spec 4.2) becomes the single source of truth in `documentStore`. The old store stays as a facade: its `nodes`, `edges`, `annotations` and `machineType` are a one-way projection of the document, and its editing actions call `documentStore.edit`. So the old UI keeps working while later milestones replace it.

**Tech Stack:** TypeScript, Zustand 5, DOMParser, localStorage, Vitest, Playwright.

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

- `localStorage` full or blocked (private window): the user sees "Not saved" and can save a copy (Task 5).
- Two tabs with the same file: neither version is lost (Task 5).
- A `.jff` with negative coordinates, missing `<x>`, or all states on one spot: the file opens and states do not overlap (Task 4).
- State names with `<`, `&`, quotes or accents through `.jff` and JSON (Tasks 3, 4).
- Undo after opening another file: it does not bring back the first file (Task 5).

---

### Task 1: Document types and label text

Findings: E2, E3, part of G6 and G21.

**Files:** Create `src/types/document.ts` (exactly spec 4.2; `AcceptanceCriteria` is imported from `src/types/pda.ts`), `src/core/model/labels.ts`, `src/core/model/__tests__/labels.test.ts`

**Interfaces:**

```ts
export const BLANK = '□';
export type LabelResult<L> = { ok: true; labels: L[] } | { ok: false; error: string };
export function parseLabels<K extends GraphKind>(kind: K, text: string, tapes?: number): LabelResult<LabelByKind[K]>;
export function formatLabel(kind: GraphKind, label: AnyLabel): string;           // 'a, Z; aZ', ε and □ written out
export function formatLabels(kind: GraphKind, labels: AnyLabel[]): string;       // editable text; parseLabels(formatLabels(x)) equals x
export function sameLabel(a: AnyLabel, b: AnyLabel): boolean;
export function labelHint(kind: GraphKind, tapes?: number): string;
```

Grammar of the text: spec 4.3. An empty TM read or write field, and `□`, mean blank. `<` and `>` are accepted for moves L and R. Exact messages:

| Input | Message |
| --- | --- |
| pda `a, Z` | `Add the push part after a semicolon, for example a, Z; aZ.` |
| pda `a; aZ` | `Write what to read and what to pop, for example a, Z; aZ.` |
| tm `0; 1` | `Add the move after a comma: L, R or S, for example 0; 1, R.` |
| tm `0; 1, X` | `The move must be L, R or S.` |
| tm, wrong number of parts for k tapes | `This machine has 2 tapes. Write 2 reads; then 2 writes and 2 moves, for example a, □; a, a, R, R.` |
| tm symbol longer than one character | `A tape cell holds one symbol, but "ab" has 2.` |
| mealy `0` | `Add the output after a slash, for example 0/1.` |
| moore or mealy with empty input | `Enter the input letter this transition reads.` |
| `,` `;` `/` or `\|` used as a symbol | `The characters , ; / and \| separate parts and cannot be symbols.` |

Hints: fa `Separate symbols with commas. Leave empty for ε.`; pda `Read, pop; push. Leave a part empty for ε. The first pushed letter is on top.`; tm `Read; write, move. Leave a symbol empty for a blank (□).`; mealy `Input/output. Separate several with commas.`; moore `Separate letters with commas.`

- [ ] Write a table-driven test with every row above, both ε spellings, `a, Z; aZ` → `{ read: 'a', pop: ['Z'], push: ['a', 'Z'] }`, `, ; ` → all empty, `a, <T_a><C_1>; x` → pop `['T_a', 'C_1']`, a lone `<` is the symbol `<`, two tapes `a, ; a, a, R, R` → read `['a', '□']`, duplicates removed, and the round trip for 200 seeded labels of each kind. Fail, implement, pass. Commit: `feat: typed transition labels with exact error messages`.

### Task 2: Editing functions

Findings: C5, C6, C7 (all edits), G7, G31.

**Files:** Create `src/core/model/edit.ts`, `src/core/model/adapters.ts`, `src/core/model/__tests__/edit.test.ts`, `src/core/model/__tests__/adapters.test.ts`; Modify `src/core/layout/graphLayout.ts`, `src/__tests__/layout.test.ts`

**Interfaces:** pure functions; they return a new document, or the same object if nothing changes.

```ts
export function createDocument(kind: DocumentKind, options?: { name?: string; tapes?: number }): TcDocument;  // name 'Untitled', tapes 1
export function addState<D extends GraphDocument>(doc: D, at: Point): { doc: D; id: string };  // smallest free q<n>; the first state is initial
export function renameProblem(doc: GraphDocument, id: string, name: string): string | null;    // 'Another state is already called q1.', 'Give the state a name.'
export function renameState<D extends GraphDocument>(doc: D, id: string, name: string): D;
export function setInitial<D extends GraphDocument>(doc: D, id: string | null): D;
export function setAccepting<D extends GraphDocument>(doc: D, id: string, accepting: boolean): D;
export function setOutput(doc: MooreDocument, id: string, output: string | undefined): MooreDocument;   // undefined: missing, '': ε
export function connect<D extends GraphDocument>(doc: D, from: string, to: string, labels: AnyLabel[]): { doc: D; id: string }; // adds to the existing transition, skips equal labels
export function setLabels<D extends GraphDocument>(doc: D, transitionId: string, labels: AnyLabel[]): D;   // [] removes the transition
export function removeItems<D extends GraphDocument>(doc: D, ids: ReadonlySet<string>): D;                 // states with their transitions, transitions, notes
export function moveItems<D extends GraphDocument>(doc: D, positions: ReadonlyMap<string, Point>): D;      // states and notes
export function addNote<D extends GraphDocument>(doc: D, at: Point, text?: string): { doc: D; id: string };
export function setNoteText<D extends GraphDocument>(doc: D, id: string, text: string): D;
export function arrange<D extends GraphDocument>(doc: D, algorithm: LayoutAlgorithm): D;
export function setTests<D extends GraphDocument | RegexDocument>(doc: D, tests: DocTest[]): D;
// adapters.ts: the shape the existing algorithms in src/core work on. ε is 'ε' there.
export interface LegacyGraph { nodes: AutomataNode[]; edges: AutomataEdge[]; annotations: CanvasAnnotation[] }
export function toLegacyGraph(doc: GraphDocument): LegacyGraph;
export function fromLegacyGraph(kind: GraphKind, graph: { nodes: AutomataNode[]; edges: AutomataEdge[]; annotations?: CanvasAnnotation[] }, options?: { name?: string; tapes?: number }): { doc: GraphDocument; unreadable: number };
```

`Point` moves from `src/core/model/edgeGeometry.ts` to `src/types/document.ts`; `edgeGeometry.ts` re-exports it. `fromLegacyGraph` merges parallel edges, drops dangling ones, and turns labels it cannot read into notes (spec 4.3).

- [ ] **Step 1: Tests:** each function; the invariants of spec 4.2 after 500 seeded random edits per kind; frozen inputs stay unchanged. Layout: `spring layout puts no two states closer than 90 px at 30 and 60 states` and `gives the same result twice` (seeded start positions, a final pass that pushes overlapping pairs apart).
- [ ] **Step 2–4:** Fail, implement, pass. Commit: `feat: pure editing functions for documents and a stable spring layout`.

### Task 3: Own file format

Findings: C2, C4.

**Files:** Create `src/core/io/json.ts`, `src/core/io/__tests__/json.test.ts`, `tests/fixtures/json/old-fa.json`, `old-pda.json`, `old-ambiguous.json`, `junk.json`

**Interfaces:**

```ts
export type ReadResult =
  | { status: 'ok'; doc: TcDocument; notice: string | null }
  | { status: 'ask'; kinds: { kind: GraphKind; tapes: number }[]; choose(index: number): ReadResult }
  | { status: 'error'; message: string };
export function serializeDocument(doc: TcDocument): string;
export function readJson(text: string, name: string): ReadResult;
```

Old files: `{ nodes, edges, annotations? }`. A kind fits when every label parses for it. One label without separators fits both fa and moore: choose moore if any node has `mooreOutput`, otherwise fa. TM labels are tried with 1 to 5 tapes. No labels at all, or several kinds: `ask`. None: fa with unreadable labels as notes and the notice "3 labels could not be read. They are kept as notes." Create the old fixtures by running the current `serialize()` in a throwaway script, so they have the true old shape.

- [ ] Tests: round trip for all seven kinds; each invariant violated once gives an `error` that names the place ("Transition 3 points to state 7, which is not in the file."); version 3 gives "This file was made with a newer TuringCanvas."; empty text and binary junk give "This is not a TuringCanvas or JFLAP file."; the old fixtures. Fail, implement, pass. Commit: `feat: versioned file format that is checked on opening`.

### Task 4: JFLAP files

Findings: C3, G21 (import), G29.

**Files:** Create `src/core/io/jff.ts`, `src/core/io/__tests__/jff.test.ts`, `tests/fixtures/jflap/unverified/` with `README.md`, `mealy.jff`, `moore.jff`, `two-tape.jff`, `grammar.jff`, `regex.jff`; Delete at the end of Task 6 `src/core/io/JFFParser.ts`, `src/core/io/JFFSerializer.ts`; replace `src/__tests__/jffInterop.test.ts` by the new test, carrying over its cases

**Interfaces:**

```ts
export function readJff(text: string, name: string): ReadResult;
export function serializeJff(doc: TcDocument): { xml: string; lost: string[] };   // lost: 'notes', 'tests', 'acceptance by empty stack', 'stack symbols with several letters'
export function openText(fileName: string, text: string): ReadResult;              // '<' first: jff, otherwise JSON; name without extension
```

Format, verified against `tests/fixtures/jflap/opendsa/` (JFLAP 7.1, from the OpenDSA project, MIT, see `OpenDSA-LICENSE.txt`): `<structure><type>fa|pda|turing</type><automaton><state id name><x/><y/><initial/><final/></state><transition><from/><to/><read/>…`; empty element is ε (fa, pda) or blank (turing); `<pop>`, `<push>`; `<write>`, `<move>`. The `<automaton>` wrapper is optional. **Unverified** (from memory; no real sample was found; say so in the fixture README and in a comment): `<tapes>2</tapes>` with `<read tape="1">`, `<write tape="1">`, `<move tape="1">`; mealy and moore `<transout>`, moore state `<output>`; `<type>grammar</type>` with `<production><left/><right/></production>`; `<type>re</type><expression/>`. `<block>` elements give the error "Turing machines with building blocks are not supported." Unknown types name the type. Positions: scale so that no two states are closer than 90 px; if all coincide, apply the circular layout.

- [ ] **Step 1: Tests on the nine real files:** kind, number of states and of labels (JFLAP stores one transition for each label), initial and accepting names; then `readJff → serializeJff → readJff` gives an equal document except ids. `NFA2DFA2a` 7 states, 8 transitions; `WwrPDA` 4 and 9; `EmptyStack` 5 and 7, no accepting state; `TManbncn` accepts q6; `TMabc` has blank reads; `TMPlusone` uses `#` as an ordinary symbol. Broken XML, `<type>unsupported</type>` (existing case) and a dangling transition give errors.
- [ ] **Step 2–4:** Fail, implement, pass. Commit: `feat: read and write JFLAP files for every kind`.

### Task 5: Document store, library and autosave

Findings: C1, C7, C8, part of E1.

**Files:** Create `src/store/library.ts`, `src/store/documentStore.ts`, `src/store/__tests__/library.test.ts`, `src/store/__tests__/documentStore.test.ts`

**Interfaces:**

```ts
// library.ts, keys 'turingcanvas-files' (index) and 'turingcanvas-file:<id>'
export interface FileEntry { id: string; name: string; kind: DocumentKind; updatedAt: number }
export function listFiles(): FileEntry[];                                                   // newest first; [] if storage is unreadable
export function loadFile(id: string): { doc: TcDocument; updatedAt: number } | null;
export function saveFile(doc: TcDocument, loadedAt: number | null): { ok: true; updatedAt: number; savedAs: TcDocument } | { ok: false };
export function deleteFile(id: string): void;
export function importOldRecentFiles(): void;                                               // 'turingcanvas_recent_files', once, then removes that key
// documentStore.ts
export interface DocumentState { doc: TcDocument | null; loadedAt: number | null; saveState: 'saved' | 'saving' | 'failed'; past: TcDocument[]; future: TcDocument[] }
export const useDocumentStore: UseBoundStore<StoreApi<DocumentState>>;
export function openDocument(doc: TcDocument, loadedAt: number | null): void;               // clears history
export function closeDocument(): void;
export function edit(recipe: (doc: TcDocument) => TcDocument, options?: { merge?: string }): void;
export function editGraph(recipe: <D extends GraphDocument>(doc: D) => D, options?: { merge?: string }): void;
export function undo(): void;
export function redo(): void;
export function saveNow(): void;
```

Rules: `edit` that returns the same object adds no history. Two consecutive edits with the same `merge` key are one undo step. History limit 100. Autosave 500 ms after the last edit, at once in `closeDocument` and on `pagehide`. When the stored `updatedAt` is newer than `loadedAt`, `saveFile` stores the document under a new id and the name "<name> (copy)" and returns it in `savedAs`; the store continues with that document. A document that was never edited is not stored.

- [ ] Tests with fake timers for each rule; `localStorage.setItem` throwing gives `saveState: 'failed'` and keeps the document; the old recent list is imported with kinds through `readJson` (entries that need a question or fail are skipped, and then the key stays). Carry over the cases of `undoRedo.test.ts` (limit now 100) and `store.test.ts` (`serialize`, `deserialize`). Fail, implement, pass. Commit: `feat: document store with autosave, history and a file library`.

### Task 6: The old UI on the new store

Findings: A6 (part), C1–C8 through the UI, G28, G6, E4.

**Files:** Modify `src/store/useAutomataStore.ts`, `src/components/ui/Topbar.tsx`, `src/components/views/Dashboard.tsx`, `src/components/ui/Sidebar.tsx`, `src/components/canvas/EditableEdge.tsx`, `eslint.config.js`, `src/__tests__/store.test.ts`, `src/__tests__/undoRedo.test.ts`, `src/__tests__/annotations.test.ts`; Create `src/ui/OpenFile.tsx`, `src/platform/files.ts`, `e2e/files.spec.ts`; Delete `src/core/io/recentFiles.ts`, `JFFParser.ts`, `JFFSerializer.ts`

**Interfaces:**

```ts
// platform/files.ts
export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null>;
export function download(fileName: string, content: Blob | string, type?: string): void;
// ui/OpenFile.tsx
export function openResult(result: ReadResult): void;   // opens it, or shows the question or the error; used by every way to open a file
export function OpenFileMessages(): ReactElement;       // renders the kind question and the error (role="alert")
```

- [ ] **Step 1: Failing browser tests** (`e2e/files.spec.ts`; choose files with `page.waitForEvent('filechooser')`): `AC04 a reload keeps the drawing`; `AC06` with `old-fa.json`, `old-ambiguous.json` (asks "Which kind of machine is this?"), `junk.json` (message; the drawing on screen is unchanged); `a JFLAP pushdown automaton opens and can be saved as .jff again` (the downloaded file contains `<type>pda</type>` and `<pop>`, and opens again with the same states and result); `every edit can be undone` (add, rename, mark, connect, relabel, drag, note, delete, clear). In `store.test.ts` name and change: `should accumulate multiple edges` (parallel edges between the same states now become one edge with several labels) and `should default the symbol to ε` (true for finite automata only; for other kinds the label field opens empty and the transition is created when the text is valid).
- [ ] **Step 2:** `documentStore` changes set the projection in `useAutomataStore`; its editing actions become calls of `editGraph` with the functions of Task 2; its own history, `serialize`, `deserialize`, `openFile`, `saveFile`, `importJFF`, `exportJFF` go through the new modules. `openEditor(type)` creates a document for the graph kinds (`mtm` → tm with 2 tapes); the other types open their old views as before. `clearStore` clears the drawing as one undoable edit and leaves preferences alone. `EditableEdge` parses with `parseLabels`; invalid text keeps the field open with the message below it. Topbar gets "Save as .jff" and the save state text "Saved in this browser" / "Not saved".
- [ ] **Step 3: Boundaries.** Add ESLint blocks: for `src/core/**`, `src/types/**`, `src/examples/**` forbid imports of `react`, `react-dom`, `zustand`, `@xyflow/react`, `**/store/**`, `**/ui/**`, `**/components/**`, `**/platform/**` and the globals `window`, `document`, `localStorage`; for `src/store/**` forbid `**/ui/**` and `**/components/**`. Known exceptions, each to disappear later: `src/core/io/imageExporter.ts` (Milestone 10) and `src/types/machineTypes.tsx` (Milestone 5) are listed in the block's `ignores` with that comment.
- [ ] **Step 4:** `npm run check` passes. Commit: `feat: autosave, checked files and full undo in the editor`.
