# Milestone 5: Visual Identity, Shell and Start Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app has its approved look, real addresses, a start screen that opens every tool and recent file, and works as an installed offline app.

**Architecture:** Tokens and a small component set in `src/ui/` come first, then the router, shell and start screen. Views that later milestones replace are shown inside the new shell unchanged.

**Tech Stack:** React 19, Tailwind 4 with CSS variables, hash routes, vite-plugin-pwa.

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

- Browser Back during an open dialog or a run: goes to the previous screen without losing the file (Task 3).
- A 60-character file name in the header, on a 768 px screen, does not push buttons out (Task 3).
- Theme "system" while the operating system switches; no flash of the wrong theme on load (Task 1).
- A click on Examples creates a new file, and never changes the example or an open file (Task 4).
- 200 stored files: the start screen stays usable, showing 8 and "Show all" (Task 4).

---

### Task 1: Tokens, fonts, settings

Findings: Design (look, small text), D6 (settings without effect), part of E1.

**Files:** Create `src/ui/theme/tokens.css`, `src/ui/theme/fonts/` (`STIXTwoText.woff`, `STIXTwoText-Italic.woff`, `STIXTwoMath.woff`, `PTSans.woff`, `PTSans-Bold.woff` copied from `docs/revival/design/fonts/`, plus `LICENSE-STIX.txt` and `LICENSE-PTSans.txt`), `src/store/settingsStore.ts`, `src/store/__tests__/settingsStore.test.ts`; Modify `src/index.css`, `index.html`, `src/main.tsx`, `src/store/useAutomataStore.ts` (remove `preferences` and `persist`), `src/components/views/SettingsView.tsx` (only the three settings, plain, until Milestone 9)

**Interfaces:**

```ts
export interface Settings { theme: 'light' | 'dark' | 'system'; showGrid: boolean; playbackMs: number }   // defaults light, false, 900
export const useSettings: UseBoundStore<StoreApi<Settings>>;        // persisted as 'turingcanvas-settings'; the old key 'turingcanvas-preferences' is removed
export function updateSettings(patch: Partial<Settings>): void;
export function applyTheme(theme: Settings['theme']): void;          // sets data-theme on <html>
```

