# U01 · Dashboard and navigation

**BLOCKED on automated browser replay and authenticated Forge lint.** Implementation and fixture checks are available for review. Person 3 / L2 · [Issue #14](https://github.com/prasunjha12/recallops/issues/14) · 22 December 2026 IST.

| Item | Value |
| --- | --- |
| Base | `47272ad4dff43d922fb760d82c3149a74c93aaf6` on main at dispatch. Only docs changed since the accepted foundation `969c2ae7`. |
| Tested result | Local branch `p3/u01` at `5371816382e74eba48d6809facef13e4bc6314ac`. Evidence follows separately. No remote PR. |
| Mode | F03 v1 synthetic fixtures, F02 mock UI Kit, Node 24.24.0. No live reads, writes, deployment or Jira verification. |
| Scope | `src/frontend/dashboard/{index.jsx,summary.mjs}`, `src/frontend/theme/dashboard.js`, `checks/U01/{bundle.test.mjs,dashboard.test.jsx,flow.spec.js}`, and `evidence/U01/` only. No dependency, contract, manifest or entry point changes. |

## Integration

F02 discovers the named Dashboard component. It takes v1 ViewProps. Resume selects the existing unresolved finding or the first unresolved one, then opens review. A scan or closure review goes to history without submitting a command. The optional DashboardRoute outlet takes the same props plus a route, forwards them to the selected sibling, and provides a fallback and a back button. The shell retains /journey. Missing sibling screens are expected in this checkout. P05 owns native wiring. No contract change requested.

## Verification

| Command | Exit | Expected and observed |
| --- | --- | --- |
| `npm ci --offline --no-audit --no-fund` | 0 | 527 locked packages installed after a lower-concurrency fetch recovered from registry 403s. |
| `npx playwright install chromium` | 0 | Chromium 161.0.8219.4 and headless shell downloaded. |
| `npm run typecheck` | 0 | No diagnostics. |
| `npm run test:all` | 0 | 40 Node tests and 10 Vitest tests passed. F01–F03 reported 351, 177 and 537 Node assertions. U01 added 2 bundle assertions and 38 Vitest assertions across 7 cases. |
| `npm run build` | 0 | Native starter entries compiled. U01 separately compiled through the production guard in bundle.test.mjs, including the v1 resume ID check. |
| `npm run lint` and `npx eslint checks/U01/*` | 0 each | Clean. |
| `npx playwright test checks/U01/flow.spec.js --project=chromium --trace=on` | 1 | Expected 5 tests. macOS denied Chromium Mach port registration (1100) before the first browser assertion. 0 successful assertions. |
| `npm run test:ui` | 1 | Same launch blocker across 8 tests including the 3 baseline cases. 0 successful assertions. |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | CLI 16.2.0 returned NOT_LOGGED_IN with an isolated local configuration. An authorized contributor must rerun this check. |
| `git diff --check` and scoped diff review | 0 | No whitespace errors or out-of-scope changes. |

## Manual Chrome replay

Run `npm run preview:fixtures` on port 4173. Open [the dashboard](http://127.0.0.1:4173/dashboard?scenario=review). The following were observed before the final equivalent label refactor. The fixture server was stopped after replay.

- At 1024 × 768 and 1440 × 900, the document fit the viewport width. Review showed owner reviewer, 1 of 3 resolved, 2 pending, 0 blocked and 1 excluded. Tab from Reset focused Resume review. Enter opened /review with zero calls. At 1024, Tab and Shift+Tab also moved between Resume and View history.
- Go back and select Empty. Both sizes showed no recall loaded and no completion claim. Space on Start a recall opened /setup at 1024 with zero calls. Load latest recall returned no result in Empty and an access message in Denied. The empty read made one Client.get, one Store.load and zero public replies.
- Paging showed interrupted coverage and more results. Review scan gaps opened /history. Verified showed 3 of 3 resolved and Ready to close. Review closure opened /history. Both navigations made zero calls. The blocked and uncertain delivery tests separately use synthetic approvals to reach one blocked finding and verify that rendering adds no calls.
- Chrome logged one asynchronous listener channel error during navigation. Its origin was not established. No visible navigation failure occurred.

[Compact review screenshot](review-1024.jpg) shows the real fixture preview with keyboard focus. Only the compact screenshot was saved. [Sanitized launch trace](launch-blocked.zip) contains 38 runner events from the failed 1024 test with paths, source, parameters and attachments removed. It documents the launch error only.

## Independent replay

Use Node 24 and the tested commit. Run `npm ci` and `npx playwright install chromium` on a host that permits Chromium to launch. Run the verification commands above with port 4173 free. The named test writes review and empty screenshots at both sizes, paging and traces under `test-results/`. Preserve them before running the full UI suite. Rerun Forge lint with an authorized session. Require successful checks before marking U01 passed.
