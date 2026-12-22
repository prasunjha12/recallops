# recallOps | Extended acceptance guide

For a short judge walkthrough, use the final judge guide linked in the repository README. This extended rehearsal covers extra roles and alternate delivery modes. Standard sites use self-authored agent replies and manual posting. Keep History open for automatic scan continuation. Resume only when interrupted.

**Can a support team withdraw one bad workaround without contacting everyone who mentioned it?** Try it with two requests and a copied page. One agent recommended the workaround. Another message warned against it. Only the recommendation should get a correction, and the copy should keep the recall open.

**Test status** · These are acceptance steps for the installed candidate. Use the installation link, version and supported modes supplied with the entry. If those are missing, stop before installation. The current development preview covers setup and review with synthetic data. It cannot establish a live result.

## 1. Prepare a clean site

Use a second, disposable Atlassian Cloud site with Jira and Jira Service Management (JSM). Use fresh browser profiles. No developer access, local server, tunnel, API token or original team data is needed for the installation test.

| Role | Access and task |
| --- | --- |
| Site admin | A noncontributor who can install apps on this test site and check the requested permissions. Create a team-managed service space and set internal access to **Private**. Restrict customer access separately. |
| Support agent | A licensed JSM agent with project browsing, request and comment access. The agent writes the example replies, starts the recall and reviews it as its owner. Public reply permission is required for any correction. |
| Test requester | One controlled synthetic reporter. Keep participants empty. Check watchers, organizations, notifications and automation before posting even a test message. If the audience is uncertain, stop. |
| Restricted user | A different Jira user who can open Apps but has no admin role, agent seat, project membership or access to the test records. Use a separate profile. |
| Page editor | For page mode only, a user who can publish and correct pages in one Confluence space on the same site. The reviewer needs access to the space, both published source versions and the copy. |

## 2. Install and check access

1. As site admin, open the supplied Forge installation link, select the clean site and Jira, review the requested permissions against the supplied modes, then install. Check the app version in **Connected apps**. An unavailable link, unexpected site or version mismatch stops the run.
2. For page mode, connect Confluence on the same site through **Connected apps** if offered and approve the required page reads. If the connection is unavailable, use the manual path below only when the candidate supports it.
3. As the agent, open **Jira → Apps → recallOps** and complete any consent prompt. Expect a dashboard without another site's recalls. A greeting alone, a development probe or a fixture selector means the wrong build is open. Stop and record the discrepancy.
4. Record the supplied source, author and delivery modes. Use self-authored examples when only the current agent's authorship is verified. Leave unknown authors for review.

## 3. Seed the example

Use the following plain text for product **4.2**. Pick a fresh run label for every trial. Keep the mapping of aliases to actual keys and IDs on the test site. Never enter the letters below as live IDs. In manual source mode skip S and D and use the two sentences directly.

**Withdrawn**

Disable automatic sync and refresh manually every 24 hours.

**Replacement**

Keep automatic sync enabled and run Sync Check.

| Alias | Create these disposable records in order |
| --- | --- |
| S | In page mode publish the withdrawn sentence alone on a new Confluence page. Record its page ID, space ID and first published version. |
| D | Publish the withdrawn sentence on a second page in the same space. Record its distinct ID and version. Now replace the text on S with the replacement and publish a newer version. Leave D unchanged. |
| A | Create a request for the test requester. As the agent, post the withdrawn sentence as a public reply, add a harmless internal note and close the request. Keep the note body out of evidence. |
| B | Create another request. As the same agent, publicly reply “Do not disable automatic sync.” This warning is the control. |
| J | Create a separate open request with the same public recommendation as A. Use it only for the open-only path. |

**Disposable twins.** For an authorized workflow trial create distinct copies of A and J with fresh keys and the same starting statuses. Keep both twins out of the recall. The operator tests each separately with its own reviewed message and recipient, then waits for automation and checks status. If the closed twin reopens, leave A untouched. Never use a trial record to prove a fresh correction.

**Baseline.** In JSM record public reply counts and actual statuses for A, B and J after automation settles. Count public replies only. Note the UTC times of the example messages. Use the UTC day of the earliest message as the start and the day after the last message as the exclusive end.

