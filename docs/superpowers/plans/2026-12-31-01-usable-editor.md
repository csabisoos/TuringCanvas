# Milestone 1: Usable Editor and Safety Net Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The shipped editor opens, can be drawn in, and runs a finite automaton, and a check suite exists that would have caught the crash.

**Architecture:** Smallest repair of the existing UI: one shell, the orphaned `Sidebar` connected, selection kept in the nodes. The only new UI code is the edge geometry, a pure module that Milestone 6 reuses. Nothing here is restyled.

**Tech Stack:** React 19, React Flow 12, Zustand 5, Vitest 5, Playwright 1.63, GitHub Actions.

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

- A label being edited while Backspace is pressed: only text is deleted, not the state (Task 3).
- Deleting a state that has a self-loop and incoming transitions: no dangling edge, simulation still starts (Task 3).
- Ctrl/Cmd+Z once undoes one change, not two (Task 2).
- A view that throws while rendering: the message appears and the navigation still works (Task 2).
- Two states dragged on top of each other: the edge path contains no `NaN` (Task 4).

---

### Task 1: Tooling that checks

Findings: F1, F2, F3, F4, G34, G35.

**Files:**
- Create: `playwright.config.ts`, `tsconfig.e2e.json`, `e2e/fixtures.ts`, `e2e/shell.spec.ts`
- Modify: `.prettierignore`, `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.js`, `vite.config.ts`, `.gitignore`, `.github/workflows/deploy.yml`, `src/components/ui/AppSidebar.tsx`

**Interfaces:**
- Produces: `npm run check`, `npm run test:e2e`; `test`, `expect` from `e2e/fixtures.ts`.

