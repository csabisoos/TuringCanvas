# Working on TuringCanvas

An app in the browser for drawing, running and converting automata and grammars. React 19, TypeScript, Vite, Tailwind 4, Zustand, React Flow, Vitest, Playwright. How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Commands

| Task                 | Command                                                    |
| -------------------- | ---------------------------------------------------------- |
| Start for developing | `npm run dev`                                              |
| All checks           | `npm run check`                                            |
| Unit tests           | `npm test`                                                 |
| Some unit tests      | `npx vitest run src/core/sim`                              |
| Browser tests        | `npm run test:e2e`                                         |
| Some browser tests   | `npx playwright test e2e/run.spec.ts --project chromium`   |
| As on GitHub Pages   | `GITHUB_ACTIONS=true npm run test:e2e`                     |
| Format, lint, types  | `npm run format`, `npm run lint:fix`, `npm run type-check` |
| Build and look at it | `npm run build`, then `npm run preview`                    |

`npm run check` must pass before a change is finished. A push to `main` runs the same checks and publishes the app.

## Where code goes

ESLint enforces these rules:

- `src/core`, `src/types` and `src/examples` are pure TypeScript. They import nothing from React, Zustand, React Flow, `src/store`, `src/ui` or `src/platform`, and do not use `window`, `document` or `localStorage`.
- `src/store` does not import `src/ui`.

And these are agreed:

- `src/ui` may call pure functions of `src/core`. In `src/core`, only `io` uses `DOMParser`.
- Only `src/platform`, `src/store/library.ts` and `src/store/settingsStore.ts` use storage, files or downloads.
- A document changes only through `edit` or `editGraph` in `src/store/documentStore.ts` with a function of `src/core/model/edit.ts`. Then undo and saving work by themselves.
- Style with Tailwind classes. Colours come from the names in `src/ui/theme/tokens.css`, never as raw values.
- No new runtime dependency without a good reason.
- No `any`, no `@ts-ignore`, no new lint suppressions. Lint allows no warnings.

## Texts in the interface

English, sentence case, no text below 14 px. States are called by their name, never by their id. An error says what is wrong and what to do.

## Tests

- Write the test first and see it fail.
- A feature exists when a browser test completes it through the real interface, beginning on the start screen.
- Browser tests import `test` and `expect` from `e2e/fixtures.ts`, which fails on any error in the console. How the interface is operated is written only in `e2e/app.ts`.
- A new screen, window or state of a screen goes into `e2e/screens.ts`. Then `e2e/accessibility.spec.ts` checks it in both themes; add it to `e2e/controls.spec.ts` too, which presses every control.
- Test algorithms with random input against an independent answer, with a fixed seed: `src/__tests__/helpers/random.ts`.
- Do not get to green by deleting, skipping or weakening a test.

## Adding a kind of machine

1. Add the kind and its label to `src/types/document.ts`. The type checker then lists most places that need it.
2. `src/core/model`: `edit.ts` (an empty document), `labels.ts` (reading and writing labels, hint), `diagnose.ts` (what prevents a run).
3. `src/core/sim`: a family like `finite.ts`, chosen in `engine.ts`.
4. `src/core/io`: `json.ts` checks the fields, `jff.ts` if JFLAP knows the kind.
5. `src/ui`: names in `files.ts`, the start screen in `start/StartScreen.tsx`, the menu Convert in `shell/menus.ts`, the definition in `editor/definition.ts`.
6. An example in `src/examples/index.ts` and a row in `src/ui/help/HelpScreen.tsx`.

## History

The app was rebuilt in ten milestones. [docs/revival/PLAN.md](docs/revival/PLAN.md) is their index, `docs/revival/PROGRESS.md` records what was done and decided.