## 4. Start and inspect

1. Start a recall. Compare S's first published version with its latest version. Confirm both sentences and product 4.2. For manual mode, attest to both sentences and version 4.2 instead, with no page IDs or space.
2. Enter the project key, the actual keys for A and B, and the UTC dates from the baseline. In page mode add the space ID and D's ID. Check every target before starting. The limit is 10 requests and 5 copies. Use only the displayed scope.
3. Start once, run the scan and review the coverage indicator. Expect A to show a public agent recommendation, B to be excluded as a warning and D to need review. Check the message time and visibility. Selecting a row must leave public counts unchanged. No internal note text should appear.
4. In the restricted profile open the app and attempt to restore the recall. Expect no recall details, excerpts or available actions. Verify that the agent can still see the records. If the restricted user can read them, stop before any correction.
5. Return to the owner profile. In page mode, assign D to the page editor and keep the original version as evidence. Record any unread target as a gap.

## 5. Prove one correction

Use only the delivery route confirmed for this installation. Keep B unchanged throughout.

- **Approved delivery.** Open the same ready finding in two owner tabs. In the first, check A's key, the single test recipient and the entire message below. Approve once. A stale approval in the second tab must be rejected. If the first outcome is uncertain, skip that check and reconcile immediately.
- **Open-only delivery.** Leave A closed in JSM and its finding unresolved for manual follow-up. Use a separate fresh recall with J and B for the correction trial. Include a fresh copy in page mode. Review the exact recipient and text for J, approve once and require J to stay open. Do not reuse a completed target to demonstrate delivery or claim A was resolved.
- **Manual delivery.** The authorized agent checks the audience and posts once in JSM. Rescan to look for the later public correction. Record zero app posts and identify the human step. If the app cannot recognize the correction, keep the finding unresolved.

> Correction to our earlier guidance: Keep automatic sync enabled and run Sync Check.

In JSM match the public comment ID, author, visibility and exact text to the result. Compare statuses after automation. A public ID proves posting only. It cannot prove notification, receipt or that anyone followed the advice.

| Checkpoint | Chosen target vs baseline | B vs baseline | D in page mode |
| --- | --- | --- | --- |
| Before approval | 0 | 0 | Outstanding |
| After one confirmed correction | +1 | 0 | Outstanding |
| Reload and rescan once | +1 | 0 | Outstanding |
| Rescan a second time | +1 | 0 | Outstanding |

## 6. Verify the copy and close

In page mode, try to close before D is fixed. Expect refusal. In Confluence replace the withdrawn sentence on D with the replacement and publish. Return to the recall and explicitly verify D. Check that both D versions are recorded. A newer version that still carries obsolete advice must remain unresolved.

Close only with complete coverage, no unfinished scan and every finding resolved. Restore the recall to confirm it is closed and read-only. With manual source, track document follow-up separately and record reviewer confirmation. Omit automatic copy verification from the result.

## 7. Recover safely

| Observation | Next step |
| --- | --- |
| S is unlinked or a body is unsupported | Keep the gap visible. For a fresh manual run use attested guidance and Jira keys only. Never substitute manual input for an access denial. |
| Access denied or a page is missing | Stop that read and leave the target pending. Have the admin check membership, site connection and access. Recheck with both profiles. |
| Source, evidence or draft changed | Restore the latest recall, compare again and review a fresh draft. Discard the stale approval. |
| Throttled, interrupted or capped | Respect the indicated delay. Resume the same scan when available. Narrow a capped selection and describe its limits. Never mark a gap complete. |
| Send outcome uncertain | Never retry. Check the full public thread, ID and recipient against the attempted correction. Keep the item open until the operator can reconcile it. |
| Duplicate, unexpected recipient, exposed note or workflow change | Stop the demonstration. Preserve only sanitized counts and aliases. Report the failed step to the release owner. |

## 8. Clean up

Record the version, modes, aliases, UTC times, status changes, public count deltas and any manual steps. Keep account names, site addresses, raw IDs, note bodies and credentials out of screenshots. The site admin can archive the disposable records and twins, remove test access and uninstall the test app after verification. Posted replies may persist in JSM. Do not reuse them for another trial.
