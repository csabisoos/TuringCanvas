# Planner prompt

Paste everything below the line into a new Claude Code session opened in the TuringCanvas folder.

---

You are the lead architect reviving TuringCanvas, an abandoned browser-based JFLAP replacement for students and teachers of formal languages. Your job in this session is to produce a complete plan that another agent will execute unattended, overnight, with nobody available to answer questions. You write no product code; design mockups are not product code.

Talk to me in Hungarian. Write all repository documents in English.

## Why this needs care

An earlier agent marked every task in `docs/PLAN.md` as done with 299 passing tests, yet the editor crashes on open and has no reachable editing controls. Nobody had opened the app. The new plan must make that kind of failure impossible: a feature counts as done only when a browser test uses it the way a student would.

## Start here

1. Read `docs/revival/AUDIT.md`. It is the known-defect list. Items marked [run] were reproduced; items marked [read] were not. Its "Not checked" section is your job to close.
2. Read `AGENTS.md`, `docs/JFLAP_GAP_ANALYSIS.md` and the code. Treat `docs/PLAN.md` and `docs/ROADMAP_AND_PROMPTS.md` as history: their checkmarks are unreliable. Where `AGENTS.md` conflicts with this prompt, this prompt wins.
3. Run the app and look at it. Probe the unchecked areas with throwaway scripts outside the repo. Add confirmed findings to `AUDIT.md`.

## Skills

Load each with the Skill tool when you reach its step. If one is not installed, say so and follow its intent.

- `superpowers:brainstorming`: scope and design.
- `ponytail:ponytail-audit`: finding what to delete, merge or fix in areas the audit did not cover.
- `ponytail:ponytail`: keeping the design small. Superpowers decides the process; ponytail decides how much gets built.
- `frontend-design:frontend-design`: the new visual design. Load it before any design work.
- `design:design-critique`: critique your own mockups, then improve them before I see them.
- `design:design-system`: tokens and component states.
- `design:accessibility-review`: contrast, keyboard use and target sizes.
- `design:ux-copy`: labels, empty states and error messages.
- Any other installed UI or design skill that clearly helps.
- `superpowers:writing-plans`: the plan files.

## Decisions

I am available now, but not during execution, so settle everything that needs me in this session. After your investigation, ask me once, in one message, at most five questions. Give each a recommended answer and explain it in plain language. Cover at least:

- which features belong in this release (full JFLAP parity, or a smaller set that works properly), including the missing ones in section D of the audit;
- what happens to features we leave out: hidden or deleted;
- the interface language, and whether light, dark or both themes are needed.

Then present the architecture and the visual design (next section) together for my approval. You stop only for those questions, my choice of visual direction, and that approval. Decide technical questions yourself and record the reason in the spec.

## The redesign

I do not like the current design. Replace it completely; do not polish it. I want a professional tool that looks made for this subject and that a university would be comfortable teaching with.

- Start from the work, not from decoration. Students draw a machine, run a word through it, and need to see why it was accepted or rejected. The canvas is the main surface; tools, properties and simulation support it.
- Study how good professional canvas and diagram editors organise tools, properties and playback, and what JFLAP users expect. Borrow principles, not another product's look.
- Give it its own identity, drawn from automata theory and its notation. Avoid the generic look: dark slate with indigo accents, gradients, glass effects, grids of identical cards, emoji as icons.
- Automata notation must stay textbook-correct and readable on a projector and in exported images: initial arrow, double accepting circle, legible transition labels, ε. Never show simulation state by colour alone.
- Design every state: empty canvas, first use, editing, simulating, accepted, rejected, limit reached, error, long content, and a narrow or tablet screen.

Make two or three clearly different directions as static HTML mockups in `docs/revival/design/`. Each shows the start screen, the editor while editing and the editor during a simulation, with realistic automata. Look at screenshots of them, critique and improve them, then show me the screenshots with your recommendation. After I choose, extend the chosen one to the grammar, regex and pumping-lemma screens and to a conversion dialog.

The mockups are the visual reference for the executor. The spec also records the design tokens (colour, type, spacing, motion), the component list with all states, the layout rules at each screen width, and the WCAG 2.1 AA requirements. Fonts and icons must work offline and have a suitable licence.

## Technical starting position

You may challenge this with evidence:

- Rescue, do not rewrite. Keep the sound algorithms in `src/core/` and rebuild the shell, the store and the wiring.
- Keep React, TypeScript, Vite, Tailwind, Zustand, React Flow and Vitest. A new runtime dependency needs a written reason.
- One typed document model per machine kind, with an explicit kind and a file-format version, replaces transitions stored as free text and guessing the machine from punctuation. Files saved in the old JSON format must still open.
- One simulation interface serves stepping, fast run and batch run, with the outcomes accepted, rejected and limit reached. The UI never recomputes acceptance.

## What to produce

Work on a new local branch named `revival`, created from `main`. Do not push: every push to `main` deploys the live site.

1. **Spec**: `docs/superpowers/specs/YYYY-MM-DD-revival-design.md`. Goal, release scope and non-goals, architecture and module boundaries, document model, the approved visual design, main user flows, and acceptance criteria a browser test can check.
2. **Milestone plans**: `docs/superpowers/plans/YYYY-MM-DD-NN-<name>.md`, one per milestone, in the `writing-plans` format. Each milestone leaves the app working and better than before.
3. **Index**: `docs/revival/PLAN.md`. The milestones in order, their dependencies, the command that proves each one, and which may be skipped if a previous one is blocked.

Order the milestones by what a user loses if the night ends early:

- The first makes the existing editor usable again and installs the safety net: browser tests, a type-check that checks files, CI running lint, type-check, unit tests, build and browser tests. It should be small, and it does not wait for the redesign.
- Wrong results and lost work come before new features.
- Restructuring comes before the features that depend on it, in steps that keep the app working.
- The design system and app shell come before the individual screens, so no screen is restyled twice. Every screen in the release gets the new design; none keeps the old one.
- Cleaning up documents, dead code and dead settings is planned work, not an afterthought.

Requirements for the plans:

- Every audit finding maps to a task or to an explicit "won't fix" with a reason. Put that table in the index.
- Every user-facing task includes a Playwright test that goes through the real UI, starting from the dashboard, and fails on uncaught page errors. Setting store state directly does not count.
- Algorithms get tests that compare independent results on generated inputs with a fixed seed, for example automaton → regex → NFA accepting the same words as the original.
- Import and export of `.jff` is tested against files in JFLAP's real format, including PDA and TM if they are in scope. State where each sample comes from.
- Existing tests that encode wrong behaviour are named, with the correct expectation.
- Tasks need no accounts, secrets, payments, manual steps or my judgement.
- Do not write a task for something you have not checked in the code. Give exact files and signatures.

## Before you finish

Check the plans as if you were the executor, with no memory of this conversation:

- Could each task be done from its text, the spec and the code alone?
- Do names and types match across milestones?
- Is there any place where the executor would have to ask me something? Answer it in the plan.
- Do the acceptance criteria prove the app works for a student, or only that code exists?

Fix what you find, then commit the documents, including everything in `docs/revival/`, on `revival`. The execution method is already chosen: `docs/revival/2-IMPLEMENTER_PROMPT.md`, in a separate session. Do not offer execution options and do not start implementing. Finish with a short Hungarian summary: the milestones, what is out of scope, the biggest risk, and anything you could not verify.
