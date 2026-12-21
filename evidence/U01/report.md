# U01 · Dashboard and navigation

**Fixture checks passed. Forge lint is blocked on app authorization.** Person 3 / L2 · [Issue #14](https://github.com/prasunjha12/recallops/issues/14) · 22 December 2026 IST.

| Item | Value |
| --- | --- |
| Base | `47272ad4dff43d922fb760d82c3149a74c93aaf6` on main at dispatch. Only docs changed since the accepted foundation `969c2ae7`. |
| Tested result | [PR #34](https://github.com/prasunjha12/recallops/pull/34) · `p3/u01` · implementation `5371816382e74eba48d6809facef13e4bc6314ac` · replayed at `207ef7933f59fad938f464793151393f2067870d`. Only evidence changed after replay. |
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
| `npx playwright test checks/U01/flow.spec.js --project=chromium --trace=on` | 0 | 5 of 5 U01 tests passed in 3.9 s with 71 successful assertions in a local Terminal session. |
| `npm run test:ui` | 0 | 8 of 8 tests passed in 2.8 s with 188 successful assertions. This includes the 5 U01 tests above. Each F02 browser run recorded zero errors, warnings, page exceptions, external requests and canary matches. |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | CLI 16.2.0 reached Atlassian. The service rejected the signed-in principal for insufficient permissions. The command stopped before reporting lint results. |
| Local Forge diagnostics | 0 | Manifest validation passed. All six source files parsed. The 15 local rules returned zero errors, warnings or approvals. This excludes PermissionLinter, live runtime deprecation data and server rules. |
| `git diff --check` and scoped diff review | 0 | No whitespace errors or out-of-scope changes. |

## Browser evidence

The host Terminal replay succeeded after the initial Chromium launch restriction. The automated run confirms the keyboard and layout checks at both requested widths. The fixture preview uses mock UI Kit.

| Scenario | Expected and observed | Screenshots |
| --- | --- | --- |
| Review | Owner reviewer, 1 of 3 resolved, 2 pending, 0 blocked, 1 excluded. Tab and Shift+Tab moved focus between Resume and History. Enter opened /review. | [1024 × 768](review-1024.png) · [1440 × 900](review-1440.png) |
| Empty | No completion claim or Resume button. Space on Start a recall opened /setup without starting a scan or recall. | [1024 × 768](empty-1024.png) · [1440 × 900](empty-1440.png) |
| Paging | Interrupted scan with more results. Reviewing gaps opened /history without scanning. | [Paging](paging.png) |
| Verified | Ready to close remained distinct from Closed. Review closure opened /history without closing. | Covered by flow.spec.js |
| Empty and denied reads | Each load made one Client.get. The two states showed different messages. | Covered by flow.spec.js |

The five U01 browser tests each verified zero approvals, closures and public reply attempts. Separate Vitest fixtures simulate a blocked or uncertain delivery and verify no retry during rendering.

[Sanitized 1440 × 900 trace](flow-1440.zip) retains the test actions, DOM snapshots and 11 screencast frames. Local paths, source files, request logs, attachments and resource bodies were omitted. The trace may lack original CSS. The PNGs show the rendered layout.

## Replay and handoff

Use Node 24 on the tested branch. Run `npm ci` and `npx playwright install chromium`. Keep port 4173 free. Run the commands above, saving ticket artifacts before running the aggregate UI suite. For manual inspection use `npm run preview:fixtures` and open [the dashboard](http://127.0.0.1:4173/dashboard?scenario=review). Stop the server before running Playwright.

For the remaining check, verify the account with `forge whoami`. Ask the recallOps app administrator to confirm the account under **Contributors** in the Codegeist 2026 Developer Space, or have an existing authorized contributor run the Forge command on this branch. Keep the registered app ID unchanged. Record the exit code and diagnostics before marking U01 passed.
