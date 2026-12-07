# Teamwork Graph CLI

`twg` is the fallback when `atlassian-cli auth test` fails ([SKILL.md: Pick the CLI](../SKILL.md#rules)). Jira and Confluence use its OAuth login, and Bitbucket its own Bitbucket token ([setup](setup.md#teamwork-graph-cli)). The commands below match the ones in [jira.md](jira.md), [confluence.md](confluence.md) and [bitbucket.md](bitbucket.md), and those files' rules still apply.

- **JSON:** add `-o json --output-summary none` to a command whose output you read. It prints `{ "apiVersion", "command", "data" }` on stdout, or `{ "ok": false, "error" }` on failure.
- **Flags:** `twg help describe "<command>"` lists a command's flags and output fields. Read it before you use a flag that is not shown below.
- **Exit 77** means the login is missing or expired: follow the `remediation` the error prints, such as `twg login --force` or `twg setup bitbucket`.

## Jira

`<P>` is the Jira project key.

```sh
twg jira workitem query --jql 'project = <P> AND text ~ "<key words>"'      # look for a duplicate
twg jira workitem field create-metadata --space <P> --type <type>          # required and custom fields
twg jira workitem create --space <P> --type <type> --summary "<title>" --description-file <scratch>/issue.md --description-format markdown --labels <label>
twg jira workitem create … --parent <epic key>                                # a program's change
twg jira workitem link workitem --id <blocker> --target-id <blocked> --link-type-id Blocks
twg jira workitem link query --issue-id <blocked>                             # confirm it reads "is blocked by <blocker>"
twg jira workitem comment create --issue-id <key> --body "<text>" --body-format markdown
twg jira workitem update --id <key> --description-file <scratch>/issue.md --description-format markdown
twg jira workitem get <key>                                                   # current status, before a transition
twg jira workitem transitions query --id <key>                                # the statuses it can move to
twg jira workitem transition --id <key> --transition-id "<status>"
twg jira workitem update --id <key> --assignee me                             # take it, when set in progress
twg jira board query --project <P>                                            # the boards
twg jira space status query --id-or-key <P>                                   # the statuses
```

## Confluence

```sh
twg confluence search query --cql 'space = <KEY> AND title ~ "<words>"'     # find a page first
twg confluence content get <page id> --detail full --format html             # read it
twg confluence content body-formats html                                     # the body format; read before any write
twg confluence content create --space-id <KEY> --parent-id <page id> --content-type page --title "<title>" --body-file <scratch>/page.html --format html --ack-body-formats --yes
twg confluence content get <page id> --draft --detail full --format html     # before an update: the body and its snapshotToken
twg confluence content update <page id> --snapshot-token <token> --body-file <scratch>/page.html --format html --ack-body-formats --version-message "<what changed>" --yes
twg confluence content labels add --id <page id> --label <adr|rfc|spec>
twg confluence content comments list --id <page id>
twg confluence content comments reply --comment-id <comment id> --body "<text>"
```

- **Body:** HTML as `body-formats html` describes. `--ack-body-formats` states you read it in this task.
- **Update** from the draft you read, with its `snapshotToken`. When the token is stale, read the draft again and redo the edit.

## Bitbucket

`bb` is short for `bitbucket`. `<repo>` is the repository slug, or `<ws>/<repo>`; add `--workspace <ws>` when the slug alone is ambiguous.

```sh
twg bb pull-requests create --repo <repo> --title "<title>" --source <branch> --dest <base> --description-file <scratch>/pr.md --reviewer <name>
twg bb pull-requests effective-default-reviewer query --repo <repo>          # the defaults, to pass as --reviewer
twg bb pull-requests update --repo <repo> --pull-request <id> --description-file <scratch>/pr.md
twg bb pull-requests query --repo <repo> --state OPEN
twg bb pull-requests get <id> --repo <repo>
twg bb pull-requests diff <id> --repo <repo>
twg bb pull-requests comment query <id> --repo <repo>                         # every thread, with ids
twg bb pull-requests comment create --repo <repo> --pull-request <id> --text "<what changed>" --reply-to <comment id>
twg bb pull-requests approve <id> --repo <repo>
twg bb pipeline query --repo <repo> --branch <branch>
twg bb pipeline get --repo <repo> --pipeline <build number> --logs --failed-steps
twg bb pipeline latest-failure --repo <repo> --branch <branch>
twg bb pull-requests mergeability <id> --repo <repo>                          # merge checks, before a merge
twg bb pull-requests merge --repo <repo> --pull-request <id> --merge-strategy <strategy> --merge-message "<title>" --wait
```

A stack merges with the [stack script](bitbucket.md#stacks), which uses `twg` on its own when atlassian-cli is not logged in.
