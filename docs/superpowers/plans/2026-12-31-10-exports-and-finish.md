# Milestone 10: Exports, Accessibility, Speed and Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pictures and LaTeX go straight into a homework paper, the app passes its accessibility and speed limits, and the repository contains only what is used and true.

**Architecture:** Exports render the same notation as the canvas as SVG text. After them nothing uses the old store or `src/components/`, which are removed. The milestone ends with the acceptance run over spec section 7.

**Tech Stack:** TypeScript, SVG, Canvas API, Playwright, axe-core.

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

- State names with `<`, `&`, `#`, `_`, `\` and non-Latin letters in all three exports (Tasks 1, 2).
- A drawing with only one state, or with negative coordinates: nothing is cut off (Task 1).
- PNG of a 200-state drawing: within the browser's canvas size limit, otherwise a smaller scale with a notice (Task 1).
- Browser zoom at 200 % on a 1280 px screen (Task 3).
- First visit on a slow connection: the start screen does not wait for the editor (Task 4).

---

### Task 1: SVG and PNG

Findings: G25, G26.

**Files:** Create `src/core/io/svg.ts`, `src/core/io/__tests__/svg.test.ts`, `src/platform/image.ts`; Delete `src/core/io/imageExporter.ts`, `src/__tests__/fileOps.test.ts` (carry its SVG cases over); Modify `eslint.config.js` (remove the exception), `src/ui/shell/Header.tsx`; Test `e2e/export.spec.ts`

**Interfaces:** `documentToSvg(doc: GraphDocument, options?: { fontCss?: string }): string` (pure; uses `transitionLayout`, `labelLines`, `placeName`, light colours, white background, 24 px margin, notes as framed text, all labels without `+n`). `escapeXml(text: string): string`. `svgToPng(svg: string, scale: number): Promise<Blob>` in `platform/image.ts`, scale 2, at most 8,192 px on the long side. `fontCss` holds the STIX files as data URLs, fetched by the caller, so the picture looks the same elsewhere.

- [ ] Tests: `DOMParser` finds no `parsererror` for names like `a<b&c"`; an accepting state has two circles; a PDA label keeps its semicolon; the view box holds every element. Browser `AC16`: download SVG and PNG; the SVG opens as an image with natural width above 100; the PNG starts with the PNG signature and has non-white pixels; also from the dark theme the background is white. Fail, implement, pass. Commit: `feat: export pictures in textbook notation`.

### Task 2: LaTeX

Findings: G27, D3.

**Files:** Create `src/core/io/tikz.ts`, `src/core/io/__tests__/tikz.test.ts`, `src/ui/editor/LatexDialog.tsx`; Delete `src/core/io/TikZExporter.ts`, `src/__tests__/tikzExporter.test.ts`, `src/components/io/ExportLatexModal.tsx`; Test `e2e/export.spec.ts`

**Interfaces:** `documentToTikz(doc: GraphDocument): string`: `tikzpicture` with library `automata, positioning, arrows.meta`; nodes `s0`, `s1`, … at `at (x cm, y cm)` (1 cm = 60 px, y turned over), label as math `$q_{0}$` or `\text{…}`; options `initial`, `accepting`; `loop above`, `bend left`; symbols in math mode, `\varepsilon`, `\square`; `escapeTex(text: string): string` for `\ { } $ & # % _ ^ ~`. A comment line on top names the packages: `\usepackage{amsmath,amssymb,tikz}`. The dialog has the text, "Copy" (with "Copied") and "Save as .tex".

- [ ] Tests: `q-1` and `q_1` give two nodes; every special character escaped; braces balanced; every node used in a `\path` is defined. No TeX is installed here, so compiling is not checked; say so in `PROGRESS.md`. Browser: copy and save. Commit: `feat: LaTeX export with unique nodes and escaped text`.

### Task 3: Accessibility

Findings: G32, Design (small text).

**Files:** Create `e2e/accessibility.spec.ts`; Modify what it finds; `npm install -D @axe-core/playwright@4.14.1`

