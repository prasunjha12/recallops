# P01 · Person 1 / C1 · Jira access verified, other live gates pending

[Issue #4](https://github.com/prasunjha12/recallops/issues/4) · `p1/p01` · 22 Dec 2026 IST · contract v1 · synthetic fixtures v1

- **PASS** for the local implementation and clean checkout replay.
- **PASS** for native Jira access on the three synthetic fixtures. The agent baseline and private-space restricted replay passed. Storage, delivery and release remain outside this approval.
- Approved base `47272ad4dff43d922fb760d82c3149a74c93aaf6`.
- Tested implementation `c32168e4093eb345cd4156379c37209b648047b8`. The following evidence commit adds this report and synthetic browser captures.
- [Mode record](../../docs/modes.md) · [Operator replay](../../tools/probes/README.md)

## Verification

The clean checkout started at the tested implementation SHA with no dependencies. Node was 24.24.0, npm 11.21.3, Forge CLI 16.2.0, Vitest 5.1.2, Playwright 1.66.1 and Chromium 161.0.8219.4. Forge runtime `nodejs26.x` is declared in the manifest. Native execution is documented below.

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

The clean replay above preceded the approved development deployment and fixture setup described below. Local fixtures cannot select a live mode. See the dated live results below and the mode record for current decisions. The production baseline greeting resolver still logs its invocation context. P02/P05 need to review that path before release.

Fixture-backed work can continue against the frozen interfaces. P03 and B04 need live create-only results before automated delivery. P04, B04, B06, U04 and U06 can prepare the documented fallback but need a signed mode record for live behavior. P05 and release tickets remain gated.

## Checked scope

- `checks/P01/check.test.mjs`
- `docs/modes.md`
- `tools/probes/README.md`, `core.mjs`, `message.mjs`, `prepare.mjs`, `resolver.js`, `screen.jsx`, `storage.mjs`
- `evidence/P01/report.md`, `fixture-dashboard.png`, `fixture-denied.png`, `fixture-journey.png`

## Independent replay

Clone `p1/p01` into a separate directory and detach at the tested SHA above. Use Node 24, the authenticated Forge CLI and an available port 4173. Run the commands in the verification table from the clone root. Playwright manages its own server. To reproduce the denial screenshot, open the fixture Review route, select **Denied**, then click **Read latest**. Compare the counters with the screenshot and check the build ID in `dist/build-id.txt`. Run `git diff --check 47272ad4dff43d922fb760d82c3149a74c93aaf6...HEAD` and compare the result paths to the scope list.

Use the [operator runbook](../../tools/probes/README.md) to generate the local development overlay and review the selected scopes. Record native live checks separately after Person 1 confirms the targets and performs the authorized operations.

## Development replay, 22 Dec 2026 IST

Person 1 approved the disposable Jira site and Forge `development` environment, then authorized creating a test project and seeding the three synthetic Jira Service Management requests. Jira confirmed a new team-managed service project with restricted request channel access. The acting test account was the reporter and the three requests had empty participant lists at creation. No correction delivery trial was run.

| Alias | Seeded state |
|---|---|
| A | Transitioned to Done after one synthetic public advice comment and two internal notes. Three comments make a second page possible with the probe limit of two. |
| B | Open with one synthetic public warning. |
| J | Open with one synthetic public advice comment. |

- The deployed implementation is `1c0a92df4c33278a5bb6859efc289f2e2948b091`. After the original clean replay, the probe gained an agent-only configuration and the generated read-only resolver stopped triggering a Forge lint rule for an unused storage binding. The named P01 suite passed 9 tests and 138 assertions. The agent-only check rejects unidentified and unconfigured callers.
- Authenticated Forge lint passed for the two-scope package. Initial `forge deploy` and `forge install` exited 0. The signed-in Chrome session rendered the native P01 heading and **Run access and read checks** after the initial `2.0.0` install.
- `forge variables set` with encrypted stdin exited 0 and bound the synthetic targets to the development environment and designated agent. The redeploy exited 0 at `2.1.0`. `forge install list --json` still showed the approved Jira development install on major version 2. The installation granted only `read:servicedesk-request` and `read:jira-work`.
- Person 1 invoked **Run access and read checks** in signed-in Jira and supplied the sanitized result. The native probe returned `ok: true` with `role: agent`. Browser control was unavailable during this run, so the operator's pasted result is the evidence.

| Alias | Status | Public | Internal | Comment pages | Self-authored public | Advice | Warning |
|---|---|---:|---:|---:|---:|---|---|
| A | Closed | 1 | 2 | 2 | 1 | Yes | No |
| B | Open | 1 | 0 | 1 | 1 | No | Yes |
| J | Open | 1 | 0 | 1 | 1 | Yes | No |

All three reads returned `ok: true`, zero unknown public authors and no test reply. Enhanced Jira JQL returned A, B and J across two pages. The result included no internal note body. The wiki result was null, storage was false and the delivery action list was empty.

At this stage, restricted-user denial was still pending.

### Restricted-user replay, 22 Dec 2026 IST

The encrypted development configuration added a second, distinct actor for the same site and A/B/J targets. Forge lint and the read-only redeployment passed at version `2.2.0`. Person 1 opened the app as the restricted actor and supplied the sanitized native probe result.

| Alias | Request HTTP | Comments HTTP | Denial criterion |
|---|---:|---:|---|
| A | 200 | 200 | Failed |
| B | 200 | 200 | Failed |
| J | 200 | 200 | Failed |

The probe returned `ok: true` for the completed invocation with `role: "restricted"` and `denied: false`. Both Jira reads use Forge `asUser()`. The result discloses per-endpoint status and denial flags only. The original actor’s individual grants were not isolated. Restricted customer channel access is separate from Jira internal access. This run failed the access gate. [Atlassian service space access guidance](https://support.atlassian.com/jira-service-management-cloud/docs/manage-how-people-access-your-team-managed-service-space/)

### Private-space restricted replay, 22 Dec 2026 IST

Jira showed Open internal access despite a restricted customer channel. The approved change to Private was saved and verified. A dedicated standard Jira user had no admin role, agent seat or explicit space membership. Both actor and access setting changed, so this replay does not isolate the original cause.

The development package matched the default probe source and manifest at `12126e7`. Forge lint passed. The encrypted configuration retained the agent and A/B/J targets and replaced the restricted actor. Development `2.3.0` retained only `read:servicedesk-request` and `read:jira-work`. The native page opened and returned `ok: true`, `role: "restricted"` and `denied: true`.

| Alias | Request HTTP | Comments HTTP | Denial flags |
|---|---:|---:|---|
| A | 403 | 200, empty final page | Both true |
| B | 403 | 200, empty final page | Both true |
| J | 403 | 200, empty final page | Both true |

The probe accepts a 200 comment response only with an empty values array, zero size, zero start and a final page. The earlier agent baseline on `2.1.0` saw 3, 1 and 1 comments respectively. All six checks passed for this restricted actor. No storage, delivery or release operation was run.

### Validation after the private-space replay

Node 24 passed the P01 check (9 tests), typecheck, test:all (48 Node and 3 Vitest tests), build, test:ui (3 tests), npm lint and diff checks. The disposable two-scope package passed Forge lint. Root `forge lint` exited nonzero with one `MAJOR_VERSION_RULE` approval request for a scope change, zero errors and zero warnings. The root manifest is unchanged from the approved base and omits both development probe scopes. No major version approval or release deployment was made.