- [ ] **Step 1: Format once.** Keep the existing `.prettierrc`. Add to `.prettierignore`: `package-lock.json`, `docs`, `tests/fixtures`, `test-results`, `playwright-report`. Run `npm run format`, then `npm test` (299 pass). Commit alone: `git add -A . ':!docs' && git commit -m "style: format the code base with Prettier"`. Check `git status` first and leave files you cannot attribute alone.
- [ ] **Step 2: Dependencies.** `npm install -D @types/node@22` and `npm audit fix` (never `--force`). Expected: `npm audit --omit=dev` reports 0; `npm test` passes. Record what `npm audit` still lists in `PROGRESS.md`.
- [ ] **Step 3: Type-check that checks.** Create `tsconfig.e2e.json` with the compiler options of `tsconfig.node.json`, but `lib` `["ES2023", "DOM", "DOM.Iterable"]`, its own `tsBuildInfoFile` (`./node_modules/.tmp/tsconfig.e2e.tsbuildinfo`) and `include` `["e2e", "playwright.config.ts"]`. Reference it from `tsconfig.json`, add it to `parserOptions.project` in `eslint.config.js`, and ignore `test-results` and `playwright-report` in ESLint and `.gitignore`. In `eslint.config.js` turn `react-hooks/rules-of-hooks` off for `e2e/**` (Playwright's `use` is not a hook). Scripts:

```json
"type-check": "tsc -b --noEmit",
"build": "npm run type-check && vite build",
"test:e2e": "playwright test",
"check": "npm run format:check && npm run lint && npm run type-check && npm test && npm run test:e2e"
```

`test:e2e` builds through the Playwright web server, so `check` covers the build. Prove the check works: add `const wrong: number = 'x';` to `src/App.tsx`, run `npm run type-check`, expect TS2322, remove it. With `@types/node` present, delete the now unneeded suppression above `isCI` in `vite.config.ts`.

- [ ] **Step 4: Playwright configuration.**

```ts
const base = process.env.GITHUB_ACTIONS === 'true' ? '/TuringCanvas/' : '/';
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  use: { baseURL: `http://localhost:4173${base}`, serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: `http://localhost:4173${base}`, reuseExistingServer: false, timeout: 120_000,
  },
});
```

Tests open the app with `page.goto('./')`, never `'/'`, because CI serves it under `/TuringCanvas/`.

- [ ] **Step 5: The error-catching fixture and the first failing test.**

```ts
// e2e/fixtures.ts
export const test = base.extend<{ failOnPageErrors: undefined }>({
  failOnPageErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));   // includes unhandled rejections
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await use(undefined);
    expect(errors).toEqual([]);
  }, { auto: true }],
});
// e2e/shell.spec.ts
test('the start screen opens without errors', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('main')).toBeVisible();
});
```

Run: `npx playwright test e2e/shell.spec.ts`. Expected: FAIL, `<path> attribute d: Expected number`.
- [ ] **Step 6:** Fix the invalid `d` attribute in `AppSidebar.tsx`. (A `house` path that is valid: `M3 12l9-8 9 8v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z`.) Run again. Expected: PASS.
- [ ] **Step 7: CI.** In `deploy.yml` add the trigger `pull_request`. Steps of `test-and-build`: `npm ci`; `npx playwright install --with-deps chromium`; `npm run format:check`; `npm run lint`; `npm run type-check`; `npm test`; `npm run build`; `npm run test:e2e`; then the two Pages steps with `if: github.ref == 'refs/heads/main'`. Give the `deploy` job the same `if`. Set `concurrency.group` to `pages-${{ github.ref }}`. Prove the sub-path locally: `GITHUB_ACTIONS=true npm run test:e2e` passes.
- [ ] **Step 8:** `npm run check` passes. Commit: `build: type-check all files, add browser tests and run every check in CI`.

### Task 2: One shell, an editor that opens

Findings: A1, A2, A3, A4, A5.

**Files:**
- Create: `src/ui/ErrorBoundary.tsx`, `e2e/app.ts`, `src/ui/__tests__/ErrorBoundary.test.tsx`
- Modify: `src/App.tsx`, `src/components/views/EditorView.tsx`, `src/components/ui/AppSidebar.tsx`
- Test: `e2e/shell.spec.ts`

**Interfaces:**
- Produces: `class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }>`: shows "This view stopped working. Your other views still work.", the error message and a "Try again" button; resets when `resetKey` changes.
- Produces: page object `App` in `e2e/app.ts`. Its method signatures stay the same for the whole project; Milestone 6 rewrites only the bodies:

```ts
export class App {
  constructor(readonly page: Page) {}
  open(): Promise<void>;                                             // goto('./')
  newFile(kind: 'Finite automaton' | 'Pushdown automaton' | 'Turing machine' | 'Multi-tape Turing machine' | 'Mealy machine' | 'Moore machine'): Promise<void>;
  addState(x: number, y: number): Promise<void>;                     // canvas pixels; names are q0, q1, … in order
  state(name: string): Locator;
  toggleAccepting(name: string): Promise<void>;
  connect(from: string, to: string, label: string): Promise<void>;   // from === to makes a self-loop; sets the label
  stepThrough(input: string): Promise<void>;
  nextStep(): Promise<void>;
  result(): Locator;                                                 // element that says Accepted or Rejected
}
```

- [ ] **Step 1: Failing tests.** For each of the six kinds: `newFile(kind)`, then the canvas (`.react-flow`) is visible, has a height above 500 px and its left edge is at or right of the navigation's right edge. `every navigation item opens its own view`: click each item in the navigation; the `h1` or canvas matches the item. `collapsing the navigation gives the space to the content`: `main` starts at the navigation's right edge in both states. Unit test for `ErrorBoundary`: a child that throws shows the message; changing `resetKey` renders the new child.
- [ ] **Step 2:** `npx playwright test e2e/shell.spec.ts`. Expected: FAIL (blank page; `useOnSelectionChange` outside `ReactFlowProvider`).
- [ ] **Step 3: Implement.** `App.tsx`: root `h-dvh flex flex-col overflow-hidden`, body `flex flex-1 min-h-0`, `main` `flex-1 min-w-0 min-h-0 flex flex-col overflow-auto`, view wrapped in `<ErrorBoundary resetKey={contentView}>`. `EditorView.tsx`: remove its `Topbar` and `AppSidebar`; root `flex flex-1 min-h-0`; render `<ReactFlowProvider>` around the existing `Sidebar` from `ui/Sidebar.tsx`, `AutomataCanvas` and the modals. `AppSidebar.tsx`: in normal flow (`flex-none`, 256 px, 64 px collapsed) instead of fixed; remove the four items that are no views (File, Edit, Machine Types, Tools).
- [ ] **Step 4:** Tests pass. Add `one undo keypress undoes one change`: add two states, press `ControlOrMeta+z`, one state remains. Passes because one `Topbar` is left.
- [ ] **Step 5:** Commit: `fix: open the editor, connect its sidebar and keep one shell`.

### Task 3: Select, mark, move and delete

Findings: G1, G5, C5, C6, part of C7 (dragging).

**Files:**
- Modify: `src/types/ui.ts`, `src/store/useAutomataStore.ts` (`onNodesChange`, `onEdgesChange`, `deleteSelected`), `src/components/canvas/AutomataCanvas.tsx`
- Test: `src/__tests__/store.test.ts`, `e2e/editor.spec.ts`

**Interfaces:**
- `toFlowNode(node, selected, active)` and `toFlowEdge(edge, selected)` pass `selected`; the single source of selection is `selectedNodeIds` / `selectedEdgeIds`.

- [ ] **Step 1: Failing unit tests** (`store.test.ts`): `select changes update the selection` (`onNodesChange([{ type: 'select', id: 'a', selected: true }])` → `selectedNodeIds` equals `['a']`); `moving a Moore state keeps its output`; `deleting a state deletes its transitions`; `a finished drag can be undone` (position changes with `dragging: true`, one with `dragging: false`, then `undo()` restores the first position, one history entry); `notes move`.
- [ ] **Step 2:** `npx vitest run src/__tests__/store.test.ts`. Expected: the five new tests fail.
- [ ] **Step 3: Implement.** Handle the change types yourself instead of rebuilding nodes: `select` → selection arrays; `position` → copy the node or annotation with the new position; `remove` → `deleteSelected`. `deleteSelected` also removes edges whose `source` or `target` was removed. Take the history snapshot at the first `dragging: true` change of a drag. Remove `useOnSelectionChange` and set `deleteKeyCode={['Backspace', 'Delete']}`.
- [ ] **Step 4: Browser tests** (`e2e/editor.spec.ts`), failing first against the old build where they can: `a student marks a state as accepting` (click state, click `#sidebar-mark-accepting-btn`, accessible name contains "accepting"); `Backspace deletes the selected state and its transitions`; `Backspace in a label field only edits text`; `a note can be dragged`.
- [ ] **Step 5:** All pass. Commit: `fix: selection, deletion and dragging on the canvas`.