Tokens: spec 5.1, exact values, as `--ink` … and `@theme inline { --color-ink: var(--ink); … }`, `--font-math: "STIX Two Text", "STIX Two Math", serif`, `--font-ui: "PT Sans", sans-serif`. A short inline script in `index.html` reads the stored theme before the first paint. Font licences: the full SIL Open Font License 1.1 text with "Copyright 2001-2021 The STIX Fonts Project Authors (https://github.com/stipub/stixfonts)"; for PT Sans "Copyright © 2009 ParaType Ltd. with Reserved Names \"PT Sans\", \"PT Serif\" and \"ParaType\"", the name and address of the licence (ParaType Free Font License, https://www.paratype.com/public/), and the sentence that the font is used unmodified except for subsetting and may be distributed with software. The two font files are subsets; if a character the app needs is missing (compare against `src` strings), the fallback is Georgia for `math`, Verdana for `ui`.

- [ ] Tests: `every text pair meets 4.5 to 1 and every border 3 to 1 in both themes` (parse `tokens.css`, compute contrast for ink, soft, spot, ok, no, warn on paper and margin, on-spot on spot, the three washes with their colour, edge on paper and margin); settings persist and reject unknown values. Fail, implement, pass. Commit: `feat: design tokens, fonts and a settings store without dead options`.

### Task 2: Components

Findings: G32 (dialogs).

**Files:** Create in `src/ui/components/`: `Icon.tsx`, `Button.tsx`, `Field.tsx`, `Menu.tsx`, `Dialog.tsx`, `Tabs.tsx`, `Notice.tsx`, `MathText.tsx`; `src/ui/components/__tests__/components.test.tsx`

**Interfaces:** variants, states and roles as in spec 5.4.

```ts
export type IconName = 'select' | 'state' | 'transition' | 'note' | 'trash' | 'undo' | 'redo' | 'play' | 'pause' | 'step' | 'back' | 'first' | 'open' | 'save' | 'more' | 'fit' | 'close' | 'check' | 'plus' | 'minus' | 'alert' | 'list';  // paths: ICONS in docs/revival/design/shared.js; pause is 'M7 4v12M13 4v12'
export function Button(props: { variant?: 'primary' | 'outline' | 'plain' | 'tool'; icon?: IconName; label?: string; pressed?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>): ReactElement;
export function Field(props: { label: string; hideLabel?: boolean; value: string; onChange(value: string): void; error?: string | null; hint?: string; math?: boolean; multiline?: boolean } & Pick<InputHTMLAttributes<HTMLInputElement>, 'id' | 'disabled' | 'autoFocus' | 'onKeyDown' | 'inputMode'>): ReactElement;
export function Menu(props: { label: string; items: { label: string; hint?: string; disabled?: string; shortcut?: string; onSelect(): void }[] }): ReactElement;  // disabled holds the reason
export function Dialog(props: { title: string; size?: 'small' | 'medium' | 'large'; onClose(): void; children: ReactNode; footer?: ReactNode }): ReactElement;
export function Tabs(props: { label: string; tabs: { id: string; label: string }[]; selected: string; onSelect(id: string): void }): ReactElement;
export function notify(notice: { kind: 'info' | 'error' | 'success'; title: string; text?: string; action?: { label: string; onSelect(): void } }): void;
export function NoticeArea(): ReactElement;
export function StateName(props: { name: string }): ReactElement;     // q12 → italic q, subscript 12
```

jsdom has no `showModal`: add a minimal implementation to `src/test-setup.ts` (sets and removes `open`, dispatches `close`). Real focus behaviour is tested in the browser.

- [ ] Tests with Testing Library and user-event: menu keys (arrows, Home, End, Escape returns focus), tabs keys, field error linked with `aria-describedby`, icon-only button has a name, error notice is `role="alert"`, success goes away after 6 s but not while focused. Fail, implement, pass. `react-refresh/only-export-components` warns when a file exports functions besides components: put `notify` in `notices.ts`. Commit: `feat: accessible base components`.

### Task 3: Addresses and shell

Findings: A3, A4, A5 (final), D8 (start), G35.

**Files:** Create `src/ui/shell/route.ts`, `src/ui/shell/Shell.tsx`, `src/ui/shell/Header.tsx`, `src/ui/shell/__tests__/route.test.ts`; Modify `src/App.tsx`, `src/components/views/EditorView.tsx` and the other old views (remove their own page heading bars where they repeat the header), `src/store/sessionStore.ts`; Delete `src/components/ui/Topbar.tsx`, `src/components/ui/AppSidebar.tsx`, `src/components/ui/MainMenu.tsx`

**Interfaces:**

```ts
export type Route = { view: 'start' } | { view: 'file'; id: string } | { view: 'pumping'; family: 'regular' | 'context-free' } | { view: 'settings' } | { view: 'help' };
export function parseRoute(hash: string): Route | null;
export function formatRoute(route: Route): string;
export function navigate(route: Route): void;
export function useRoute(): Route;
export function Shell(props: { header: ReactNode; margin?: ReactNode; marginLabel?: string; children: ReactNode }): ReactElement;   // layout rules of spec 5.3
export function Header(props: { mode: 'start' | 'editing' | 'running' | 'plain' }): ReactElement;
```

Header while editing: brand (to start), name (a button that turns into a field; Enter or blur renames), save state, Undo, Redo, menus. File: New, Open, Save a copy (.json), Save as JFLAP (.jff), Export image, Export LaTeX, Rename, Delete file. Convert and Check hold what works at this point; Milestones 7 and 8 fill them. Help: Guide, Keyboard shortcuts. "Export image" and "Export LaTeX" call the old functions until Milestone 10. `Delete file` asks "Delete Binary multiples of 3? This cannot be undone." with "Delete file" and "Keep file". Global keys: spec 5.7. Opening a file always goes through `openResult`. The old `Sidebar` keeps living inside the editor view until Milestone 6.

- [ ] **Step 1: Failing browser tests** in `e2e/shell.spec.ts`: `a file has its own address` (reload and Back work); `a missing file returns to the start screen with a notice`; `rename in the header`; `delete a file`; at 1440, 1024, 768 and 390 px no page-wide horizontal scrolling and every header button is inside the window; menus by keyboard only. Unit tests for `parseRoute`.
- [ ] **Step 2–4:** Fail, implement, pass. Compare with `definition-screens-edit-dark.png` and `definition-screens-tablet.png` (header only). Adapt `e2e/app.ts` bodies, not its signatures. Commit: `feat: new shell with file addresses, menus and shortcuts`.

### Task 4: Start screen and examples

Findings: A6, D7 (none of the missing features is offered), Design (cards, "formal-languages").

**Files:** Create `src/ui/start/StartScreen.tsx`, `src/examples/index.ts`, `src/examples/__tests__/examples.test.ts`, `e2e/start.spec.ts`; Delete `src/components/views/Dashboard.tsx`, `src/types/machineTypes.tsx`, `src/types/lsystem.ts`, `src/core/lsystem/LSystemEngine.ts`, `src/components/lsystem/LSystemCanvas.tsx`, `src/components/views/LSystemView.tsx`, `src/__tests__/lsystem.test.ts`, `src/__tests__/dummy.test.ts` (G30: L-systems leave the app)

**Interfaces:** `export const EXAMPLES: { id: string; title: string; note: string; create(): TcDocument }[]` with: Binary multiples of 3 (DFA), Ends with ab (NFA), aⁿbⁿ (PDA), Even palindromes (PDA), Binary increment (TM), aⁿbⁿcⁿ (TM), Copy to a second tape (2 tapes), Never stops (TM), Bit inverter (Mealy), Remainder by 3 (Moore), Arithmetic expressions (grammar: `E -> TD`, `D -> +TD | ε`, `T -> FU`, `U -> *FU | ε`, `F -> (E) | i`), Ends with abb (`(a|b)*abb`). Machines and expressions carry `tests` with expected results.

Screen: `#start` in `docs/revival/design/direction-a-definition.html`; below 1100 px a nested list. Labels: spec 5.5 and the kinds in `e2e/app.ts` plus "Regular expression", "Regular grammar", "Context-free grammar", "Pumping lemma" (twice, with accessible names "Pumping lemma for regular languages" and "… for context-free languages"). A regular grammar is a grammar document that starts with `S -> aS | b`; a context-free one with `S -> aSb | ε`. Multi-tape asks for nothing: 2 tapes, changeable in the editor. Dropping a file on the page opens it. The old expression and grammar views, shown for documents of these kinds until Milestone 8, start with the document's text and write changes back with `edit(..., { merge: 'text' })`, so they are saved like everything else. Storage refused: "This browser does not keep files here. Save a copy before you leave."

- [ ] **Step 1: Failing tests:** unit: every machine example has no `firstError`; machines and expressions give their expected results. Browser: `every link on the start screen opens a working screen` (loop over all links: `main` has content, no error); `recent files` (create, return, open, still there after reload, delete); `an example opens as a new file`; `dropping a .jff opens it`.
- [ ] **Step 2–4:** Fail, implement, pass; compare with `direction-a-definition-start.png` at 1440 × 900 and check 768 px. Commit: `feat: start screen with language classes, recent files and examples`.

### Task 5: Installable and offline

Findings: D8.

**Files:** Create `public/icons/icon.svg`, `public/icons/icon-192x192.png`, `public/icons/icon-512x512.png`, `public/icons/maskable-512x512.png`, `public/icons/apple-touch-icon.png`, `scripts/make-icons.mjs`, `e2e/offline.spec.ts`; Modify `vite.config.ts`, `index.html`, `eslint.config.js` if it does not cover `scripts`

The icon is an accepting state: two circles in `#16202B` on `#FFFFFF`, inside an italic q in `#00616B` (drawn as a path, no font). `scripts/make-icons.mjs` renders the PNGs with the installed Playwright Chromium. Manifest: `theme_color` and `background_color` `#FFFFFF`, no `orientation`, icon paths relative (`icons/icon-192x192.png`), separate entries for `any` and `maskable`; description "Draw, run and convert automata and grammars in the browser."; remove the Google Fonts cache. `index.html`: title "TuringCanvas", `lang="en"`, favicon `%BASE_URL%icons/icon.svg`, no hand-written manifest link if the plugin adds one.

- [ ] Browser test `AC19 works offline after one visit` with `serviceWorkers: 'allow'`: open, wait for `navigator.serviceWorker.ready` and a controller, `context.setOffline(true)`, reload, create a finite automaton, add a state. Second test: every icon in the manifest answers with an image and the right size, also with `GITHUB_ACTIONS=true`. Fail, implement, pass. `npm run check`. Commit: `feat: app icons, correct manifest and offline start`.
