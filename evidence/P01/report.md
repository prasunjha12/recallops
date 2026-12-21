# P01 · Person 1 / C1 · Live verification blocked

[Issue #4](https://github.com/prasunjha12/recallops/issues/4) · `p1/p01` · 22 Dec 2026 IST · contract v1 · synthetic fixtures v1

- **PASS** for the local implementation and clean checkout replay.
- **BLOCKED** for a live mode decision. Person 1 approved development replay in principle. Exact development environment, disposable site and scope selection are pending. Storage mutations, twin replies and production sharing require separate approvals.
- Approved base `47272ad4dff43d922fb760d82c3149a74c93aaf6`.
- Tested implementation `c32168e4093eb345cd4156379c37209b648047b8`. The following evidence commit adds this report and synthetic browser captures.
- [Mode record](../../docs/modes.md) · [Operator replay](../../tools/probes/README.md)

## Verification

The clean checkout started at the tested implementation SHA with no dependencies. Node was 24.24.0, npm 11.21.3, Forge CLI 16.2.0, Vitest 5.1.2, Playwright 1.66.1 and Chromium 161.0.8219.4. Forge runtime `nodejs26.x` is declared in the manifest. Native execution is pending.

| Command | Exit | Observed |
|---|---:|---|
| `npm ci` | 0 | 526 packages installed, zero vulnerabilities reported |
| `npx playwright install chromium` | 0 | Chromium available with Playwright's Ubuntu 24.04 fallback |
| `node --test checks/F01/check.test.mjs` | 0 | 9 tests, 351 assertions |
| `node --test checks/F02/check.test.mjs` | 0 | 8 tests, 177 assertions |
| `node --test checks/F03/check.test.mjs` | 0 | 22 tests, 537 assertions |
| `node --test checks/P01/check.test.mjs` | 0 | 8 tests, 133 assertions |
| `npm run typecheck` | 0 | Configured JavaScript and JSDoc typecheck passed |
| `npm run test:all` | 0 | 47 Node tests and 3 Vitest tests with 9 enforced Vitest assertions |
| `npm run build` | 0 | Both clean native entries compiled with the production graph guard |
| `npm run test:ui` | 0 | 3 Chromium tests, 119 successful assertions |
| `npm run lint` | 0 | Repository lint passed |
| `npx eslint tools/probes checks/P01 --ext .js,.jsx,.mjs` | 0 | Additional lint over P01 source and tests passed |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | Authenticated. No issues found on the clean shell or the generated five-scope development overlay. |
| `git diff --check` | 0 | No whitespace errors |

**53 distinct tests and 1,326 assertions.** Standalone Node tests also run inside `test:all` and are counted once. Browser screenshots and test counters record synthetic fixture behavior. The direct generated-entry build detected an incorrect frontend module path that Forge lint had accepted. The correction is covered by the P01 assertions for both generated profiles.

Clean build ID `edef4f44a327c3ff3fdee57aa9ec3405c45822645a86727a65cd57329931481d`. The production manifest, native entries and build guard match the approved base. The output contains no P01 resolver key, probe configuration, storage probe marker, fixture factory or private canary. The frontend of each generated development profile imports only its own screen and shared synthetic message module. Both generated resolver entries compiled locally. The all-capability development package uses `@forge/api@8.6.1` and `@forge/kvs@2.1.5` in the temporary workspace. Installation initially hit the shared temporary filesystem quota and then succeeded on the workspace filesystem. The clean project files require no additional dependencies.

The [dashboard](fixture-dashboard.png) opened with Review selected and all 19 counters at zero. The [journey](fixture-journey.png) showed all five foundation slots. Chromium exercised the route transitions, fixture reads and reset with zero console warnings or errors, page exceptions, external requests or private canary matches. The [denied screenshot](fixture-denied.png) was captured at the preceding implementation commit `abd7a70569f5d816b29d5654e179c0657f12252c` on the same fixture frontend. It shows one Client.get, zero Writer.publicReply and DENIED. Native Jira screenshots require a deployed version.

## Observations and remaining evidence

| Capability | Locally observed | Live proof required |
|---|---|---|
| CLI, app and permissions | `forge whoami` and `forge environments list --json` exited 0. `forge deploy list -e development` and `-e production` exited 0 and each returned no deployments. `forge install list` exited 0 and returned no installations. Account and environment details were discarded. | Confirm the permitted development environment and disposable site, actual granted scopes, each user's native page access and agent-seat status. |
| JSM and bounded JQL | Agent mock traversed two comment pages, tracked public vs internal counts and recognized exact self-authored advice and warning. Restriction controls covered 403, 404, suppressed empty responses, 401 and exposure. The bounded A/B/J search traversed two mock pages and rejected an unexpected key. | Read real A/B/J under both profiles. Correlate empty restricted comment responses with known populated agent baselines. Record observed status, provenance and pagination. |
| Confluence | Historical S and latest S/D matched the mock version and body checks. Mock denial left the version pair unverified. | Connect authorized Confluence as applicable, read S and D, confirm versions or select manual source with attestation. |
| Storage | 20 mock attempts, one success, 19 document-shaped HTTP conflicts and a matching retained value. The checks rejected multiple winners, throttling and mismatched stored values. | Exercise real KVS on the disposable development installation and report the outcome to P03. This experiment covers one create-only key. |
| Delivery | Concurrent mock approvals made one POST and produced a matching public ID and count increase of one. Tests covered reopening, rejection, additional participants, incorrect/expired approval and lost acknowledgment with no repeat POST. | Separately authorize the exact fixed message and recipient on each disposable twin. Confirm status and public ID against JSM and its automations. |
| Distribution | The clean Jira shell has no license declaration. Documentation identifies production, app sharing and site-admin prerequisites. | Person 1 must inspect Developer Console eligibility and authorize any production or sharing change separately. External installation remains a distinct R02 gate. |

No target-specific requests, writes, consent, deployments, installs or sharing changes were performed. Local fixtures cannot select a live mode. The live JSM and delivery gates and external installation remain blocked. Source, author, storage and search are pending. The production baseline greeting resolver still logs its invocation context. P02/P05 need to review that path before release.

Fixture-backed work can continue against the frozen interfaces. P03 and B04 need live create-only results before automated delivery. P04, B04, B06, U04 and U06 can prepare the documented fallback but need a signed mode record for live behavior. P05 and release tickets remain gated.

## Checked scope

- `checks/P01/check.test.mjs`
- `docs/modes.md`
- `tools/probes/README.md`, `core.mjs`, `message.mjs`, `prepare.mjs`, `resolver.js`, `screen.jsx`, `storage.mjs`
- `evidence/P01/report.md`, `fixture-dashboard.png`, `fixture-denied.png`, `fixture-journey.png`

## Independent replay

Clone `p1/p01` into a separate directory and detach at the tested SHA above. Use Node 24, the authenticated Forge CLI and an available port 4173. Run the commands in the verification table from the clone root. Playwright manages its own server. To reproduce the denial screenshot, open the fixture Review route, select **Denied**, then click **Read latest**. Compare the counters with the screenshot and check the build ID in `dist/build-id.txt`. Run `git diff --check 47272ad4dff43d922fb760d82c3149a74c93aaf6...HEAD` and compare the result paths to the scope list.

Use the [operator runbook](../../tools/probes/README.md) to generate the local development overlay and review the selected scopes. Record native live checks separately after Person 1 confirms the targets and performs the authorized operations.