### Task 4: Visible self-loops and opposite transitions

Findings: G2, G3.

**Files:**
- Create: `src/core/model/edgeGeometry.ts`, `src/core/model/__tests__/edgeGeometry.test.ts`
- Modify: `src/components/canvas/EditableEdge.tsx` (delete `getOffsetPath` and the coordinate swapping)
- Test: `e2e/editor.spec.ts`

**Interfaces (kept until the end of the project):**

```ts
export interface Point { x: number; y: number }
export interface EdgeGeometry { path: string; label: Point }
/** from and to are state centres. bend 0 is straight; 26 is used when the opposite transition exists. */
export function edgeGeometry(from: Point, to: Point, options: { radius: number; bend: number; labelHalfWidth: number; labelLines: number; lineHeight: number; arrow: number }): EdgeGeometry;
```

Formulas (from `docs/revival/design/shared.js`, `draw`): with L the distance and n = ((to.y − from.y)/L, −(to.x − from.x)/L), the control point is mid + n·2·bend; the ends lie on the circles along the line to the control point, the target end shortened by `arrow`; the label is at mid + n·(bend + 20 + (labelLines − 1)·lineHeight/2 + |n.x|·labelHalfWidth). Self-loop: from (x − R·sin 0.5, y − R·cos 0.5) a cubic with control points (x ∓ 2.6·R·sin 0.5, y − R − 66) to the mirrored point; label at (x, y − (R + 63.5 + (labelLines − 1)·lineHeight/2)). If L < 1, use n = (0, −1).

- [ ] **Step 1: Failing unit tests:** `A to B and B to A bend to different sides` (labels at least 60 px apart for bend 26, distance 200); `a self-loop stays above the state` (label above the circle; every sampled path point is at least `radius − 1` from the centre); `labels never touch the straight line` for 12 directions (distance from line to label box > 0, half width 40); `coincident states give finite numbers`.
- [ ] **Step 2:** `npx vitest run src/core/model`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement; use it in `EditableEdge` with centres from `useInternalNode(source)` and `useInternalNode(target)`, `radius: 28`.
- [ ] **Step 4: Browser test** `loops and opposite transitions are readable`: draw q0→q0, q0→q1, q1→q0; the three label boxes overlap neither each other nor a state.
- [ ] **Step 5:** Commit: `fix: draw self-loops and opposite transitions apart`.

### Task 5: The first student flow

**Files:**
- Create: `e2e/homework.spec.ts`
- Modify: what the flow shows to be broken in `src/components/ui/Sidebar.tsx`, `src/components/canvas/`

- [ ] **Step 1:** Test `AC01 a student draws the DFA for multiples of 3 and runs it`: start screen → Finite automaton → three states → transitions 0→0 on 0, 0↔1 on 1, 1↔2 on 0, 2→2 on 1 → q0 accepting → step through `110` → `result()` contains "Accepted" → step through `101` → "Rejected". Second test: the same drawing survives switching between simulate and edit.
- [ ] **Step 2:** Run `npx playwright test e2e/homework.spec.ts`. Fix what stops it, each with the smallest change.
- [ ] **Step 3:** `npm run check` passes. Commit: `test: cover drawing and running an automaton end to end`.
