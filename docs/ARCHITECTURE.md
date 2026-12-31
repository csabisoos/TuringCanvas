# Architecture

A document is a plain object. Pure functions in `src/core` change, run and convert it. Stores in `src/store` hold the open one and save it. `src/ui` shows it.

```
src/types/      shared types; document.ts describes every kind of file
src/core/       pure TypeScript
  model/        editing, labels, problems of a drawing, geometry of the notation
  sim/          running machines
  conversions/  from one kind to another, step by step
  grammar/      parsers, normal forms
  regex/        regular expressions
  pumping/      the pumping lemma games
  layout/       arranging states
  io/           json.ts jff.ts svg.ts tikz.ts
src/examples/   example documents
src/platform/   file picking, downloads, PNG
src/store/      documentStore.ts sessionStore.ts settingsStore.ts library.ts
src/ui/         one folder for each screen, components/ and theme/ for all
e2e/            browser tests
tests/fixtures/ sample files
```

ESLint checks the direction of the imports (`eslint.config.js`).

## Documents

`src/types/document.ts` has seven kinds: `fa`, `pda`, `tm`, `mealy`, `moore`, `grammar`, `regex`. The first five are graphs with states, transitions, notes and tests.

These always hold. `src/core/model/edit.ts` keeps them, `src/core/io/json.ts` checks them in a file:

- between two states there is at most one transition in each direction, with one or more labels, none twice
- both ends of a transition exist
- there is at most one initial state
- the labels of a Turing machine have one entry for each tape
- only a Moore state has an output; a missing one was not set yet, `''` is ε

Inside the app ε is the empty string or list. The letters ε and λ exist only in text that people read or type; `src/core/model/labels.ts` translates. Text that cannot be read never enters a document.

Older algorithms work on nodes and edges (`src/types/ui.ts`). `src/core/model/adapters.ts` translates.

## Running

`createSimulation` in `src/core/sim/engine.ts` is one breadth-first engine for all machines. Each family (`finite.ts`, `pushdown.ts`, `turing.ts`, `transducer.ts`) says what the next configurations are. Stepping, running and testing many words all use it, so they cannot disagree.

- One step applies one transition in every live branch. A configuration that was seen before is not followed again, so ε-loops end.
- `rejected` means that every branch was followed. `limit` means that the engine stopped early; `extend` lets it go on. The interface then says "No result yet".
- Turing machines accept on entering an accepting state.
- Stacks and tapes are linked cells that branches share, so long runs stay cheap.

## Conversions

A conversion is a function from a document to a `Conversion` (`src/core/conversions/steps.ts`): either a reason why it is not possible, or the steps, each with an explanation and marks, and the result. `src/ui/conversions/ConversionDialog.tsx` shows any of them. The result opens as a new file. Large results are refused with a reason instead of blocking the page.

## Stores

- `documentStore`: the open document with undo and redo (100 steps). `edit(recipe, { merge })` is the only way to change it; edits with the same `merge` key in a row are one step.
- `sessionStore`: tool, selection, run, open window. Never saved.
- `settingsStore`: theme, grid, speed of playback.
- `library`: the files in `localStorage`, one key for each file and an index. Saved half a second after an edit and at once when the page goes away. If another tab changed the file meanwhile, the app goes on with a copy. If the browser refuses to store, the header says so.

## Interface

`src/App.tsx` chooses the screen by the address: `#/`, `#/file/<id>`, `#/pumping/regular`, `#/pumping/context-free`, `#/settings`, `#/help`. Only the start screen is in the first script; `src/ui/screens.ts` loads the others on demand, and in the background once the page is complete.

React Flow gives the canvas: moving, zooming, dragging and selecting states. Transitions are drawn by the app (`src/ui/canvas/TransitionEdge.tsx`), and connecting is a small state machine (`src/ui/canvas/connect.ts`), because loops and drawing with two taps need it. While a state is dragged, positions live in the canvas; the document gets them on release.

`src/core/model/notation.ts` holds the geometry of the notation. The canvas, the drawings in windows and the SVG export use it, so they look the same.

Colours and fonts are defined in `src/ui/theme/tokens.css` for the light and the dark theme. A unit test checks the contrast of every pair in use.

## Offline and publishing

`vite-plugin-pwa` makes a service worker that stores all files at the first visit. A new version takes over at the next one. The app lives under `/` locally and under `/TuringCanvas/` on GitHub Pages; `vite.config.ts` decides by `GITHUB_ACTIONS`.

## Why

The decisions and their reasons are in the [design](superpowers/specs/2026-12-31-revival-design.md) and in `docs/revival/PROGRESS.md`.
