# U02 · Source and scope setup

[Issue #15](https://github.com/prasunjha12/recallops/issues/15) · Person 3 / C6 · 22 December 2026 IST · **PASS on fixtures v1**. Authenticated Forge lint remains blocked. Live Jira and Confluence were outside this run.

| Item | Result |
| --- | --- |
| Local branch | `p3/u02` in the isolated `recallops-U02` checkout |
| Base | `47272ad4dff43d922fb760d82c3149a74c93aaf6` on `main`, rechecked against origin. The changes after accepted foundation `969c2ae` are documentation only. |
| Tested implementation | `50697acaf6012fb845008fc404f9e6ed9810e75c` |
| Artifact | Local commit above plus this evidence directory. No push, PR, deployment or customer operation. |
| Scope | [Setup](../../src/frontend/setup/index.jsx), [display components](../../src/frontend/setup/details.jsx), [validation](../../src/frontend/setup/selection.mjs), [Node checks](../../checks/U02/selection.test.mjs), [browser checks](../../checks/U02/flow.spec.js) and `evidence/U02/` only |
| Runtime | Node 24.24.0, npm 10.5.0, Playwright 1.66.1, Chromium 161.0.8219.4, Forge CLI 16.2.0 |

## What the reviewer can do

Compare a withdrawn Confluence version with the current version, or enter and attest to both texts manually. Choose explicit requests and copied pages, check the owner and UTC interval, then start a recall. The summary identifies the exact targets. Changing the page or withdrawn version clears the comparison. Changing to manual entry removes wiki fields while retaining Jira targets and dates.

Setup passes a single validated object to the injected v1 client. It accepts the owner for display only. A start returns an open recall with pending coverage. It does not start a scan, approve a correction or send a message. **Restore latest** reads the saved view and clears any previous finding selection.

## Acceptance and evidence

| Case | Expected | Observed |
| --- | --- | --- |
| [Reversed dates](invalid-dates.png) | Reject before any client or adapter call | All 19 counters remained zero. |
| [Source and scope](page-scope.png) | Compare S v1 and v2 for 4.2 with A, B and D | One source lookup, two version reads. The form showed both texts, DEMO-1, DEMO-2 and copy D. |
| [Double-click and restore](restored.png) | Create once, restore the same recall | One start and one store commit. Restore returned recall-1, revision 1 and pending coverage. A separate replay of the same clientId returned the original view with no second commit. |
| [Manual form](manual.png) and [restored recall](manual-restored.png) | Attested Jira-only origin with no wiki activity | The manual scenario already holds recall-1. One start created recall-2. The stored event was `reviewer-attested`. No page pins or space ID, empty pageIds, zero page or space reads. |
| Invalid scope and pin changes | Reject duplicate or excessive targets, source as a copy, stale pins and invalid versions | Guards rejected invalid inputs and accepted the 10-request and 5-copy limits. Changing a version required another comparison. |
| Restore and failures | Respect empty, stale, denied and throttled states | Empty returned no recall. Stale advanced from revision 2 to 3. Denied exposed no source text. A second compare during the 30-second delay made no new source call. |
| Keyboard and isolation | Compare by keyboard in the journey with siblings absent | Tab and Enter reached Compare. No customer writes, automatic scans, external requests, private marker in the rendered page or console, or browser errors. |

The [page trace](page-trace.zip) and [manual trace](manual-trace.zip) are from the focused Playwright run on port 4173. Both archives passed integrity checks. The only network hosts were the loopback server over HTTP and its development WebSocket. There were no cookies or authorization headers. Test-file paths were made relative, with the matching source index updated. The synthetic privacy marker exists in the test source and negative assertion parameters. The manual receipt screenshot was recaptured on the separate 4174 preview after clearing text selection.

## Validation

Commands ran from the checkout root. Counts below overlap where the full suites include the ticket checks.

| Command | Exit | Result |
| --- | ---: | --- |
| `npm ci --offline --no-audit --no-fund` | 0 | 527 packages from a local cache using the unchanged lockfile |
| `npx playwright install chromium` | 0 | Matching local browser cache |
| `node --test checks/U02/selection.test.mjs` | 0 | 4 tests, 48 assertions, including a direct production-graph compile of Setup |
| `npx playwright test checks/U02/flow.spec.js --project=chromium --trace=on` | 0 | 5 tests, 120 assertions |
| `npm run typecheck` | 0 | Strict JavaScript and JSDoc checks |
| `npm run test:all` | 0 | 43 Node tests with 1,113 assertions, 3 Vitest tests with 9 assertions |
| `npm run build` | 0 | Existing native frontend and resolver compiled. Build ID `edef4f44a327c3ff3fdee57aa9ec3405c45822645a86727a65cd57329931481d` |
| `npm run test:ui` | 0 | 8 Chromium tests, 237 assertions |
| `npm run lint` and `npx eslint checks/U02/*.js checks/U02/*.mjs` | 0 | Source and ticket checks passed |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | `NOT_LOGGED_IN` with isolated CLI settings and analytics off. No account or credentials configured for this run. |
| `git diff --check` and `git diff --cached --check` | 0 | No whitespace errors. Diff from base is limited to the three U02 directories. |

**54 distinct tests and 1,359 assertions passed** across the full suites, including 9 U02 tests and 168 U02 assertions. The first focused run encountered another session on 4173. After an isolated run on 4174, both final suites ran on the default port with the original configuration. The full suite initially exposed mixed CommonJS and ES module loading in the ticket spec. Loading the shared modules in the test hook fixed it. Both suites then passed.

## Independent replay

1. Use the tested revision and Node 24. Run `npm ci`, `npx playwright install chromium` and `npm run preview:fixtures`. Open [empty setup](http://127.0.0.1:4173/setup?scenario=empty). Preview data is synthetic and held in memory for the current session.
2. Set From to 2026-12-20 and To to 2026-12-01. Select **Start recall**. Confirm the date error and zero counters.
3. Set From to 2026-12-01 and To to 2026-12-20 exclusive. Enter page `S`, withdrawn version `1` and select **Compare versions**. Verify the old advice disables automatic sync and the replacement keeps it enabled and runs Sync Check.
4. Enter project `DEMO`, keys `DEMO-1, DEMO-2`, space `space` and copy `D`. Double-click **Start recall**. Check the start and commit counters. Select **New setup** and **Restore latest** to inspect the same saved recall. The same-session navigation replay at 1024×768 also retained the recall.
5. Open [manual setup](http://127.0.0.1:4173/setup?scenario=manual). Enter the two texts and version `4.2`, the same project, requests and dates. Start and restore. Confirm Jira-only scope, manual origin and zero wiki reads.
6. Stop the preview before running the focused and full test commands above. Open the traces locally with `npx playwright show-trace evidence/U02/page-trace.zip` or `npx playwright show-trace evidence/U02/manual-trace.zip`.

## Handoff

The v1 client supports lookup by page ID and version. Explicit IDs are used for target selection. No contract change is requested. The fixture preview uses mock UI Kit controls. A fresh browser load resets the in-memory fixture. Native Jira rendering, real persistence and live product permissions remain unverified. Person 1 retains production wiring and live operations. An authenticated contributor must rerun Forge lint before integration.
