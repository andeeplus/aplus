---
name: final-review
description: Ship gate for a finished change. It runs the project's checks and a scan for workaround leads, then the reviews the change needs, from tests, code quality, docs and a second opinion, and ends ready to ship only when the change meets the standard with no counted `easy` or `rework` finding open, or not ready. Use for a final review, to run the gates, to ask whether work is ready to ship, or before a commit or PR. Asking ready to ship is a verdict, not a request for every review.
---

# Final review

The last gate before a commit or pull request. Run it end to end without asking; the user reads one verdict, and `ready to ship` means the change meets the standard as its counted findings show, not only that the checks are green.

## Rules

- **Judge against the standard:** [code-quality's standard](../code-quality/references/standards.md), correctness first, at the posture the caller or user sets, `balanced` by default or `strict`. Choose it once, at the start; the stamp keeps it.
- **Review the change, not the repository.** Findings apply to [the change's scope](../code-quality/references/standards.md#scope).
- **End in bounded steps:** one fix pass, one re-check with its in-place fixes, and the second opinion's at most three rounds, then the verdict. No step starts another round.
- **Brief each reviewer from the source.** Every reviewer, and the second opinion's first round, starts from the change, the issue, spec or user request it answers, and the project instructions alone, because an account of the build anchors a review.
- **Send design decisions to the user.** A design decision is a choice between designs that differ in contract, data shape, ownership, dependencies or user-visible behaviour. When the change needed one that the issue, spec and project rules do not settle, or a review surfaces one, report the options with their trade-offs and end `not ready`. The user's answer joins the spec for the next run.

## Change

Run the gate from the repository root. A run from a subdirectory is a gate scoped to that subtree: its commands, scan and stamp measure only that subtree. The change under review is all three of the commands below, each ending in `"${LOCKS[@]}"` so lockfiles, which a package manager writes, stay out of every diff and list. `LOCKS` comes from the one lockfile list, [scripts/lockfiles.mts](scripts/lockfiles.mts), through `gate.mts locks`; run the lines in one bash or zsh invocation, so `LOCKS` is set for each command. Drop it only when the user asks for lockfiles.

```bash
LOCKS=(); while IFS= read -r spec; do LOCKS+=("$spec"); done < <(node --experimental-strip-types <this skill's folder>/scripts/gate.mts locks)
git diff origin/<base>...HEAD -- . "${LOCKS[@]}"
git diff HEAD -- . "${LOCKS[@]}"
git ls-files --others --exclude-standard -- . "${LOCKS[@]}"
```

- the branch diff against its base: run `git fetch` first. The base is the project's integration branch, or, for a stacked PR, the branch below it. A caller may name a commit instead, such as the one before an issue's commits; use it as is, without `origin/`;
- uncommitted changes;
- untracked files, which skip gitignored ones.

## Reviews

The checks always run. After them, run the reviews the change needs, and skip the rest. Read the change and decide, as a senior reviewer would: spend a review where it can find something.

| Review           | Worth running when the change                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests`          | adds or changes behaviour, or a test; skip for a typo, a comment or a rename the existing tests cover                                                                |
| `quality`        | adds or moves logic, a branch, an abstraction or a module, or has a scan hit; skip for a one-line or mechanical change without one                                   |
| `docs`           | changes a contract, an option, a command, user-visible text, or a folder that has a README; skip when nothing a reader sees moved                                    |
| `second-opinion` | alters a public contract, a schema or a config format, touches security, persistent data, concurrency or boundary errors, or needed a design decision while building |

`facts` reports the change's size as advice. A large change rarely skips a review; a small one often skips most. Skip a review this conversation already did on this exact change; a change since then runs it again. A caller may defer a named review, such as the second opinion for a layer of a stack: when the change needs it, skip it with the deferral as its reason; otherwise give the usual reason.

Asking whether work is ready to ship, or to run the gate before a commit or PR, asks for a verdict. It does not ask for every review. Run all four only when the user (or caller) names every review, all four, or the full set.

A skipped review needs a one-line reason a reader can check, such as `rename of a private helper; its tests cover it`. One reason covers the reviews skipped together.

## Findings

Each reviewer returns findings with `file`, `line`, `summary` and `class`:

- `easy`: a quick fix inside the change that needs no design decision. Quick nits and a missing release note count.
- `nit`: real, but not quick, and it changes no behaviour. Nits never block.
- `rework`: a violation of the standard, in the change's scope, that shapes its design or behaviour, such as a case it gets wrong or a workaround. Its fix may reach files outside the diff; it is still part of the change.

A problem outside the change's scope, whatever its class, goes on its own line, once, for an issue or an audit. It never blocks.

## Script

```sh
node --experimental-strip-types <this skill's folder>/scripts/gate.mts facts --base <ref>
node --experimental-strip-types <this skill's folder>/scripts/gate.mts scan --base <ref>
node --experimental-strip-types <this skill's folder>/scripts/gate.mts locks
node --experimental-strip-types <this skill's folder>/scripts/gate.mts read --base <ref> [--all] [--posture <balanced|strict>]
node --experimental-strip-types <this skill's folder>/scripts/gate.mts write --base <ref> --verdict "<ready to ship|not ready>" --reviews <all|none|list> [--posture <balanced|strict>] [--reason "<one line>"]
```

`<ref>` is the base from Change. The stamp is the verdict for this exact change, lockfiles included, and posture, kept outside the tree: one per branch, shared by every worktree, or one per worktree on a detached HEAD. `list` is names from the Reviews table, separated by commas. `--posture` defaults to `balanced`.

- **facts** prints the files and lines changed, lockfiles excluded, and `small: yes`, or `small: no` with what makes it more: over 4 files or 60 lines, a new source file, a binary, a copy, or a move across directories. A new test or prose file is not new source.
- **scan** prints `patterns:` with the pattern names it uses, then each added line that matches one, as `file:line`, the pattern names and the line, trimmed to 200 characters, then `hits: <count>`. It skips lockfiles, prose such as Markdown, and the scan file below. The default patterns target TypeScript and JavaScript: timers, numeric timeouts, retries, swallowed errors, suppression comments, type escapes, patches of globals and dependencies, magic accessors and `TODO`-style markers. A project in another language adds its own patterns in the scan file.
- **locks** prints the pathspecs that leave lockfiles out, one per line.
- **read** prints a `ready to ship` stamp's verdict, the reviews that ran, the posture and the reason, and exits 1 when there is none for this change. With `--all`, a stamp that skipped a review does not count; at `strict`, a `balanced` stamp does not.
- **write** stamps the verdict, the reviews that ran and the posture. It refuses to skip a review without `--reason`.

A project tunes the scan with a `.final-review-scan` file at its root. `scan` reads it at the merge base, so a change cannot loosen its own scan, and prints a `note:` line when the change edits it. Each line is `name = regex` or `name = /regex/flags`, without the `g` or `y` flag: a new name adds a pattern, a default's name replaces it, and `name =` alone drops it. A line starting with `#` is a comment. A line that breaks these rules fails the scan with its line number.

## Flow

Every verdict is stamped with `write` before the run ends.

1. **Stamp.** After the fetch, run `read` with the posture, and with `--all` only when the caller or the user asked for every review. When it exits 0, report its verdict, with the reviews, the posture and the reason, and stop.
2. **Checks.** Read project instructions, build and test scripts, and CI configuration to identify the required checks. Run the project's local gate: lint, typecheck and tests (its pre-commit or fast CI gate, where it has one). Also run any slower suite, such as end-to-end tests or a drift check, whose area the change touches, as the project's docs describe. A red result means `not ready`: go to step 8. Do not format by hand; format-on-save and the hooks own formatting.
3. **Choose.** Run `facts` and `scan`, then pick the reviews as Reviews says. With none picked, write the release note the project requires, if it is missing, with [commit-expert](../commit-expert/SKILL.md#release-notes), and go to step 8.
4. **Review in parallel.** In one message, launch a read-only subagent for each chosen review among tests, quality and docs. A subagent cannot invoke a skill by name, so each prompt holds exactly:

    - the base ref and the scope's commands from Change, with this skill's folder resolved, not a diff: the reviewer runs them and reads the changed files in the repository;
    - the issue, spec or user request the change answers, as its text or location, and any design decision the user settled;
    - the earlier unreleased commits or PRs of its workstream, when the caller names them;
    - the posture;
    - the paths of the project instructions, and the absolute path of the skill file to apply (resolve the links below against this skill's folder);
    - for quality, the `scan` command, with this skill's folder resolved;
    - the review's Also checks, below, and the format from Findings.

    | Review    | Apply                                                          | Also checks                                                                                                                                                                                                              |
    | --------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
    | `tests`   | [testing](../testing/SKILL.md)                                 |                                                                                                                                                                                                                          |
    | `quality` | [code-quality](../code-quality/SKILL.md)                       |                                                                                                                                                                                                                          |
    | `docs`    | [senior-technical-writer](../senior-technical-writer/SKILL.md) | The project's comment conventions. Where a folder whose behaviour changed has a README, it and any index that lists it are updated. A user-facing change has the release note the project requires, such as a changeset. |

5. **Fix once.** In one pass, fix in the change, rather than report back, every `easy` and `rework` finding whose fix needs no new design decision and does not depend on how an open one is settled, and hold the rest for the verdict; write a missing release note with [commit-expert](../commit-expert/SKILL.md#release-notes). Do not commit.
6. **Re-check.** Run step 2 and `scan` again, then re-run only the reviewers whose findings you fixed, with the same prompt; judge each new scan hit yourself, as a lead, against the [workaround checklist](../code-quality/references/workarounds.md). A finding counts when the fixes introduced it, when it is an `easy` or `rework` finding still unfixed from step 4, or when it is a correctness bug or a workaround in the change's scope: fix a correctness bug or workaround now, unless its fix needs a design decision, and run step 2 once more, with no further review. List any other new finding under Left, where it does not block.
7. **Second model**, when chosen. With the checks green, invoke the [second-opinion](../second-opinion/SKILL.md) skill by name and run it on the same base, with the round 1 notes it asks for, the posture included. When the caller names a harness and model, pass them as `--harness` and `--model`. It reviews the change as built, even while a design decision is open, and uses the same classes. Verify each of its findings, then handle it as step 5 says. A stack's caller defers it and runs it once over the whole stack ([stacks](../create-pr/references/stacks.md)).
8. **Verdict.** Stamp it with the reviews that ran and the posture, and, when a review was skipped, the reason, such as `checks red` or the reason from step 3; then end with exactly one of:

    - `ready to ship`: every check is green, and no design decision and no counted `easy` or `rework` finding is open.
    - `not ready`: anything else.

## Output

```
<ready to ship | not ready>
Reviews: all | <those that ran>; skipped: <reason>; posture: <balanced | strict>
Decide: none, or one line per design decision: <decision>: <option> (<trade-off>) | <option> (<trade-off>)
Left: none, or one line per finding, rework first, then nits: <file:line>: <class>: <summary>
Out of scope: none, or one line per finding: <file:line>: <class>: <summary>
```
