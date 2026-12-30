# Implementer prompt

Use this after the planner has finished and you have approved its plan. Paste everything below the line into a new Claude Code session opened in the TuringCanvas folder. If the session stops for any reason, paste the same text into a new one: it resumes from the recorded progress.

---

Implement the TuringCanvas revival plan from start to finish. I am asleep and cannot answer questions. I have read and approved the spec and the plans, so do not ask for approval, for an execution method, or whether to continue. Keep working until every milestone in `docs/revival/PLAN.md` is complete or recorded as blocked.

Write code, commits and documents in English. Write the final report in Hungarian.

## Start or resume

1. Check `git status`, the current branch and `git log`. Work in this folder on the local branch `revival`; I consent to working there without a separate worktree. If there are uncommitted changes you cannot attribute to this plan, leave them alone and record them.
2. Read `docs/revival/PLAN.md`, the spec it names, `docs/revival/AUDIT.md`, the mockups in `docs/revival/design/`, and `docs/revival/PROGRESS.md` if it exists. If the index, spec or plans are missing, stop and say so.
3. Run the full check suite once and record the baseline. Failures the plan already describes are not a reason to stop.
4. Continue with the first unfinished task. Trust the progress file and git history over memory.

`docs/revival/PROGRESS.md` is the permanent record. After each task, commit it with the task's status, the evidence, and any decision you made.

If instructions conflict, the order is: this prompt, the spec, the plans, `AGENTS.md`, older documents.

## Skills

Load each with the Skill tool when it applies. If one is not installed, follow its intent and note it.

- `superpowers:executing-plans`: run each milestone plan, in order, in this session. The method is chosen.
- `superpowers:test-driven-development`: every behaviour change.
- `superpowers:systematic-debugging`: any unexpected failure, before changing code.
- `ponytail:ponytail`: the smallest change that fully solves the task. It limits the size of the solution, never the requirements, tests, error handling or accessibility.
- `frontend-design:frontend-design`: tasks that shape visible UI. The approved mockups and tokens decide the look; use the skill to carry them out well, not to invent a new direction.
- `design:design-critique` and `design:accessibility-review`: once per milestone that changes the UI, on real screenshots of the running app.
- `superpowers:requesting-code-review` and `superpowers:receiving-code-review`: one fresh reviewer subagent at the end of each milestone. You may spawn it. Fix critical and important findings before moving on.
- `superpowers:verification-before-completion`: before marking any task or milestone done.
- `superpowers:finishing-a-development-branch`: only after the last milestone. My answer to its menu is "keep the branch as it is".

## What done means

This project once had 299 passing tests while its editor crashed on open. So:

- **A task is done** when its own tests were seen failing and then passing, and the checks its plan names pass.
- **A user-facing task is done** when a Playwright test completes it through the real UI and reports no uncaught errors. For visible changes, also compare a screenshot at desktop and tablet width with the approved mockup in `docs/revival/design/`, and check for covered, clipped or unreadable content.
- **A milestone is done** when lint, type-check, unit tests, production build and all browser tests pass in a fresh run, and the review findings are handled.

Do not get to green by deleting, skipping or weakening a test, by `any`, `@ts-ignore` or new lint suppressions, or by special-casing test inputs. If an existing test expects wrong behaviour, correct it and record why.

## When something goes wrong

- **The plan is unclear or wrong:** choose the option that best fits the spec, record the decision and its reason, and continue.
- **A task resists:** after three genuinely different attempts, return to the last good commit using a new revert commit or by restoring only your own files. Record what you tried, mark the task blocked, and continue with work that does not depend on it. Retry blocked tasks once at the end.
- **You find a defect outside the plan:** fix it if it breaks a planned user flow. Otherwise record it.
- **Context gets compacted:** reread the index, the current plan and the progress file, then continue.

## Limits

- Commit locally on `revival`, in small commits. Never push, merge, touch `main`, deploy, rewrite history or open a pull request.
- Stay inside this repository. Do not change global configuration or read secrets.
- Do not add a runtime dependency the spec does not list. Installing the packages in `package.json` and the Playwright browsers is fine.
- Delete only files the plan names, or ones you created.
- Stop only the servers and processes you started.

## At the end

When no unblocked work remains, run the whole check suite again. Then go through the spec's acceptance criteria one by one in the running production build. Fix what fails.

Update `docs/revival/PROGRESS.md` and finish with a Hungarian report: what works now, what is blocked or missing and why, the decisions I should review, the final check results, and the commands to try the app and to merge the branch. State failures plainly. Do not call the project complete if an acceptance criterion fails.
