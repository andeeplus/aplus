# @andeeplus/aplus

```text
▄████▄   ▄     ▄█████ ██ ▄█▀ ██ ██     ██     ▄█████
██▄▄██ ▄▄█▄▄   ▀▀▀▄▄▄ ████   ██ ██     ██     ▀▀▀▄▄▄
██  ██   █     █████▀ ██ ▀█▄ ██ ██████ ██████ █████▀
```

Agent skills for shipping changes with care: a ship gate before every commit or pull request, a second opinion from a different model, audits that become issues, stacked pull requests, and Gherkin scenarios for every bug. They work in Antigravity, Claude Code, Codex, Cursor, GitHub Copilot, OpenCode and Pi.

## Install

### Antigravity

```sh
agy plugin install https://github.com/andeeplus/aplus
```

Re-run the same command to update. The skills are available as `/<skill>` across the Antigravity CLI, App and IDE.

For a single workspace, clone the repository into `.agents/plugins/aplus`.

### Claude Code

```
/plugin marketplace add andeeplus/aplus
/plugin install aplus@andeeplus
```

Send them as two separate prompts. The skills are then available as `aplus:<skill>`.

### Codex

```sh
codex plugin marketplace add andeeplus/aplus
codex plugin add aplus@andeeplus
```

### OpenCode

Add the plugin to `opencode.json`. OpenCode installs it from GitHub at startup.

```json
{ "plugin": ["github:andeeplus/aplus"] }
```

OpenCode 2 reads the same entry under `plugins`.

### Pi

```sh
pi install git:github.com/andeeplus/aplus
```

### Cursor

Cursor has no install command for a plugin from GitHub. Use one of these:

- **For yourself:** clone the repository into Cursor's local plugins folder, then run **Developer: Reload Window**. The skills appear under **Customize**. Pull the clone to update.

    ```sh
    git clone https://github.com/andeeplus/aplus ~/.cursor/plugins/local/aplus
    ```

    On Teams and Enterprise, an admin must turn on **Allow Local Plugin Imports**.

- **For a team** (Teams and Enterprise): in the Cursor dashboard, open **Plugins & MCPs**, select **Add Marketplace**, then **Import from Repo** with `https://github.com/andeeplus/aplus`.

### GitHub Copilot

```sh
copilot plugin marketplace add andeeplus/aplus
copilot plugin install aplus@andeeplus
```

Run `copilot plugin update aplus` to update.

For a repository, add `.github/copilot/settings.json`. Copilot CLI and the cloud agent both read it:

```json
{
	"extraKnownMarketplaces": {
		"andeeplus": {
			"source": { "source": "github", "repo": "andeeplus/aplus" }
		}
	},
	"enabledPlugins": { "aplus@andeeplus": true }
}
```

## Use it in a project

The skills are generic: they never name a project's commands, branches or paths. They read those from the project:

| Source                                         | Holds                                                                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Project instructions and contribution guidance | Coding rules, the integration branch, the merge method, issue and pull request policy                                   |
| Configuration, scripts, CI and nearby code     | Check commands, test setup, release requirements and existing patterns                                                  |
| `.github/`                                     | Issue forms, `labels.yml` and the pull request template. The github skill's `--init` installs default forms and labels. |

## A development flow

The skills chain into one flow. Each step names the skill that runs it, and each skill hands over to the next. [deliver](skills/deliver/SKILL.md) runs the whole flow for an idea, a ticket or a program of issues.

