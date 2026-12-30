# Milestone 8: Regular Expressions and Grammars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A student can type an expression or a grammar, understand it, test it, parse with it and turn it into a machine and back.

**Architecture:** Two new screens on the shared shell, fed by documents of kind `regex` and `grammar`. Parsers of `src/core/grammar` get one common step format for the interface. Conversions use the dialog of Milestone 7.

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

- An expression that is being typed and is incomplete (`(a|`): no error flood, the last valid drawing stays, dimmed (Task 1).
- Grammar symbols of several letters (`id`), quotes and `$` in the input (Task 3).
- Left recursion with LL(1): conflict or limit, never a frozen page (Task 4).
- An ambiguous grammar with CYK: one tree and the sentence that there are others (Task 4).
- Empty grammar, or a start symbol that derives nothing (Tasks 2, 3).

Mockups: `definition-screens.html`, ids `regex`, `grammar-rules`, `grammar-parse`.

---

### Task 1: Regular expression screen

**Files:** Create `src/core/regex/toNfa.ts` with test, `src/ui/regex/RegexScreen.tsx`; Delete `src/components/views/RegexEditorView.tsx`; Test `e2e/regex.spec.ts`

**Interfaces:** `regexToNfa(doc: RegexDocument): Conversion` (steps in order of the syntax tree, each naming the sub-expression); `matches(expression: string, words: string[]): { ok: true; results: boolean[] } | { ok: false; message: string; position: number }`.

Expression field in the notation font, checked 250 ms after typing; error below with the position marked by a caret line in the same font. Test words are `doc.tests` ("Matches" / "No match", expectation optional). Preview with `StaticGraph`; over 60 states: "The automaton has 84 states. Open it in the editor to see it." Notation help as in the mockup.

- [ ] Unit: seeds 1 to 200 random expressions, `matches` agrees with JavaScript's `RegExp` (translate `+`→`|`, ε→`(?:)`; skip ∅) for words up to length 5. Browser `AC12`: `(a|b)*abb` accepts `abb`, `babb`, rejects `aba`, ε; `(a|b` shows "Close the bracket opened at position 1."; Open in editor gives a file that runs `babb` → Accepted. Fail, implement, pass; compare with `definition-screens-regex.png`. Commit: `feat: regular expression screen`.

### Task 2: Grammar rules screen

Findings: G18 (UI).

**Files:** Create `src/core/grammar/fromDocument.ts` with test, `src/ui/grammar/GrammarScreen.tsx`, `src/ui/grammar/RulesTab.tsx`, `src/ui/grammar/GrammarMargin.tsx`; Test `e2e/grammar.spec.ts`

**Interfaces:**

```ts
export function grammarOf(doc: GrammarDocument): { grammar: GrammarData | null; errors: { ruleId: string; message: string }[] };   // uses parseGrammar rules per row; start symbol: first left side
export function documentFromGrammar(grammar: GrammarData, name: string): GrammarDocument;   // one row per left side, start first, names shortened (below)
export function rowsFromText(text: string): GrammarRule[];
export function shortNames(grammar: GrammarData): GrammarData;   // variables like [q0,Z,q1] become A, B, …, unique; S stays the start
```

Rows as in the mockup: Enter in a right side adds a row, Backspace in an empty row removes it, "Paste as text" replaces all rows after showing errors with line numbers. Margin: G = (V, T, P, S), type in words ("Regular (type 3)", "Context-free (type 2)", "Context-sensitive (type 1)", "Unrestricted (type 0)"), LL(1) yes or the first conflict, useless symbols. Grammars that are not context-free disable Simplify and Parse with the reason "Only context-free grammars can be parsed here. The rule aA → b has two symbols on the left."

- [ ] Browser: type the arithmetic grammar with the keyboard only, see its type; paste text with a bad line and see its number; undo a deleted rule; a reload keeps everything. Fail, implement, pass; compare with `definition-screens-grammar-rules.png`. Commit: `feat: grammar editor with live classification`.

### Task 3: Simplify

Findings: G20 (UI).

**Files:** Create `src/core/grammar/simplifySteps.ts` with test, `src/ui/grammar/SimplifyTab.tsx`; Test `e2e/grammar.spec.ts`

