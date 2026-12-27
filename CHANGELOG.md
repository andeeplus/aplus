# Changelog

## 0.2.3

### Patch Changes

- 7f50b5f: Install aplus in Antigravity from this repository.

## 0.2.2

### Patch Changes

- b877298: atlassian: fall back to the Teamwork Graph CLI (`twg`) when atlassian-cli is not logged in, in the skill and in its issue and stack scripts.

## 0.2.1

### Patch Changes

- 9b8aec8: audit: `new-audit.mts --find` skips files in the audit dir, such as a `.DS_Store`, instead of failing with `ENOTDIR`.

## 0.2.0

### Minor Changes

- 113b31b: code-quality: review against an ordered standard of eight principles (correctness first, long-term vision, no workarounds, no unneeded complexity, easy to change and solid, independent modules, soft domain-driven design, orthogonality whenever possible), with a language-agnostic workaround checklist, judged by intent so a construct used as real behaviour is no finding, and a proportionality check. It applies to what a change adds or rewrites and to earlier unreleased work of the same workstream, never asks a change to retrofit code from before it, and has a `balanced` and a `strict` posture. define, debug and deliver link to it.

    audit: apply code-quality at the standard's `strict` or `balanced` posture, with the audited area as the change and its workstream, and pass the posture on to deliver.

### Patch Changes

- 113b31b: create-pr: brief a stack's second opinion with each layer's issue or slice of the spec, and re-run each changed layer's gate with the layers below as its workstream
- 113b31b: deliver: park an issue when the gate stops on a design decision, drafting the decision with its options; the gate fixes rework inside the change, and only out-of-scope findings and decisions become drafts. A track's gate is briefed with the posture, the second-opinion harness and the program's earlier unreleased work
- 113b31b: final-review: pass `ready to ship` only when the checks are green and no counted `easy` or `rework` finding and no design decision is open, so the change meets code-quality's standard. Reviewers and the second opinion start from the change, the issue, spec or request, and the project instructions alone. Rework is fixed in the change, and a design decision ends the gate with options for the user. Findings apply only to the change's scope, which includes earlier unreleased work of the same workstream, at a `balanced` (default) or `strict` posture stamped with the verdict, and the gate ends in bounded steps: one fix pass, one re-check, with a fresh scan, where only findings the fixes introduced, `easy` or `rework` findings left unfixed, and correctness bugs or workarounds in the change, fixed then, count, and the second opinion's rounds. A stamped `not ready` is not reused, a review runs again once the change has changed since it last ran, and a caller can defer a named review. A new `scan` command lists added lines that match TypeScript and JavaScript workaround patterns, as leads for the quality reviewer; a project tunes them, or adds patterns for another language, in `.final-review-scan`, read at the merge base.
- 113b31b: final-review: stop reusing a stamp after a tracked file changes when the gate runs from a subdirectory, measure an untracked link or nested repository without failing, leave lockfiles out of `facts` while the stamp still covers them, count a new `.txt` file as source and a license file as prose, keep a separate stamp per worktree on a detached HEAD, stamp a branch named like an earlier branch's folder, such as `fix` after `fix/thing`, never read a pipe or other special file, run in the directory it is started from rather than an inherited `INIT_CWD`, and print the shared lockfile list with `gate.mts locks`
- 113b31b: second-opinion: brief the reviewer with the issue, spec or request, the posture and the project's instructions instead of the author's own review, give rounds 2 and 3 only the earlier findings and where each was fixed, use final-review's finding classes, and look for symptoms hidden instead of fixed

## 0.1.14

### Patch Changes

- d67471e: audit: execute a program in deliver's tracks, and keep audits in the primary checkout so every worktree shares one and removing a worktree keeps it
- d67471e: create-pr: open one PR per issue, or one per track when deliver groups a program's issues
- d67471e: deliver: ship a program in tracks, groups of about three issues that each open one PR with each issue as its own commits, from a plan the user confirms once; the gate runs once per track, or after each issue with issue gates
- d67471e: final-review: accept a commit as the base, so a track's issue gates review one issue at a time
- d67471e: handoff: write notes to `handoffs/<branch>.md` under the audit dir (default `.audit`), shared by every worktree; the note script asks to gitignore the dir when needed, and `--list` finds notes on pick-up

## 0.1.13

### Patch Changes

- c515ce5: second-opinion: run Cursor reviews with agent, keep the selected harness and model together, and ask before using a fallback
- c515ce5: second-opinion: read the reviewer list from the main checkout when run in a linked worktree, and ask the user which model reviews rather than choosing one itself

## 0.1.12

### Patch Changes

- ce724eb: deliver: draft only issues that do not exist yet; a ticket on the tracker is that issue, so delivering it reviews the spec and builds it
- f6cd413: deliver: publish missing acceptance as an edit of the ticket, so the next run sees it

    define: show the whole edited body in a scratch file

- 1fdcb9f: github: edit an issue body from a scratch file

    atlassian: the same for a Jira description

- 2fac09f: deliver, final-review, create-pr: run one second opinion over all layers of a stack before its PRs open, instead of one per layer

## 0.1.11

### Patch Changes

