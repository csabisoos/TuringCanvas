# Milestone 9: Pumping Lemma, Settings and Help Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The remaining screens get the new design and only say true things: the pumping games teach the quantifiers, every setting works, help describes the app that exists.

**Architecture:** A pure game state machine over the language definitions of `src/core/pumping`, shown by one screen for both lemmas. Settings and help are plain pages on the shell.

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

- A word the student types that is not in the language, or is shorter than m (Task 1).
- Choosing i = 0 with y at the start or end of the word (Task 1).
- i up to 20 with a long word: the row wraps, nothing overflows (Task 1).
- "Delete all files" pressed by mistake: it asks first and names the number of files (Task 2).
- The keyboard shortcut list on Mac shows ⌘, elsewhere Ctrl (Task 3).

---

### Task 1: Pumping lemma games

Findings: B11, G12 (UI), Design.

**Files:** Create `src/core/pumping/game.ts`, `src/core/pumping/__tests__/game.test.ts`, `src/ui/pumping/PumpingScreen.tsx`; Modify the two language files (exponent notation: names without the leading `L = `); Delete `src/components/views/PumpingGameView.tsx`; Test `e2e/pumping.spec.ts`

**Interfaces:**

```ts
export type Family = 'regular' | 'context-free';
export interface Split { parts: { name: 'x' | 'y' | 'z' | 'u' | 'v'; text: string }[] }          // regular xyz, context-free uvxyz
export type Game =
  | { phase: 'word'; m: number; problem: string | null }
  | { phase: 'pump'; m: number; word: string; split: Split; i: number }
  | { phase: 'result'; m: number; word: string; split: Split; i: number; pumped: string; won: boolean; reason: string };
export function newGame(family: Family, languageId: string, random: () => number): Game;           // m 3 to 6 (regular), 2 to 4 (context-free)
export function chooseWord(game: Game, word: string, random: () => number): Game;                  // the computer picks a split; if one has no winning i, it picks that one
export function choosePump(game: Game, i: number): Game;                                           // i 0 to 20
export interface Proof { word: string; cases: { condition: string; i: number; why: string }[] }
export function proofFor(family: Family, languageId: string): Proof;
```

Each language needs `explain(word: string): string`, one sentence why a word is or is not in it ("6 a’s but 4 b’s, so the word is not in L."). Problems: `This word is not in L.`, `The word must have at least 4 letters.`. If the student's word allows a split that cannot be beaten, the computer plays it and a lost round says "This split has no such i, so this word does not prove it. Try another word." Won: "You win" plus "You found an i for this split. A proof needs one for every split." Proofs: written by hand for each of the 6 regular and 4 context-free languages, with `m` general; a test checks each case against all partitions for m = 1 to 5 (every partition meets the condition of a case and that case's `i` leaves the language; represent the condition also as `applies(partition)`, not exported to the UI).

Screen: `definition-screens-pumping.png`: the four quantifier steps in the margin with the current one marked, "Suggest a word" next to the word field, the split drawn under the letters, a stepper for i, buttons "Play again", "See the full proof", "Choose another language".

- [ ] **Step 1: Failing tests:** engine as above for all languages; browser `AC15`: for each language in both games: open from the start screen, Suggest a word, use the i that `winningPump` gives, "You win"; for aⁿbⁿ also type `abab` (problem) and the full proof; the word "proven" appears only in the full proof.
- [ ] **Step 2–4:** Fail, implement, pass. Commit: `feat: pumping lemma games that teach the quantifiers`.

### Task 2: Settings

Findings: D6.

**Files:** Create `src/ui/settings/SettingsScreen.tsx`; Delete `src/components/views/SettingsView.tsx`; Test `e2e/settings.spec.ts`

Content: Theme (Light, Dark, Same as the system), Show grid points, Playback speed (Slow 1500, Normal 900, Fast 300 ms per step), Files in this browser (number and size, "Delete all files" → "Delete 12 files? This cannot be undone."). Every other old setting is gone, not hidden.

- [ ] Browser test: each setting changes what it names (computed background colour of `body`; grid in the editor; time between two steps under 600 ms on Fast), and survives a reload; deleting all files empties the start screen. Fail, implement, pass. Commit: `feat: settings that all have an effect`.

### Task 3: Help

**Files:** Create `src/ui/help/HelpScreen.tsx`, `src/ui/help/ShortcutsDialog.tsx`; Delete `src/components/views/HelpView.tsx`; Test `e2e/help.spec.ts`

One page with a table of contents: Draw a machine; Label transitions (the table of spec 4.3); Run and read the result (what accepted, rejected and "No result yet" mean for each kind, acceptance rule of TM and PDA); Convert; Expressions and grammars (notation); Files and JFLAP (what `.jff` keeps and loses; that Mealy, Moore, multi-tape and grammar files follow a format not checked against original JFLAP files); Keyboard. The shortcut list is generated from one array in `src/ui/shell/shortcuts.ts` that also drives the key handler.

- [ ] Browser test: the first four sections' "Try it" links open an example; each listed shortcut does what it says (loop). Fail, implement, pass. `npm run check`. Commit: `feat: help that matches the app`.
