# Milestone 4: One Simulation Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stepping, running and batch testing give the same outcome for every machine kind, with the third outcome "limit reached".

**Architecture:** A lazy breadth-first engine in `src/core/sim/` (spec 4.4) explores configurations; a small adapter per machine family lists the successors of a configuration. The old store's simulation fields become a projection of the running `Simulation`.

**Tech Stack:** TypeScript, Vitest, Playwright.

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

- ε-loops that push on the stack for ever: the run ends with `limit` in under two seconds, the page stays responsive (Task 2).
- A Turing machine that repeats exactly the same configuration: rejected with a reason, not run to the limit (Task 3).
- Input with letters the machine never reads, and surrogate pairs such as `😀`: rejected, not crashed (Task 1).
- `extend` called twice, and going back while a limit is shown (Task 1).
- Editing the drawing after a run started: the run ends, no old states stay highlighted (Task 6).

---

### Task 1: Engine and finite automata

**Files:** Create `src/core/sim/types.ts` (types of spec 4.4), `src/core/sim/engine.ts`, `src/core/sim/finite.ts`, `src/core/sim/__tests__/finite.test.ts`

**Interfaces:** Produces everything in spec 4.4. Internal contract between engine and families:

```ts
export interface Node { stateId: string; position: number; key: string; stack?: Cell | null; tapes?: TapeNode[]; output?: string }
export interface Family {
  start(input: string[]): Node;
  successors(node: Node): { transitionId: string; node: Node }[];
  accepted(node: Node): boolean;
  view(node: Node): Pick<Configuration, 'stack' | 'tapes' | 'output'>;
  acceptReason(node: Node): string;
  rejectReason(last: Node[]): string;
}
```

Input is split with `Array.from`. `position` counts letters read. Configurations with a known `key` are dropped. An outcome belongs to the step that causes it: accepted on the first step with an accepted node; rejected on the last step that still had configurations. A step without successors is not added as an empty step.

Reasons (FA): accepted `The input is read and q0 is an accepting state.`; all input read `The input is read, but q2 is not an accepting state.` (several: `The input is read, but none of q1, q2 is an accepting state.`); stuck `No transition from q1 reads b.` (several branches: `Every branch is stuck before the input is read.`). Limit: `The machine is still running after 1,000 steps. It may never stop.` (or `after exploring 50,000 configurations`).

- [ ] **Step 1: Tests:** each reason; multi-letter read `ab`; seeds 1 to 200: `runToEnd(createSimulation(randomNfa as document, w)).outcome` equals `accepts` for words up to length 6; `pathTo` gives a valid path whose steps are transitions of the document; results do not depend on whether `next()` or `runToEnd` is used; `extend`; carry over the scenarios of `simulation.test.ts` (`buildAndSimulate`, `fastRun`).
- [ ] **Step 2–4:** Fail, implement, pass. Commit: `feat: common simulation engine with finite automata`.

### Task 2: Pushdown automata

Findings: B2, B12, G15, G21.

**Files:** Create `src/core/sim/pushdown.ts`, `src/core/sim/__tests__/pushdown.test.ts`

Stack cells are interned: `cell(symbol, rest)` returns the same object with an `id` for the same pair, so `key` is `stateId|position|cell.id`. The initial stack is `Z`. Reasons: `The input is read, q3 is an accepting state.`; empty stack `The input is read and the stack is empty.`; stuck `No branch can continue. 1 letter is still unread.`; read but not accepted `The input is read, but no branch ends in an accepting state.` or `… with an empty stack.`

- [ ] Tests: `a, Z; Z` on `aab` is rejected; aⁿbⁿ with n = 100 is accepted in under 1 s; an `aⁿ` loop with 101 and 1,000 letters; ε-loop that pushes: `limit`; the three acceptance criteria differ on one machine; `WwrPDA.jff` accepts `aa`, `abba`, rejects ``, `ab`, `aba`; `EmptyStack.jff` with `emptyStack` accepts `abcc`, `aabccc`, rejects `abc`, with `finalState` rejects `abcc`; seeds 1 to 60: `randomGrammar` → `cfgToTopDownPDA` → document → outcome equals `derives` for words up to length 4 whenever the outcome is not `limit` (assert at least 40 grammars decided for every word). Add `fromPda(pda: PDAData, name: string): PdaDocument` and `toPda(doc: PdaDocument): PDAData` to `adapters.ts` for this (`toPda` turns a pop of several symbols into a chain of states). Fail, implement, pass. Commit: `feat: pushdown automata on the common engine`.

### Task 3: Turing machines with one to five tapes

Findings: B3, B8, G9, G23, D2.

**Files:** Create `src/core/sim/turing.ts`, `src/core/sim/__tests__/turing.test.ts`

A tape is `{ left: Cell | null, head: symbol, right: Cell | null }` with interned cells; trailing blanks are not stored, so equal tapes have equal keys. The input is on tape 1, the head on its first letter. Entering an accepting state accepts, checked before moving on. Two transitions for the same state and symbols are two branches. `TapeView` indexes count from the first input letter. `RunResult.tape` is the content of tape 1 without outer blanks (the last tape for k > 1 is shown in the UI from the configuration). Reasons: `The machine reached q2, an accepting state.`; `q1 has no transition for reading 0.`; loop `The machine repeats the same configurations for ever, so it never accepts.`