- f5374a1: audit: run each issue in its own subagent from its audit excerpt, and ask once which harness and model gives the second opinion when none is configured
- f5374a1: final-review: run the checks, then only the reviews the change needs among tests, code quality, docs and a second opinion, say why any is skipped, and reuse a verdict while the change is the same
- f5374a1: deliver: remove a clean, pushed worktree after its pull request opens, keeping its branch and any worktree a harness manages

## 0.1.10

### Patch Changes

- 1c12489: audit: claim an issue before reading its entries or starting its subagent, so another agent sees it is taken

    deliver: set an issue in progress and assign the logged-in user before creating its branch or changing code, and leave one another agent already has

    github, atlassian: read the current status, set in progress before implementation starts, and assign the logged-in user

## 0.1.9

### Patch Changes

- 97bf7a0: audit: find the audit with a script and ask the user where it is, or whether to work from the tracker's issues, when it is missing
- 97bf7a0: github, atlassian: read the board and statuses from the project's instructions first, and offer to record them there once asked

## 0.1.8

### Patch Changes

- 4ad1c26: deliver: build each issue of a program in a fresh subagent and keep only its output block, so long audit runs stay small

## 0.1.7

### Patch Changes

- a330592: final-review: leave lockfiles out of every reviewer's diff, and give the second opinion its diff as a file, not in the prompt

## 0.1.6

### Patch Changes

- c6e0c5e: code-quality: treat orthogonality as a preference unless the user asks to treat it as blocking, and do not unmix a project that already mixes concerns
- c6e0c5e: github: move an issue on a project board when the repository has one, after one question about its statuses, and set done only when the PR merges

    atlassian: the same for a Jira board; creating an issue does not need one

    deliver: ask that question once when a board exists, then move the issue as the host skill says

- d4157b4: github: install a default pull request template with --init, and run --init when the project has none
- 10dcb21: audit: ask the issue size (finding, pr or outcome) and group drafts to it, and link each draft to its audit entries locally

    create-issue: let the user pick the issue size, finding, pr or outcome, and carry the intent, leaving the steps to whoever builds it

    deliver: ship an issue too big for one pull request as a stack, one branch per slice

    define: split work at the issue size the user picks

- c6e0c5e: second-opinion: run a listed `*-fast` reviewer as set, and refuse a fast id only when the agent picks the model

## 0.1.5

### Patch Changes

- d04e654: Install aplus in GitHub Copilot from this repository.

## 0.1.4

### Patch Changes

- c6abc08: senior-technical-writer: explain project terms when the intended reader needs their meaning
- c6abc08: final-review: count a deferred rework as logged once its issue is agreed, or drafted for review after the PR

    deliver: open the PR with out-of-scope rework drafted, and park work that is still not ready

- c6abc08: create-pr: name the branch type/ticket-slug, so feat, fix, refactor and the other types carry the issue key
- c6abc08: code-quality: apply DRY to shared knowledge, and ETC by the concrete change a design makes easier

    define: use the shared design principles when assessing options

    debug: choose the fix using those principles

- c6abc08: plain: explain a change as a brief and a primer, adding only the context the reader needs
- c6abc08: debug: test hypotheses from evidence, investigate restart effects, and keep related fixes within scope
- c6abc08: define, create-pr, deliver, commit-expert, final-review, testing, github, atlassian and senior-technical-writer: follow project instructions, configuration and existing conventions without requiring an AGENTS.md or project skill
- c6abc08: create-pr: push and open once asked, and take an unstated policy from the project

    atlassian: use recent comparable work when several targets remain

    deliver: resolve the target, merge method and branch name without a further question

- c6abc08: senior-technical-writer: say what a code comment carries, and treat a comment the code contradicts as drift
- c6abc08: code-quality: mark the imported entry point with metadata.vendored so only that flag keeps its source shape, and note the source revision and local modifications on its license

## 0.1.3

### Patch Changes

- ad94790: audit: choose where the audit files go with `APLUS_AUDIT_DIRS`, and mirror them to a notes vault per project with `{project}`
- ad94790: second-opinion: read the reviewers and API keys from `APLUS_SECOND_OPINION_*` variables

## 0.1.2

### Patch Changes

- 2ffd145: audit: run the program's issues through deliver, automatically, issue after issue with every gate, and end with the drafts for deferred findings for the user to approve
- 2ffd145: define: turn an idea or a ticket into a spec with its scope, the code it touches, Gherkin acceptance criteria and the decisions to make first
- 2ffd145: deliver: take an idea, a ticket or a program of issues to pull requests ready to merge. For a new ticket or idea, triage or define runs first and the user reviews the spec and its issue drafts; then the build, final-review and the PR run automatically, issue after issue, asking only before a dangerous action. An issue that cannot go on is parked and the run continues. The run ends with the drafts for deferred findings in its output, created once the user approves them.

## 0.1.1

### Patch Changes

- 97928b9: atlassian: fill in Bitbucket's `.bitbucket/pull_request_template.md`, and give Jira issues the default form sections when the project lists none
- 88c7f69: github: install default issue forms and labels with `create-issues.mts --init` when a repository has none
- bfaad65: second-opinion: allow an optional third round that checks the fixes from round 2

## 0.1.0

The first set of skills.
