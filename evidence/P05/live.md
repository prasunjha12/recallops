# P05 · Live replay in manual mode

**Manual mode PASS · App delivery not tested · Restricted app session pending** · 22 December 2026 IST · [Issue #20](https://github.com/prasunjha12/recallops/issues/20)

This replay ran on a second, disposable Atlassian demo site created for it. It is separate from the P01 site. The fixture results stay in the [P05 report](report.md).

| Item | Value |
|---|---|
| Source | `main` at [046bded](https://github.com/prasunjha12/recallops/commit/046bdedc5af5061471ff031d334c889da28ce8f0), clean checkout |
| Forge environment | The contributor's own `test` environment, type DEVELOPMENT. Probe build at major version 2, application at major version 3. No staging or production deployment. |
| Installation | Jira (required) and Confluence connected on the same site |
| Modes | `sourceMode: page`, `authorMode: self`, `deliveryMode: manual` |
| Records | Synthetic only, in a private team-managed service space. One account was the site admin, agent, recall owner and only requester. No participants. |
| Operation | The site owner ran every deploy and install command. Claude Code operated the browser in the owner's signed-in session. |

## Probe on the same installation

The [P01 probe](../../tools/probes/README.md) ran first with `--wiki --storage`.

| Check | Result |
|---|---|
| A | Closed. 1 public self-authored recommendation, 2 internal notes, read over 2 pages |
| B and J | Open. B holds the public warning, J the public recommendation |
| Search | A, B and J found over 2 pages |
| Confluence | S v1 has only the withdrawn text, S v2 only the replacement. D v1 has the withdrawn text. |
| Storage | 20 attempts, 1 winner, 19 collisions, 0 errors, winning value retained ([capture](live-storage.png)) |

## Recall journey

| Step | Observed |
|---|---|
| Compare S v1 with v2 | Both exact texts and product 4.2 returned |
| Start with A, B and D | Revision 1, coverage pending |
| Scan, 3 steps | Coverage complete. A ready for approval, B excluded as a warning, D needs review |
| Assign D | Assigned to the owner. Public counts unchanged. |
| Approve A's text | The owner approved the [exact message](live-approval.png). The app recorded the approval and posted nothing. |
| Post by hand | One public reply with the approved text, sent once outside the app from the owner's account through the JSM comment API. A stayed closed. |
| First rescan | A recognized as already corrected. Repeat outreach suppressed. |
| Second rescan | Same result. D still assigned. Close still disabled. |
| Verify D before it was fixed | Refused. Nothing changed. |
| Publish D v2, then verify | Verified. Evidence keeps D v1 and v2. |
| Close and reload | [Closed](live-closed.png) at revision 14 with 1 excluded, 1 corrected and 1 verified. History is read-only. |

Counts were read from JSM separately from the app.

| Request | Before approval, public / total | After approval | After the manual reply | After two rescans, close and reload |
|---|---:|---:|---:|---:|
| A | 1 / 3 | 1 / 3 | 2 / 4 | 2 / 4 |
| B | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 |
| J, outside the recall | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 |

No internal note text appeared in the final dashboard, and the Review evidence for A listed public replies only.

## Timing

Browser-measured time for one Forge invocation, against a 25-second function limit. One sample each unless a range is shown.

| Operation | Seconds |
|---|---:|
| Load the latest recall | 3.9 to 4.2 |
| Compare versions | 2.6 |
| Start | 9.8 |
| Scan step | 8.0 to 10.6 |
| Assign | 7.3 |
| Approve in manual mode | 11.8 |
| Close | 8.4 |

The recall had two requests, one copy and 14 revisions. Larger scopes add time: every selected target is authorized again, and each revision adds storage reads. The maximum scope of 10 requests and 5 copies was not timed.

## Found during the replay

1. **Setup drops characters typed very quickly.** Scripted typing turned a seven-digit page ID into one digit, and the app then answered "Access denied" for the wrong page. Setting the whole value at once worked. Normal typing speed was not measured. Paste IDs and check them before starting. Owner: U02.
2. **A verified copy still said it repeated the withdrawn instruction.** The stored reason code is history, but the text read as a task. Owner: U03, with a separate fix.
3. **The app frame can fail to load.** In one embedded browser the Forge content host (`*.cdn.prod.atlassian-dev.net`) repeatedly did not load, which leaves only grey placeholders. The same build opened in Chrome. The cause was not established. Judges should reload or try another browser or network.
4. **The first deploy timed out on Atlassian's side.** The deployment list later showed it had succeeded, and a repeat also succeeded.

## Not proven

- **Delivery by the app.** `open-only` and `approved` were not used. Live posting, receipt matching, the stale second tab and duplicate-send prevention remain fixture results. An `approved` approval needs about twice as many product calls as a manual one, so time it before relying on it.
- **Restricted user in the app.** A second account with ordinary Jira access and no project role was added. Jira's permission search confirmed it cannot browse the project. Its app session has not been observed yet.
- **Separate people.** One account held every role, so this does not show a real reporter receiving a reply, or advice written by another agent. `authorMode: verified` was not used.
- **Independent install.** This was a contributor's development installation. It does not replace R02.
