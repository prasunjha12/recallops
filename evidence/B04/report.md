# B04 · Approve, send once and reconcile

| Field | Value |
|---|---|
| ID / owner | B04 · Person 2 (run by Claude Code in place of C4, for Shailesh) |
| Result | **PASS** on a synthetic site |
| Base | `main` 280361f87f23ce1d47ade19026e998f9ba943996 (Wave 2 merged) |
| Branch | `p2/b04` |
| Result SHA | 84c3e85d8f4a5f5c8ec23e2386bd7c25b6750401 (code and checks; later commits only update evidence) |
| PR | https://github.com/prasunjha12/recallops/pull/38 |
| Mode / fixtures | Fixtures only · v1. Tested in approved, open-only and manual modes. No live reads, writes, installs or deploys |

**Live delivery stays off.** `docs/modes.md` lists delivery as BLOCKED with `manual` for planning. Nothing here changes that decision.

## Files changed (all in the exclusive scope)

- `src/corrections/index.js`: `createSender` (contract `Factories['createSender']`)
- `src/corrections/outcome.js`: saves what happened, with recovery from lost storage acknowledgments
- `src/corrections/reconcile.js`: `reconcile`, a pure helper for P04 to resolve earlier approvals from history
- `checks/B04/check.test.js`, `checks/B04/world.js`, `evidence/B04/`

No contract, dependency, manifest or wiring change. Nothing imports the module until P05 composes it. It reuses B02's `inspectPages` for the pinned source check.

## How an approval works

1. Load the stored recall. The browser's view is a hint only. Match owner, revision, evidence revision and draft ID.
2. Check current role and access to the request and the source page, the pinned source versions, the full comment history, unchanged evidence and the classification.
3. Route by mode. Manual records the approval and stops. Open-only blocks a request that is not open.
4. Take the permanent reservation (installation, withdrawal, request).
5. Repeat step 2, then confirm the stored recall has not changed.
6. One POST of `correctionText({replacement})`. There is one call site and no retry.
7. Save the outcome.

| Outcome | Finding | Event reason | Returned |
|---|---|---|---|
| Public comment ID received | posted | public-id | View |
| No proof either way | uncertain | no-acknowledgment | UNCERTAIN |
| Site refused the reply | blocked | reply-denied, reply-blocked, reply-invalid, reply-retry | View |
| Check failed after the reservation | blocked | recheck-failed | The failure code |
| Closed request in open-only, or unknown status | blocked, nothing reserved | request-closed, status-unknown | View |
| Manual delivery or manual source | ready, draft kept for copying | manual-approval | View |
| Anything changed before the reservation | unchanged | none | DENIED, STALE, BLOCKED, PARTIAL or RETRY |

## Commands and results (Node 24.24.0, repo root)

| Command | Exit | Result |
|---|---|---|
| `npx vitest run checks/B04/check.test.js` | 0 | 65 tests, **701 assertions** |
| `npm run typecheck` | 0 | clean |
| `npm run test:all` | 0 | Node suites pass. Vitest 8 files, 290 tests |
| `npm run build` | 0 | compiled |
| `npm run test:ui` | 0 | 19 passed, 416 assertions |
| `npm run lint`, `eslint src/corrections checks/B04`, `git diff --check` | 0 | clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder npx -y @forge/cli lint` | 0 | No issues found. Run by Shailesh (app admin) on macOS after instructions to switch to `p2/b04`. The pasted output does not show the branch |

The check runs the real merged P02 access control, P03 store, B01 Jira adapter, B02 page reader and B03 classifier over a simulated site that counts posts. A separate group runs against the shared F03 fakes.

## Acceptance (expected = actual)

| Case | Result |
|---|---|
| Two tabs, ten simultaneous approvals | One post, one recorded reply |
| Concurrent recalls by two agents | One post, one reservation. The other sees STALE afterwards |
| Stale text, source or evidence, edited, deleted or hidden advice | STALE, zero posts, nothing reserved |
| Role revoked, request or source page access lost | DENIED, zero posts |
| New public correction, before or after the reservation | STALE, zero posts |
| Closed request in open-only | Blocked, zero posts. The open one is sent |
| Timeout after the site accepted the reply | Uncertain, never resent, resolved later from history as corrected |
| Timeout before acceptance | Stays unresolved. A new recall gets BUSY |
| Storage failure around the post | Recovered without a second event, or UNCERTAIN with the reservation held |
| Internal text | Absent from drafts, posts, results, storage and logs |

**Negative controls (run, then reverted).** Ten protections were removed one at a time and each removal failed the check: recheck after reservation, repeat check, edit check, concurrent decision check, single send, unknown outcome handling, manual mode, closed status, reservation and permission check. The repeat and edit checks survived the first run because the classifier covers the same cases, so a dedicated test was added.

## Findings in merged work

1. **B01 blocks the live demo case.** P01 seeded the requests with the test agent as reporter. `resolveRoles` in `src/jsm/index.js` labels any reporter `customer` before checking for an agent, so A and J become `ambiguous / unverified-author` with no draft. Reproduced in both author modes. Suggested fix: check for a verified agent first.
2. **B01 refuses every post in `open-only` mode.** The writer cannot see the request status, so it should refuse only `manual`. Until that is fixed, P05 can build `createJsm` with `approved` and give the real mode to `createSender`. This check does that.

## Handoff and limitations

- **P04 rescan:** use `reconcile({finding, evidence, source})` on a complete thread. The writer returns a bare comment ID while B01 evidence IDs are `KEY:ID`, and `reconcile` accepts both. `corrected` proves that a correction exists, not that this app sent it.
- **P04 confirm:** the `confirm` event must carry `findingId`. Without it a confirmed paraphrase is refused as STALE.
- **P05:** pass `publicReply` only to `createSender`.
- **A reservation is never released.** If a check fails after it is taken, or its result is unknown, the app cannot send for that request again and a person follows up. This favors no duplicates over availability.
- **A crash between the post and the save** leaves the finding `ready`. Another approval cannot send: it returns STALE once the reply is visible and BUSY otherwise. A rescan resolves it.
- **A remaining gap:** a correction posted by someone else in the instant between the last history read and the post cannot be detected.
- **Manual posting cannot be limited to once by the app.** It detects an existing correction at approval and on rescan.
- **Cost:** one approval made 21 Jira calls on the synthetic site with a two-comment page size. P05 should time it against the Forge limit.
- No contract change requested.

## Reproduce

```sh
npm ci
npx vitest run checks/B04/check.test.js
```