1. **Decide.** [triage](skills/triage/SKILL.md) checks a ticket is real, finds where it lives and recommends bug, misuse or request. [audit](skills/audit/SKILL.md) does the same for a whole area of code.
2. **Plan.** [define](skills/define/SKILL.md) turns an idea or a ticket into a spec: scope, the code it touches, acceptance scenarios and open decisions. [create-issue](skills/create-issue/SKILL.md) turns the decision or the spec into an issue that stands alone, or an ordered program of them. [gherkin](skills/gherkin/SKILL.md) writes the expected behaviour as scenarios.
3. **Build.** [debug](skills/debug/SKILL.md) proves a bug's root cause with a failing loop. [testing](skills/testing/SKILL.md) picks the test layer and writes the test that fails first.
4. **Gate.** [final-review](skills/final-review/SKILL.md) runs the checks and a scan for workaround leads, then the reviews the agent judges the change needs: tests, code quality, docs and a [second-opinion](skills/second-opinion/SKILL.md), each briefed from the change, the issue and the project instructions alone, with one fix round. It ends with `ready to ship` only when the change meets code-quality's standard, at a `balanced` or `strict` posture, with no counted `easy` or `rework` finding open, or `not ready`, naming any review it skipped and why and any design decision for the user to make. A later run reuses a `ready to ship` verdict while the change is the same.
5. **Ship.** [commit-expert](skills/commit-expert/SKILL.md) writes the commits and release note. [create-pr](skills/create-pr/SKILL.md) opens one PR per issue or per track of grouped issues, stacks dependent work, answers reviews and merges when asked.
6. **Pause.** [handoff](skills/handoff/SKILL.md) writes a note a fresh agent can resume from.

[github](skills/github/SKILL.md) and [atlassian](skills/atlassian/SKILL.md) run the host commands for steps 2 and 5.

[code-quality's standard](skills/code-quality/references/standards.md) guides planning, implementation and review: eight ordered principles, correctness first. [plain](skills/plain/SKILL.md) writes a brief and a primer when an explanation for both audiences is requested.

## Skills

| Skill                                                              | Use                                                                                                                                 |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| [commit-expert](skills/commit-expert/SKILL.md)                     | Commit messages, PR titles, changelog lines and release notes; splitting work into commits                                          |
| [senior-technical-writer](skills/senior-technical-writer/SKILL.md) | Writing and reviewing docs against the code they describe                                                                           |
| [plain](skills/plain/SKILL.md)                                     | Explain a change in everyday words, as a brief and as a primer                                                                      |
| [testing](skills/testing/SKILL.md)                                 | Choosing a test layer and writing tests that can fail                                                                               |
| [gherkin](skills/gherkin/SKILL.md)                                 | Given/When/Then scenarios: every bug's expected behaviour, acceptance criteria, Cucumber feature files                              |
| [second-opinion](skills/second-opinion/SKILL.md)                   | A different agent and model reviews a finished change, read-only, in at most three rounds                                           |
| [final-review](skills/final-review/SKILL.md)                       | Ship gate: the checks, then the reviews the agent picks for the change; a ready or not-ready verdict                                |
| [create-issue](skills/create-issue/SKILL.md)                       | Issues that stand alone: duplicate check, problem and evidence first, programs of ordered issues                                    |
| [create-pr](skills/create-pr/SKILL.md)                             | Open pull requests: one per issue or track, dependent work stacked, reviews answered, merged only when asked                        |
| [atlassian](skills/atlassian/SKILL.md)                             | Bitbucket pull requests and pipelines, Jira issues, an optional board, Confluence pages, through atlassian-cli or twg               |
| [github](skills/github/SKILL.md)                                   | Issues from validated draft files, pull requests and stacks with gh-stack, an optional project board, checks and reviews through gh |
| [audit](skills/audit/SKILL.md)                                     | Audit an area into local notes, turn findings into issues, carry them through to merged PRs                                         |
| [deliver](skills/deliver/SKILL.md)                                 | Take an idea, a ticket or a program of issues to pull requests ready to merge, running the other skills in order                    |
| [define](skills/define/SKILL.md)                                   | Turn an idea or a ticket into a spec: problem, scope, code touched, Gherkin acceptance, open decisions                              |
| [triage](skills/triage/SKILL.md)                                   | Decide what to do with a ticket: is it real, where does it live, bug, misuse or request                                             |
| [debug](skills/debug/SKILL.md)                                     | Find a bug's root cause with a loop that fails, then fix it behind a regression test                                                |
| [handoff](skills/handoff/SKILL.md)                                 | Pause work into a note a fresh agent can resume from                                                                                |
| [code-quality](skills/code-quality/SKILL.md)                       | Strict check of the current branch's changes for correctness, workarounds and maintainability; final-review's code-quality reviewer |

## Versions

Merging a change with a changeset to `main` opens or updates a release PR; merging that PR tags the version. [CHANGELOG.md](CHANGELOG.md) records what changes in each release.

## License

[MIT](LICENSE). Vendored files keep their own license beside them.