- [ ] **Step 1:** `AC18`: for both themes, `AxeBuilder` with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` on: start, editor empty, editor with selection and popover, run accepted, rejected and limit, test many, conversion dialog, regex, all four grammar tabs, pumping, settings, help, presentation. No `serious` or `critical` violation; no rule is disabled. Homework flow with the keyboard only, including opening the file menu. Every dialog: Escape closes, focus stays inside with Tab, returns to its opener. `no text is smaller than 14 px` (computed font size of every visible text node outside SVG). At 720 × 450 (equals 200 % zoom at 1440 × 900) the homework flow works. With `reducedMotion: 'reduce'` no element has a transition longer than 0 s.
- [ ] **Step 2:** Fix findings in the components, not at single places. Run `design:accessibility-review` on fresh screenshots. Commit: `fix: meet WCAG 2.1 AA on every screen`.

### Task 4: Speed and size

Findings: F5, G33.

**Files:** Create `e2e/performance.spec.ts`; Modify `src/App.tsx`, `src/ui/canvas/*` if needed

- [ ] `AC20`: open a 200-state, 400-transition file (generate it with `createDocument` and seed 1 in a unit test helper, saved as `tests/fixtures/json/large.json`), drag a state for 60 moves, record `requestAnimationFrame` times, 95th percentile at or below 50 ms. This test runs alone (`test.describe.configure({ mode: 'serial' })`, and its own Playwright project that depends on the others) and is skipped on CI with the reason "shared runners are too uneven", because CI cannot measure this; it must pass locally. If it fails: look first for edges that re-render without their ends moving.
- [ ] Load the grammar, regex, pumping, help and settings screens and the conversion dialogs with `React.lazy`. A test reads `dist/index.html` after the build and the start chunk: at most 420 kB unpacked for the scripts loaded on the start screen (React, React DOM and the shell; React Flow only with the editor). The service worker still caches all chunks, so `AC19` must pass for each screen. Commit: `perf: load screens on demand and keep dragging smooth`.

### Task 5: Remove the old code

Findings: E1, E5.

**Files:** Delete `src/components/` (rest), `src/store/useAutomataStore.ts`, `src/store/transducerAdapter.ts`, `src/core/transducers/`, `src/core/validation.ts`, `src/__tests__/store.test.ts`, `undoRedo.test.ts`, `annotations.test.ts`, `transducerUI.test.ts`, `transducers.test.ts`, `validation.test.ts`, `pdaUI.test.ts`, `pdaSimulation.test.ts`, `src/types/batchTest.ts`, `src/types/simulation.ts`, `src/types/computationTree.ts`, `src/types/multiTapeTM.ts`, `src/types/tm.ts` (each only if nothing imports it any more); Modify `src/core/PDA.ts` (only what `pdaToCFG` and `cfgToTopDownPDA` need), `package.json` (`"lint": "eslint . --max-warnings 0"`)

- [ ] **Step 1:** Before deleting a test file, list its cases in the commit message with the new test that covers each; write the missing ones first.
- [ ] **Step 2:** Delete; then find modules nothing imports: for each file in `src`, search for its name in imports; remove what is unused, only if it is listed above or was created in this project, otherwise record it. `npm run lint` with no warnings.
- [ ] **Step 3:** `AC21`: a browser test collects every button and link on every screen by role, and asserts for each that it has a name and is disabled with a reason, or that a click changes the page (address, dialog, pressed state, text or download).
- [ ] Commit: `refactor: remove the old interface, store and engines`.

### Task 6: Documents that are true

Findings: D1, E4, E6.

**Files:** Rewrite `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/USER_GUIDE.md`; Delete `AGENT_INSTRUCTIONS.md`, `docs/PLAN.md`, `docs/ROADMAP_AND_PROMPTS.md`, `docs/JFLAP_GAP_ANALYSIS.md`; Modify `package.json` (`"license": "MIT"`, description)

README: what it does, for whom, how to run and check it, what it does not do (spec section 2), JFLAP file support with its limits, licences of fonts and sample files. `AGENTS.md`: commands, module rules of spec 4.1, how to add a machine kind, test rules, no counts of tests; its instruction to consult `PLAN.md` points to `docs/revival/PLAN.md`. `ARCHITECTURE.md`: spec 4 as built. `USER_GUIDE.md`: the text of the help page in short.

- [ ] Every command and path named in the four documents exists (check with a loop over backticked paths). Commit: `docs: describe the app as it is`.

### Task 7: Acceptance run

- [ ] Check that a test exists for each of AC01 to AC21 (`grep -rho "AC[0-9][0-9]" e2e | sort -u` lists 21). Add missing ones.
- [ ] Take screenshots of every screen in light and dark at 1440 × 900 and 768 × 1024, compare each with its mockup, run `design:design-critique`, fix covered, clipped or unreadable content.
- [ ] `npm run check` and `GITHUB_ACTIONS=true npm run test:e2e` pass in a fresh run. Record the results in `docs/revival/PROGRESS.md`. Commit: `test: complete acceptance run`.
