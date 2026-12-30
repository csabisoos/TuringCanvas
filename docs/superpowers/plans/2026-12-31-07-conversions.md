# Milestone 7: Conversions Between Machines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every machine conversion works from the student's own file, step by step, and opens its result as a new file that can be compared with the source.

**Architecture:** Each conversion is a pure function returning a list of explained steps; one dialog component shows any of them. The algorithms of `src/core` are reused through `toLegacyGraph`.

**Tech Stack:** TypeScript, React 19, Vitest, Playwright.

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

- A source without initial state, without states, or without accepting states: the dialog says what is missing, or gives the right empty result (Task 1).
- Labels with several letters (`ab`) from JFLAP files (Task 1).
- A subset construction with 200 result states: finishing at once stays under 2 s and the dialog scrolls (Task 2).
- State names containing commas or braces in subset names (Task 2).
- Comparing with a file that was deleted or renamed in another tab (Task 4).

Mockup: `definition-screens.html`, id `convert`.

---

### Task 1: Step model and dialog

**Files:** Create `src/core/conversions/steps.ts`, `src/core/conversions/prepare.ts`, `src/core/conversions/__tests__/prepare.test.ts`, `src/ui/conversions/ConversionDialog.tsx`

**Interfaces:**

```ts
export interface ConversionStep { explanation: string; result: TcDocument | null; sourceMarks: ReadonlyMap<string, 'active' | 'next' | 'used'>; resultMarks: ReadonlyMap<string, 'active' | 'next' | 'used'>; table: { caption: string; columns: string[]; rows: { cells: string[]; current: boolean }[] } | null; text: string | null }
export type Conversion = { ok: true; steps: ConversionStep[]; result: TcDocument } | { ok: false; reason: string };
export function splitLongReads(doc: FaDocument): FaDocument;             // 'ab' becomes two transitions through a new state
export function requireRunnable(doc: GraphDocument): string | null;      // message of firstError
export function ConversionDialog(props: { title: string; source: TcDocument; conversion: Conversion; onClose(): void }): ReactElement;
```

Buttons: Back, Next step, Finish all steps, Open result as new file (disabled until the last step; then primary). Explanations are ordinary sentences with state names. Opening the result: name "<source name> as DFA" or the like, layered layout, new file, notice "Opened as a new file. Your original is unchanged." `ok: false` shows the reason instead of steps. Below 1100 px source and result are tabs.

- [ ] Unit tests for `splitLongReads` (language kept, seeds 1 to 50 with reads of length 1 to 3). Component test with a two-step conversion. Commit: `feat: one dialog for every step-by-step conversion`.

### Task 2: NFA → DFA, minimise, complete

Findings: G8, G13, G14, C9, C7 (applying is undoable or a new file).

**Files:** Create `src/core/conversions/toDfa.ts`, `src/core/conversions/minimise.ts`, `src/core/conversions/complete.ts` and a test each in `src/core/conversions/__tests__/`; Delete `src/components/conversions/NfaToDfaModal.tsx`, `DfaMinimizationModal.tsx`; Test `e2e/conversions.spec.ts`

**Interfaces:** `nfaToDfa(doc: FaDocument): Conversion`, `minimise(doc: FaDocument): Conversion`, `completeDfa(doc: FaDocument): Conversion`. NFA → DFA uses `initPowersetStep`/`expandNextStep` and names results A, B, …, Z, A1, …; the table lists the set for each. Over 4,096 subsets: `ok: false` with the sentence of Milestone 2, Task 3. Minimise first requires a DFA ("Convert it to a DFA first. q0 has 2 moves on a."), steps: unreachable states, each round of splitting with the pair of moves that separates, result. Result names join the originals: `q1,q2`. Complete adds `trap` (made unique) in one step.

- [ ] Tests: seeds 1 to 100, source and result `accepts` the same words up to length 6 and the last step's `result` equals `result`. Browser: draw the "Ends with ab" NFA, convert step by step, check the set `{q0, q2}`, open the result, minimise it, open, run `aab` → Accepted and `aba` → Rejected; the original file is unchanged. Fail, implement, pass; compare with `definition-screens-convert.png`. Commit: `feat: determinise, minimise and complete with explained steps`.

### Task 3: Automaton → regular expression

Findings: B1, G8 (elimination table).

**Files:** Create `src/core/conversions/toRegex.ts` with test; Delete `src/components/conversions/StateEliminationModal.tsx`; Test `e2e/conversions.spec.ts`

**Interfaces:** `automatonToRegex(doc: FaDocument): Conversion` with a `RegexDocument` as result; each step names the removed state, `text` holds the current expressions "q1 to q3: ab*" for all remaining pairs; order: fewest incoming × outgoing transitions first (add this order to `GNFA`). Unions are written with `|`; `regexFormatter` gets the constant and its tests that expect `a+b` change to `a|b`, since both mean union and the interface uses `|`.

- [ ] Tests: round trip as in Milestone 2 for 100 seeds through documents; no id appears in any text. Browser: Multiples of 3 → expression → Open result → the regex screen shows it (old screen until Milestone 8). Commit: `feat: state elimination with readable steps`.

### Task 4: Compare

Findings: G14 (equivalence).

**Files:** Create `src/core/conversions/compare.ts` with test, `src/ui/conversions/CompareDialog.tsx`; Delete `src/components/conversions/CompareAutomataModal.tsx`; Test `e2e/conversions.spec.ts`

**Interfaces:** `compareLanguages(a: FaDocument | RegexDocument, b: FaDocument | RegexDocument): { same: true } | { same: false; word: string; acceptedByFirst: boolean } | { error: string }`. The dialog offers the recent files of kind fa and regex by name, and "Open file". Texts: "Same language" / "Both accept exactly the same words."; "Different languages" / "ab is accepted by Ends with ab but not by Multiples of 3." with ε written out.

- [ ] Browser test `AC11`: for one NFA create DFA, minimal DFA, expression and completed DFA, compare each with the source: "Same language"; compare with another example: the shown word is confirmed by running it in both files. Commit: `feat: compare the languages of two files`.

### Task 5: Mealy ↔ Moore and PDA → grammar

Findings: B7, B9, D5, AC13 (part).

**Files:** Create `src/core/conversions/transducers.ts`, `src/core/conversions/pdaToGrammar.ts` with tests; Delete `src/components/conversions/TransducerConversionModal.tsx`, `CfgPdaConversionModal.tsx`; Test `e2e/conversions.spec.ts`

**Interfaces:** `mealyToMoore(doc: MealyDocument): Conversion`, `mooreToMealy(doc: MooreDocument): Conversion`, `pdaToGrammar(doc: PdaDocument): Conversion` (rename the old functions on import; steps: normalising, rules for each transition, removal of useless rules; result a `GrammarDocument`). Mealy → Moore explains the extra initial state with output ε when needed. If the triples construction would pass 5,000 rules: `ok: false`, "This automaton would give more than 5,000 rules. Reduce its states or stack symbols."

- [ ] Tests: language and output equality on 50 seeds as in Milestone 2, now through documents, and with every PDA example. Browser: the student's own Mealy machine drawn by hand converts, opens and gives the same output; the aⁿbⁿ PDA converts to a grammar file. The deleted dialog also showed CFG → PDA, but only for a built-in sample; Milestone 8 adds it for the student's own grammar, and until then no menu offers it. Commit: `feat: convert transducers and pushdown automata from the open file`.