**Interfaces:** `simplifySteps(grammar: GrammarData): { title: string; explanation: string; before: GrammarData; after: GrammarData; removed: string[]; added: string[] }[]` for: ε-rules, unit rules, useless symbols, long right sides and terminals (CNF). Each step can be opened as a new file. If the start symbol derives ε, the explanation says so: "The word ε is in the language. CNF keeps it as the single rule S0 → ε." (change `convertToCNF` accordingly if it loses ε; CYK then handles ε through this rule; the existing `cykParser.test.ts` "handles empty string properly" stays valid).

- [ ] Tests: 150 seeds, language kept after each step up to length 4. Browser: `S -> ASB | ε`, `A -> aAS | a`, `B -> SbS | A | bb` goes through all steps, removed rules are struck through with the word "removed", open the CNF result. Commit: `feat: simplify grammars step by step`.

### Task 4: Parse

Findings: G16, G24, AC14.

**Files:** Create `src/core/grammar/parseSteps.ts` with test, `src/ui/grammar/ParseTab.tsx`, `src/ui/grammar/ParseTable.tsx`, `src/ui/grammar/ParseTree.tsx`; Delete `src/components/grammar/`, `src/components/views/GrammarEditorView.tsx`; Test `e2e/grammar.spec.ts`

**Interfaces:**

```ts
export type Method = 'll1' | 'slr1' | 'cyk';
export interface ParseStep { stack: string; unread: string; action: string; tree: ParseTreeNode[]; tableCell: [row: string, column: string] | null }
export interface Parse { outcome: 'accepted' | 'rejected' | 'conflict' | 'limit'; reason: string; table: { corner: string; columns: string[]; rows: { name: string; cells: string[]; conflicts: number[] }[] }; steps: ParseStep[] }
export function parseWith(grammar: GrammarData, method: Method, input: string): Parse;
```

CYK: the triangular table, filled one length at a time as steps; the tree comes from the back pointers of the CNF grammar, with the note "This tree uses the grammar in Chomsky normal form."; if a cell offers more than one way: "There is more than one tree. This is the first." SLR(1): the item sets are in a foldable part "Item sets". Controls are `RunControls`; results use `ResultBar` with "Conflict" as a fourth title (`warn`). Tree nodes 23 px, pans when wider than its box.

- [ ] Tests: the three methods agree on 100 seeded conflict-free grammars. Browser `AC14`: arithmetic grammar, `i+i*i`: LL(1) steps to Accepted, SLR(1) on `E -> E + T | T`, `T -> T * F | F`, `F -> ( E ) | i` accepted with a tree whose leaves read `i + i * i`; the same grammar with LL(1) says "Conflict"; `i+` is Rejected with "expected" symbols; CYK on `aabb` for `S -> aSb | ab`. Fail, implement, pass; compare with `definition-screens-grammar-parse.png`. Commit: `feat: parse with LL(1), SLR(1) and CYK`.

### Task 5: Grammars and machines

Findings: D7 (regular grammar ↔ automaton), D5, AC13.

**Files:** Create `src/core/conversions/regularGrammar.ts`, `src/core/conversions/grammarToPda.ts` with tests, `src/ui/grammar/ConvertTab.tsx`; Test `e2e/conversions.spec.ts`

**Interfaces:** `regularGrammarToFa(doc: GrammarDocument): Conversion` (right-linear: one state per variable plus one accepting state `f`, long right sides through new states; left-linear: reverse the rules, build, reverse the automaton; mixed: `ok: false`, "This grammar mixes left- and right-linear rules, so it is not regular."); `faToRegularGrammar(doc: FaDocument): Conversion` (state names become variables: upper-case letters in order, initial `S`; accepting states get an ε-rule; ε-moves become unit rules); `grammarToPda(doc: GrammarDocument): Conversion` over `cfgToTopDownPDA`, acceptance final state; a grammar that uses `,` `;` `/` or `|` as a symbol gives `ok: false`, "A pushdown automaton here cannot use the symbol , because it separates the parts of a label."

- [ ] Tests: 100 seeds NFA → grammar → FA keeps the language up to length 6; 50 random right- and 50 left-linear grammars against `derives`; `grammarToPda` against `derives` for 60 grammars (ignore `limit`). Browser `AC13`: own regular grammar → automaton → runs a word; own automaton → grammar → type 3 shown; own context-free grammar → PDA → `aabb` Accepted. Commit: `feat: regular grammars to automata and back, grammars to pushdown automata`.
