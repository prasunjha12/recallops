# U04 · Build approval and manual follow-up actions

| Field | Value |
|---|---|
| ID / owner | U04 · Person 3 (run by Claude Code in place of C6, for Shailesh) |
| Result | **PASS** on fixtures |
| Base | `main` 280361f87f23ce1d47ade19026e998f9ba943996 |
| Branch | `p3/u04` |
| Result SHA | 097729bad10df9a4739203757cee74807ab18f4a (code and checks; later commits only update evidence) |
| PR | https://github.com/prasunjha12/recallops/pull/42 |
| Mode / fixtures | Fixtures only · v1, mock UI Kit in Chromium. No tenant, live reads, writes, installs or deploys |

## Files changed (all in the exclusive scope)

- `src/frontend/actions/index.jsx`: `Actions`, one operation at a time on one finding
- `src/frontend/actions/details.jsx`: approval preview, delivery state and decision controls
- `src/frontend/actions/rules.mjs`: pure rules. The v1 `validateCommand` decides which actions are offered
- `checks/U04/`: browser check, harness and rule tests
- `evidence/U04/`: this report, screenshots and `verification.txt`

It reuses the names and excerpt rules in U03's `review/present.mjs`. No contract, dependency, manifest or wiring change.

## Behavior

- **Sending takes two steps.** The preview shows the replacement and the exact message together. Any new revision closes it, so an approval always matches what is on screen.
- **Results come from the server.** "Posted" appears only with a stored public comment ID.
- **Failures** reload the recall and say whether anything was sent. If the reload fails, the only control is "Load latest version".
- **Unknown result:** sending stays locked until a history check completes. The text to paste is hidden too.
- **Manual delivery or a blocked reply:** shows the text to post by hand and a check for a public reply. Copying never marks it as posted.
- **Lost access** clears the recall from the screen.
- **Decision reasons** are fixed codes, because they are kept in the history.

## Commands and results (Node 24.24.0, repo root)

| Command | Exit | Result |
|---|---|---|
| `npx playwright test checks/U04/flow.spec.js --project=chromium --trace=on` | 0 | 19 tests, **202 assertions** |
| `node --test checks/U04/rules.test.mjs` | 0 | 4 tests, including a production compile |
| `npm run test:ui` | 0 | 38 tests, 616 assertions |
| `npm run test:all` | 0 | Node 60 tests, Vitest 225 tests |
| `npm run typecheck`, `build`, `lint`, `eslint src/frontend/actions checks/U04`, `git diff --check` | 0 | clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder npx -y @forge/cli lint` | 0 | No issues found. Run by Shailesh (app admin) on macOS, branch `p3/u04` |

Chromium is the preinstalled build 158, because the pinned download is blocked in this workspace.

## Acceptance (expected = actual)

| Step | Result |
|---|---|
| Open `/actions`, preview A, cancel | All nine write counters stay at 0 |
| Approve with a double click, and five clicks on a slow send | One `Client.approve`, one `Writer.publicReply` |
| STALE | Nothing sent, latest version loaded, review needed again |
| BLOCKED | Finding stays open and blocked, also after assigning an owner. No send control |
| UNCERTAIN, lost response, unusable reply | No resend. A history check resolves it or reports nothing found |
| Manual only | Text and check shown, zero posts, zero page reads, never "posted" |
| B | No controls |
| D | Takes an owner, stays open, verified only after the page is fixed |
| F, H, X | F needs confirmation first. H and X can only be routed or excluded |
| Keyboard only at 390 px | Choose, preview, cancel and send all work |

Every test also requires zero console errors or warnings, page errors, external requests and private canary text.

**Negative controls (run, then reverted).** Four protections were broken one at a time and each failed the check: the repeat click guard, the lock after an unknown result, the altered draft check and the uncertain advice. The lock was not covered at first, so a test was added.

**Screenshots:** `preview-A`, `posted-A`, `blocked-A`, `uncertain-A`, `manual-A`, `assigned-D`, `narrow-A`. The trace archive was shared separately.

## Handoff and limitations

- **Review screen (U03):** it cannot compile for production, because it imports the shared test IDs that include a preview marker. It also calls the actions slot as a function, which React advises against for a component with state. That did not crash in testing. Fixed separately in PR #43.
- **Manual approval:** the shared fake refuses manual approvals, so the harness imitates B04 (#38), which records them.
- **Assigning, escalating or excluding a ready reply withdraws the draft.** The screen says so. The v1 contract has no way back to ready without new evidence.
- **Owner** is a text field, because the mock has no user picker. "Assign to me" uses the current account ID.
- **The lock after an unknown result** lasts while the screen is open. After a reload the server's reservation is the protection.
- **Native look** needs checking in Jira. The mock ignores spacing, colors and button emphasis.
- No contract change requested.

## Reproduce

```sh
npm ci && npx playwright install chromium
npx playwright test checks/U04/flow.spec.js --project=chromium --trace=on
npm run preview:fixtures   # then open http://127.0.0.1:4173/actions and /checks/U04/harness.html
```
