# Milestone 2: Correct Results in the Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The algorithms the app keeps give right answers, proved by comparison with independent results on seeded random inputs.

**Architecture:** Fixes stay inside the existing `src/core` modules and keep their exported names. Two shared changes first: a seeded test generator, and a small dispatcher so that the old UI shows the engine's answer until Milestone 4 replaces simulation.

**Tech Stack:** TypeScript, Vitest.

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

- Symbols that are operators in regular expressions (`+`, `*`, `(`, `|`, `.`, `\`, space, `ε`) used as transition letters (Task 2).
- An automaton with no accepting state: the expression is ∅ and compares equal to ∅ (Task 2).
- An empty alphabet, or a DFA with one state and no transition: minimise and complete do not fail (Task 3).
- A grammar whose start symbol derives ε and appears on right sides, taken through CNF and CYK (Task 5).
- Windows line ends and trailing spaces in pasted grammars (Task 5).

---

### Task 1: Seeded generators

**Files:** Create `src/__tests__/helpers/random.ts`, `src/__tests__/random.test.ts`

**Interfaces (used by every later comparison test):**

```ts
export function rng(seed: number): () => number;                       // mulberry32, [0, 1)
export function wordsUpTo(alphabet: string[], length: number): string[]; // shortest first, '' included
export interface RandomGraph { nodes: AutomataNode[]; edges: AutomataEdge[] }
export function randomNfa(next: () => number, options?: { states?: number; alphabet?: string[]; epsilon?: boolean }): RandomGraph; // default up to 5 states, a and b, ε allowed; one initial state
export function randomDfa(next: () => number, options?: { states?: number; alphabet?: string[]; partial?: boolean }): RandomGraph;
export function randomGrammar(next: () => number): string;             // text, variables S A B C, terminals a b, right sides up to 3 symbols, ε possible
export function accepts(graph: RandomGraph, word: string): boolean;    // own subset simulation, does not call src/core
export function derives(grammarText: string, word: string): boolean;   // own bounded search: fixpoint over the substrings of word, does not call src/core
```

- [ ] Write the tests `the same seed gives the same graph`, `wordsUpTo(['a','b'], 2)` equals `['', 'a', 'b', 'aa', 'ab', 'ba', 'bb']`, `accepts` on a hand-made automaton, `derives` on `S -> a S b | ε` for `''`, `aabb` (true) and `aab` (false). See them fail, implement, see them pass. Commit: `test: seeded random machines and grammars`.

### Task 2: Automaton → regular expression keeps the language

Findings: B1.

**Files:** Modify `src/core/regexFormatter.ts`, `src/core/GNFA.ts`, `src/core/regex/RegexParser.ts`, Test `src/__tests__/gnfa.test.ts`, `src/__tests__/regexParser.test.ts`, `src/__tests__/regexRoundTrip.test.ts` (create)

**Interfaces:** Produces `escapeLiteral(symbol: string): string` in `regexFormatter.ts`: puts `\` before each of `+ | * . ( ) \ ε λ ∅` and space. `parseRegex` reads `\x` as the literal `x`; a trailing `\` is an error "The expression ends with \\. Add the character it should stand for." Parser errors carry the position: `class RegexSyntaxError extends Error { constructor(message: string, readonly position: number) }`.

- [ ] **Step 1: Failing tests.** `starRegex('ab*')` is `(ab*)*`; `starRegex('a+b*')` is `(a+b*)*`; `starRegex('a*')` stays `a*`; `starRegex('(a)(b)')` is `((a)(b))*`. Round trip: seeds 1 to 300, `randomNfa` → `automatonToGNFA` → `eliminateAll` → `getFinalRegex` → `parseRegex` → `ThompsonCompiler.compile`; for all words up to length 6 both graphs `accepts` the same. Repeat 50 seeds with the alphabet `['+', '*', '(']`. An automaton without accepting state gives `∅`.
- [ ] **Step 2:** `npx vitest run src/__tests__/regexRoundTrip.test.ts`. Expected: FAIL at some seed.
- [ ] **Step 3:** `starRegex` leaves out parentheses only if the operand is one literal (possibly escaped), is fully wrapped, or is such a unit followed by one `*`. `automatonToGNFA` escapes transition symbols.
- [ ] **Step 4:** Pass. Existing `gnfa.test.ts` expectations stay as they are. Commit: `fix: keep the language when starring and escape operator symbols`.

### Task 3: Determinise, minimise, compare, complete

Findings: G13, G14, C9, B6.

**Files:** Modify `src/core/DFAMinimizer.ts`, `src/core/powersetStepEngine.ts`, `src/core/automataEquivalence.ts`, `src/core/trapStateGenerator.ts`, `src/core/computationTreeBuilder.ts`; Test the files of the same names in `src/__tests__/`, plus `src/__tests__/faProperties.test.ts` (create)

**Interfaces:**
- `completePowerset(initial, nodes, edges, maxSubsets = 4096)` returns `PowersetStepState` with a new field `limitReached: boolean`. Callers show "This automaton needs more than 4,096 states as a DFA. Reduce it first." and do not offer the result.
- `minimize(dfa)`: missing transitions go to an implicit trap state. The trap joins the partitions; the class that contains it is left out of `minimalDFA` unless it is the initial class. `MinimizationResult` gains `trapAdded: boolean`.
- `checkEquivalence` adds an implicit trap in both automata and uses the union of both alphabets.

- [ ] **Step 1: Failing tests.** `the 9-state NFA for "8th letter from the end is a" gives 256 subsets`. `a partial DFA with a dead state minimises to 2 states` (q0 −a→ q1 accepting, q0 −b→ q2, q2 −b→ q2). Seeds 1 to 200 with `randomDfa({ partial: true })`: the minimal DFA accepts the same words up to length 6 and has no two equivalent states (own check: distinguish every pair by some word up to length 6). Seeds 1 to 200: `checkEquivalence(determinise(nfa), minimise(determinise(nfa)))` is equivalent; when it says "not equivalent" for two random DFAs, `accepts` confirms its counterexample. `completeDFA leaves its input unchanged` (deep-frozen input). Computation tree: the ε test of `computationTree.test.ts` repeated with `'ε'` as the canvas stores it; the existing tests used only `''`, which the canvas never produces.
- [ ] **Step 2:** Run the new file; expect failures. **Step 3:** Implement. **Step 4:** Pass. Commit: `fix: treat missing transitions as a trap state and lift the silent subset limit`.

### Task 4: The old simulator shows the engine's answer

Findings: B2, B3, B4, B5, and honest refusal for G9. Temporary code, deleted in Milestone 4.

**Files:** Create `src/store/legacyRun.ts`, `src/__tests__/legacyRun.test.ts`; Modify `src/store/useAutomataStore.ts` (`startSimulation`, `stepForward`, `jumpToStep`, `runFastSimulation`, `runAllTestCases`), `src/components/simulation/FastRunModal.tsx`, `src/components/simulation/BatchTestModal.tsx`; Test `e2e/results.spec.ts` (create)

**Interfaces:** `runLegacy(type: MachineType | null, nodes: AutomataNode[], edges: AutomataEdge[], input: string): { outcome: 'accepted' | 'rejected' | 'limit' | 'error'; message: string | null }`. It chooses the engine by `machineType`; punctuation is used only if `machineType` is null. `mtm` returns `error` with "Multi-tape machines cannot run yet."

- [ ] **Step 1: Failing tests.** `a, Z; Z` on `aab` with an accepting last state: rejected in single, fast and batch run. A TM that loops in an accepting state: outcome `limit`. A Mealy machine can be stepped to the end and shows its output. Browser test `a stuck pushdown automaton is rejected` through the start screen.
- [ ] **Step 2:** Store actions keep the outcome from `runLegacy` and set `simulationAccepted` from it when the last step is shown. Do not recompute from states. `limit` shows "No result yet".
- [ ] **Step 3:** The existing tests in `simulation.test.ts` stay unchanged and pass. Commit: `fix: show the engine's verdict instead of guessing from the state`.

### Task 5: Grammars are read as written

Findings: B10, G17 (grammar part), G18, G19, G20.

**Files:** Modify `src/core/grammar/Grammar.ts`, `src/core/grammar/GrammarTransformations.ts`, `src/components/views/GrammarEditorView.tsx` (show errors); Test `src/__tests__/grammarCore.test.ts`, `src/__tests__/grammarTransformations.test.ts`, `src/__tests__/grammarProperties.test.ts` (create)

**Interfaces:**

```ts
export interface GrammarError { line: number; message: string }              // line counts from 1
export function parseGrammar(text: string, defaultStart?: string): { grammar: Grammar; errors: GrammarError[] };
export function freshName(base: string, used: ReadonlySet<string>): string;   // base, then base_1, base_2, …
export function classifyChomsky(): 0 | 1 | 2 | 3                              // existing method, corrected
```

Reading rules: each alternative is read on its own. If it contains a space between symbols, its symbols are the space-separated parts (`S -> id + T` has `id`, `+`, `T`); otherwise they are its single characters (`S -> aSb`). In both cases a bracketed name such as `[p,A,q]` and an upper-case name with an index such as `C_1` or `T_a_1` is one symbol. Spaces next to `|` and at the ends are ignored. An empty alternative, `ε`, `λ`, `lambda`, `epsilon` mean ε. Arrows: `->`, `→`, `::=`. A non-empty line without an arrow is an error "Line 2 has no arrow. Write a rule like S -> aS | b." Unrestricted left sides stay whole for classification; only a left side that is one symbol registers a variable. A symbol is a variable if it is a left side or matches the existing upper-case rule.

- [ ] **Step 1: Failing tests:** `S -> aSb | ab` has terminals {a, b}; `S -> a |` has two productions, one ε; `λ` is ε; `hello` gives one error with line 1; `aA -> b` is type 0; `aA -> bc` is type 1; `S -> aS | b` is type 3; a mixture of left- and right-linear rules is type 2. CNF of a grammar that uses `C_1`, `T_a_1` and `S0` adds no word. Seeds 1 to 200: for all words up to length 4, `derives(text, w)` equals CYK on `convertToCNF`; and removing ε-rules, unit rules and useless symbols each keep the language (ε itself may be lost only where the function documents it).
- [ ] **Step 2:** Fail. **Step 3:** Implement; `Grammar.fromString` calls `parseGrammar` and throws the first error. **Step 4:** Pass. In `GrammarEditorView` show the errors in a `role="alert"` element, with a browser test `text that is no grammar is reported`. Commit: `fix: read grammars exactly and report lines that are not rules`.

### Task 6: LL(1) and SLR(1) do not pretend

Findings: G16, G24.

**Files:** Modify `src/core/grammar/LL1Parser.ts`, `src/core/grammar/LRParser.ts`, `src/components/grammar/LL1ParserView.tsx`, `src/components/grammar/LRParserView.tsx`; Test `src/__tests__/ll1Parser.test.ts`, `src/__tests__/lrParser.test.ts`

**Interfaces:** both simulation results gain `outcome: 'accepted' | 'rejected' | 'conflict' | 'limit'`; `accepted` stays and equals `outcome === 'accepted'`. Default `maxSteps`: `1000 + 50 * tokens`. A cell with more than one entry that the run needs ends it with `conflict` and the message "The table has 2 entries for S and a, so LL(1) cannot decide." (SLR: "… for state 3 and a, so SLR(1) cannot decide."). `simulateLL1` returns `parseTreeRoot?: ParseTreeNode` like `simulateSLR1`. Tokens are read by the rule of Task 5, using the grammar's terminals: longest terminal first when the input has no space.

- [ ] **Step 1: Failing tests:** `S -> a S | a` on `a` is `conflict`, not rejected; a 300-letter word of `S -> a S | b` is accepted by LL(1), and by SLR(1) for `S -> S a | b`; the LL(1) tree's leaves read left to right give the input. Seeds 1 to 300 of `randomGrammar`: on conflict-free tables LL(1), SLR(1) and `derives` agree for words up to length 4 (assert that at least 20 grammars were conflict-free for each).
- [ ] **Step 2–4:** Fail, implement, pass. The two views print the outcome text. Commit: `fix: report table conflicts and step limits in LL(1) and SLR(1)`.

### Task 7: PDA → grammar and transducers

Findings: B7, B9, G17 (PDA part), G22.

**Files:** Modify `src/core/conversions/pdaToCfg.ts`, `src/core/PDA.ts` (`buildPDAFromCanvas`: `λ` and `ε` mean empty), `src/core/conversions/transducerConversions.ts`, `src/core/transducers/MealyMachine.ts`, `src/core/transducers/MooreMachine.ts`, `src/store/transducerAdapter.ts`; Test `src/__tests__/cfgPdaConversions.test.ts`, `src/__tests__/transducerConversions.test.ts`, `src/__tests__/transducers.test.ts`

**Interfaces:** `pdaToCFG(pda: PDAData): GrammarData` keeps its signature. It first normalises the PDA: (1) a new bottom symbol and a new start state that pushes the old initial symbol on it; (2) acceptance `finalState`: accepting states get an ε-move to a draining state that pops everything; `emptyStack`: a move that pops the new bottom from any state; `both`: that move only from accepting states; (3) an ε-pop becomes one transition per stack symbol X, pop X, push … X; (4) a push of n > 2 symbols becomes a chain of new states that push one symbol each. Then the triples construction, then `removeUselessProductions`. Variable names are `[p,A,q]` with state names, made unique by `freshName`.

- [ ] **Step 1: Failing tests.** `converts a simple PDA into a CFG using the triples construction` checked only that sizes are above 0; replace the assertion with language equality: for all words over {a, b} up to length 6 the grammar (CYK on CNF, ε separately) and the expected language aⁿbⁿ agree. The same for: `S -> a S b | a b` → `cfgToTopDownPDA` → `pdaToCFG`; a PDA with a push of 4 symbols; a PDA with ε-pop; each acceptance criterion with a PDA for which the three languages differ. Mealy → Moore with the output `init` keeps its initial state. Seeds 1 to 100: Mealy → Moore → Mealy gives the same output on all words up to length 5 (Moore's first output dropped). Two Mealy transitions on one input: `buildMealyFromCanvas` returns the error "q0 has two transitions for a. A Mealy machine needs exactly one."; a missing transition returns the steps so far with `complete: false`. Therefore `transducers.test.ts` "throws error for invalid input symbol" is changed to expect `complete: false` and one step.
- [ ] **Step 2–4:** Fail, implement, pass. Commit: `fix: keep the language in PDA to grammar and the outputs in transducer conversions`.

### Task 8: The pumping game does not lie

Findings: G12, B11.

**Files:** Modify `src/core/pumping/CFPumpingGame.ts`, `src/core/pumping/RegularPumpingGame.ts`, `src/components/views/PumpingGameView.tsx`; Test `src/__tests__/cfPumping.test.ts`, `src/__tests__/regularPumping.test.ts`, `e2e/pumping.spec.ts` (create)

**Interfaces:**

```ts
export function allPartitions(word: string, m: number): RegularPartition[];
export function allCFPartitions(word: string, m: number): CFPartition[];
export function winningPump(language: RegularLanguageDef, partition: RegularPartition): number | null;   // smallest i in 0, 2, 3, … word.length + 2 with the pumped word outside the language
export function winningCFPump(language: CFLanguageDef, partition: CFPartition): number | null;
```

- [ ] **Step 1: Failing tests:** for every language and m = 1 to 6 (regular) or 1 to 4 (context-free, `anbncn`, `anbncndn`, `cfsquare`, `ww`), every partition of `generateString(m)` has a winning pump. `ww` fails today; its word becomes `'a'.repeat(m) + 'b'.repeat(m)` twice. Browser test: after one won round the view says "You found a contradiction for this split." and "The lemma needs one for every split." and never "proven".
- [ ] **Step 2–4:** Fail, implement, pass. `npm run check`. Commit: `fix: use a valid word for ww and claim only what one split shows`.
