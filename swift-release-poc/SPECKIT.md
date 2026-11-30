# Spec-kit guide (plain English)

Spec-kit is how we build each POC step by step: **describe the POC → plan it → split it into
tasks → check the plan → build it**. Each step is a slash command you type in Claude Code. Each
command writes or updates files in `specs/<number>-<name>/`, so you can read and edit them before
the next step.

You stay in control: run one command, read what it produced, then run the next.

---

## Before you start

1. Open a terminal in the project folder and start Claude Code there:
   ```bash
   cd /mnt/d/ELC_App_POC/swift-release-poc
   claude
   ```
2. Every POC gets its own folder, for example `specs/001-databricks-app-baseline` (POC 1) and
   `specs/002-frontend-foundation` (POC 12).
3. The project rules live in `.specify/memory/constitution.md`: synthetic data only, stop billed
   resources after each session, deploy only through the bundle and CLI, tests and evidence for
   every POC. Every command checks against them.

---

## The order to follow

```
(once)  /speckit-constitution
   1.   /speckit-specify     what we want to prove
   2.   /speckit-clarify     (optional) answer open questions
   3.   /speckit-plan        how we will build it
   4.   /speckit-checklist   (optional) extra quality checklist
   5.   /speckit-tasks       the to-do list
   6.   /speckit-analyze     check everything fits; fix issues
   7.   /speckit-implement   build it, a few phases at a time
   8.   /speckit-converge    (optional) find anything still missing
```

Steps 1, 3, 5, 6 and 7 are the normal path. Run the optional ones when needed.

---

## What each command does

### `/speckit-constitution` (once per project; already done)
- **What**: writes the project's ground rules (the "constitution").
- **When**: only when a rule itself must change.
- **Example**: `/speckit-constitution Allow POCs that are not in the tracker if the team agrees`

### 1. `/speckit-specify <description>`
- **What**: turns your description into a **spec**: what the POC must prove, user stories,
  requirements and success criteria (how we know it PASSED). It describes no code or technology,
  only the goal.
- **Creates**: `specs/<NNN-name>/spec.md` and `checklists/requirements.md`.
- **Example**:
  `/speckit-specify POC 2 – Writable Lakebase: save a decision, signature, audit row and queue message in one transaction, with version locking, on synthetic data`
- **You do**: read `spec.md`; it may ask you up to 3 questions.

### 2. `/speckit-clarify` (optional)
- **What**: asks up to 5 short questions about unclear parts of the spec and writes your answers
  back into it.
- **When**: when the spec has open points or you're unsure about scope.

### 3. `/speckit-plan`
- **What**: decides **how** to build it: technology, design, data model, API contracts, and a
  check against the project rules.
- **Creates**: `plan.md`, `research.md` (decisions and why), `data-model.md`, `contracts/`
  (API/UI agreements) and `quickstart.md` (how to run and check it).
- **You do**: read `plan.md`; look for ⚠️ marks (rule conflicts).

### 4. `/speckit-checklist <topic>` (optional)
- **What**: makes an extra review checklist for a topic (security, UX, performance…) that checks
  whether the spec is well written.
- **Example**: `/speckit-checklist security`

### 5. `/speckit-tasks`
- **What**: breaks the plan into a numbered **to-do list** (T001, T002…), grouped into phases:
  Setup → Foundation → one phase per user story → Polish. Tests come before the code they test.
  `[P]` means the task can run in parallel.
- **Creates**: `tasks.md`.

### 6. `/speckit-analyze`
- **What**: a **read-only health check** across spec, plan and tasks. It finds gaps,
  contradictions, missing tests and rule violations, each with a severity: CRITICAL, HIGH,
  MEDIUM or LOW.
- **Rule**: **0 CRITICAL issues are required before implementing.** Fix them (ask Claude to apply
  the suggested edits), then run analyze again.
- **Changes nothing by itself.**

### 7. `/speckit-implement [which phases]`
- **What**: builds it, writing code and tests by working through `tasks.md` and ticking each task
  `[X]`.
- **Tip**: do it in **batches** so you can review in between. `tasks.md` suggests the batches at
  the end. Examples:
  - `/speckit-implement Phases 1-3 (setup, foundational, US1)`
  - `/speckit-implement Phase 4 only (US2)`
  - `/speckit-implement Phase 7 (deploy + verify), then run scripts/teardown.sh stop`
- **After each batch**: check that the tests pass, try it, and commit.

### 8. `/speckit-converge` (optional)
- **What**: compares the code with spec, plan and tasks, and **adds any missing work** as new
  tasks so implement can finish it.
- **When**: after implementing, if you think something was skipped.

---

## A full POC, start to finish

| Step | Type | You check |
|---|---|---|
| 1 | `/speckit-specify POC 2 – …` | `spec.md`: is the goal right? Are the PASS criteria measurable? |
| 2 | `/speckit-plan` | `plan.md`: is the design sensible? Any ⚠️? |
| 3 | `/speckit-tasks` | `tasks.md`: is anything missing? |
| 4 | `/speckit-analyze` | 0 CRITICAL? If not, ask Claude to fix, then rerun |
| 5 | `/speckit-implement Phases 1-3` | Tests pass; try it locally; commit |
| 6 | `/speckit-implement <next phases>` | Same; repeat until done |
| 7 | Deploy + verify (see `DEPLOY.md`) | `evidence/verify-*.md` PASS |
| 8 | `scripts/teardown.sh stop` | **Always**: the app costs money while running |
| 9 | Fill `evidence/OUTCOME.md`, commit, open a PR | PASS / PARTIAL / FAIL recorded |

---

## Good habits

- **One POC = one folder = one git branch** (for example `003-writable-lakebase`).
- **Read each file before the next command.** It's cheaper to fix a spec than to fix code.
- **Don't skip `/speckit-analyze`.** It catches problems before any code is written.
- **Implement in small batches** and commit after each one.
- **Stop billed resources** at the end of every session (`scripts/teardown.sh stop`).
- **Evidence lives in `specs/<NNN-name>/evidence/`**: verify results, findings, OUTCOME.md.
  Emails are masked and secrets are never written.
- **Lost?** Look at `tasks.md`: `[X]` is done and `[ ]` is still to do.

## Where things are

| File | What it is |
|---|---|
| `.specify/memory/constitution.md` | Project rules |
| `specs/<NNN-name>/spec.md` | What we're proving |
| `specs/<NNN-name>/plan.md` | How we build it |
| `specs/<NNN-name>/tasks.md` | To-do list with progress |
| `specs/<NNN-name>/evidence/` | Proof: verify results, findings, outcome |
| `DEPLOY.md` | Deploy, verify and stop commands |
| `SPECKIT.md` | This guide |
