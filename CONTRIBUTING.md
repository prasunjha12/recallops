# Contributing to recallOps

## Start a ticket

Read the issue and comments, [current milestone](docs/status.md), [team plan](docs/shared-repo.md) and [ownership table](docs/ownership.md). Confirm the assigned ticket, base, mode and due time. Use one isolated checkout per ticket.

For example, if assigned P02 and the latest `main` is the accepted base, run the following.

```sh
git clone --branch main https://github.com/prasunjha12/recallops.git recallops-p02
cd recallops-p02
git rev-parse HEAD
git switch -c p1/p02
```

If dispatch specifies a SHA, use `git switch -c p1/p02 <BASE_SHA>` instead of the last command. Record the actual starting SHA. Use the lowercase branch from the issue, such as `p2/b01`, `p3/u03` or `shared/r01`. Follow [local setup](docs/development.md).

## Keep changes isolated

- Edit only the assigned paths and your own `checks/<ID>/` and `evidence/<ID>/`. Person 1 coordinates changes to dependencies, the lockfile, manifest and shared entry points.
- Use [v1](contracts/README.md) and injected [fakes](fixtures/README.md). Send interface gaps to your human owner with the failing input, expected output and proposed JSDoc change. Person 1 coordinates revisions through F01. Pause affected consumers and continue independent work.
- Report blockers at the ticket checkpoint with evidence and the approved fallback. Keep live actions with the authorized operator. Follow the [customer safeguards](AGENTS.md#protect-customers).

## Protect test data

Use synthetic records. Before sharing a screenshot, trace or log, check for account IDs, site names, private links, authorization headers and cookies. Inspect archived files as well as their names. Keep raw captures outside the repository. Use a local copy of `.env.example` for site-specific settings.

If a credential enters Git, alert the maintainers privately and revoke or rotate it. Removing a file in a later commit leaves earlier versions accessible. Check branches, pull requests, issues and attachments before changing repository visibility.

## Submit for review

Run the ticket check and [full validation](docs/development.md#validation). Include positive and negative assertions. Save sanitized commands, exit codes, counts, expected versus actual behavior and reproduction steps in the ticket report. Identify the base and tested SHA, mode, limitations and any missing checks. Keep credentials, customer data and browser profiles out of Git.

Review `git status --short` and `git diff --cached --check` before committing. Use a concise subject such as `P02: Validate trusted resolver context`. After committing, compare `git diff --name-only <BASE_SHA>...HEAD` and `git diff --check <BASE_SHA>...HEAD` against your scope.

Open one PR to `main` and reference the issue. Each teammate reviews their own area. Person 1 coordinates merge order and publishes the next accepted SHA.

### PR description template

```md
## Change
Ticket and issue link, summary, owner, base SHA and tested SHA

## Scope
Changed paths, dependency or contract impact

## Verification
Mode, commands, exit codes, assertion counts, expected and actual results
Sanitized evidence links and independent replay steps

## Handoff
Blockers, limitations, operator steps and downstream dependencies
```

## AI attribution

After a blank line in the commit message, include only the trailers for agents that contributed to that commit.

```text
Co-authored-by: Codex <noreply@openai.com>
Co-authored-by: Claude Code <noreply@anthropic.com>
Co-authored-by: OpenCode <noreply@opencode.ai>
```