- [ ] Tests: the binary increment and aⁿbⁿcⁿ cases of `tmCore.test.ts`; increment turns `1011` into `1100` and `111` into `1000`; a TM that keeps moving in its accepting state is accepted at once; nondeterministic choice where the second branch accepts; a two-tape copy machine and the palindrome recogniser of `multiTapeTM.test.ts`; a machine that writes for ever gives `limit` after 1,000 steps in under 2 s, `extend(10_000)` continues; OpenDSA: `TManbncn` accepts `abc`, `aabbcc`, rejects ``, `ab`, `aabbc`, `abcc`; `TMabc` accepts ``, `c`, `aabbcc`, rejects `ba`, `aca`; `TMPlusone` accepts `I##` with the tape `II#`, rejects `I`. Fail, implement, pass. Commit: `feat: Turing machines with one to five tapes on the common engine`.

### Task 4: Mealy and Moore machines

Findings: B5, G22.

**Files:** Create `src/core/sim/transducer.ts`, `src/core/sim/__tests__/transducer.test.ts`

Moore output starts with the output of the initial state. Reasons: finished `The input is read. The output is 0100.` (empty: `The output is ε.`); missing `q1 has no transition for 2. The output so far is 01.`

- [ ] Tests: the scenarios of `transducers.test.ts`; missing transition keeps the steps; seeds 1 to 100 compare Mealy → Moore through `transducerConversions`. Fail, implement, pass. Commit: `feat: Mealy and Moore machines on the common engine`.

### Task 5: Diagnosis

Findings: B8, G10, G22.

**Files:** Create `src/core/model/diagnose.ts`, `src/core/model/__tests__/diagnose.test.ts`

**Interfaces:**

```ts
export interface Diagnostic { severity: 'error' | 'info' | 'ok'; code: 'no-states' | 'no-initial' | 'conflict' | 'no-output' | 'deterministic' | 'nondeterministic' | 'complete' | 'incomplete' | 'unreachable' | 'no-accepting'; message: string; ids: string[] }
export function diagnose(doc: GraphDocument): Diagnostic[];
export function firstError(doc: GraphDocument): Diagnostic | null;     // a run is possible only if null
```

Messages: `Draw a state first.`; `Mark one state as initial.`; `q0 has two transitions for a.` (error for Mealy and Moore; for TM and PDA the fact `Nondeterministic: q0 has two moves for a.`); `q2 needs an output.`; `Deterministic: one move for each symbol`; `Nondeterministic: q0 has 2 moves on a`; `Complete: no missing transitions`; `Incomplete: q1 has no move on b` (FA only; `… and 3 more`); `q4 cannot be reached`. For Moore, `output: undefined` is a missing output (error) and `output: ''` is ε (allowed; the user types `ε`). For PDA deterministic means: at most one move for every state, input letter and stack top, including ε-moves.

- [ ] Table-driven tests for every code and kind. Fail, implement, pass. Commit: `feat: explain what a drawing lacks before it runs`.

### Task 6: Connect the old UI and remove the old engines

Findings: B4 (final), G8 (tape panel), G9.

**Files:** Modify `src/store/useAutomataStore.ts`, `src/components/simulation/FastRunModal.tsx`, `src/components/simulation/BatchTestModal.tsx`, `src/components/simulation/ComputationTreeDrawer.tsx`, `src/components/tm/TapeVisualizer.tsx`, `src/components/pda/StackVisualizer.tsx`, `src/components/ui/ValidationBadge.tsx`, `src/components/ui/Sidebar.tsx`; Create `src/store/sessionStore.ts`; Delete `src/store/legacyRun.ts`, `src/store/simulationAdapter.ts`, `src/core/computationTreeBuilder.ts`, `src/core/TM.ts`, `src/core/MultiTapeTM.ts`, `src/components/tm/MultiTapeVisualizer.tsx` and the tests `legacyRun`, `simulation`, `computationTree`, `tmCore`, `multiTapeTM`, `tmTapeVisualizer` after their cases exist in `src/core/sim/__tests__`; Test `e2e/results.spec.ts`

**Interfaces:**

```ts
// sessionStore.ts; Milestones 5 and 6 extend it
export interface RunState { simulation: Simulation; shown: number; selectedId: number | null; version: number }  // version changes when the simulation computed more
export interface SessionState { run: RunState | null }
export function startRun(input: string): string | null;     // null, or the message of firstError
export function showStep(index: number): void;              // computes up to index
export function nextStep(): void;  export function previousStep(): void;  export function showResult(): void;
export function continueRun(extraSteps: number): void;  export function stopRun(): void;
```

`stopRun` also runs when the document changes. Keep `TMHeadDirection` and `TM_BLANK` only where still used; `BLANK` from `labels.ts` replaces the latter.

- [ ] **Step 1: Failing browser tests:** `AC05` (all nine OpenDSA files: open, run the words of Tasks 2 and 3 plus `DFAevena` ``, `aa` accepted and `a` rejected, `NFA2DFA2a` `ab`, `aab`, `abab` accepted and ``, `aba` rejected, `aRE` `a` accepted, `lambdaRE` `` accepted; save as `.jff`, open that file, same results), `AC07`, `AC08`, `AC09`, `AC10` of the spec, on machines opened from fixtures (`tests/fixtures/jflap/opendsa`, `tests/fixtures/json/`; create `copy-two-tapes.json`, `increment.json`, `never-stops.json`, `mealy-inverter.json`, `moore-mod3.json` with `serializeDocument`) and one PDA drawn by hand. AC10 sets expectations in the batch window and compares each row with a single run.
- [ ] **Step 2:** Old fields (`activeNodeIds`, `currentStepIndex`, `simulationAccepted`, …) are set from `RunState`. Panels show state names. Multi-tape machines show one tape row per tape. The FA badge is shown only for FA; other kinds show the first `diagnose` entry.
- [ ] **Step 3:** Check with `grep -rn "simulationAdapter\|legacyRun\|core/TM'\|MultiTapeTM" src` that nothing refers to deleted files. `npm run check` passes. Commit: `feat: one engine for stepping, running and batch tests`.
