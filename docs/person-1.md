# Person 1 · Platform, shared repository and release

> Historical dispatch plan. See [current status](status.md) for merged work and [operating modes](modes.md) before interpreting the original wave instructions.

**Wave 2** · F01–F03 merged. Use the [accepted baseline](status.md), [branch instructions](../CONTRIBUTING.md) and [development guide](development.md). Run `npm ci` on Node 24 and `npx playwright install chromium` for browser checks. Keep fixture mode until P01 confirms live modes.

**Repository baseline** — Read AGENTS.md, CONTRIBUTING.md and README.md first. Reuse the registered Jira global page, JavaScript, Forge UI Kit, src/index.js and src/frontend/index.jsx. Follow README for local Node 24. The manifest currently specifies nodejs26.x for deployed functions. Preserve the app ID and runtime. Use JavaScript validation and JSDoc contracts. Local previews use mocked UI Kit boundaries. Verify the native UI separately in Jira. Run npm run lint, forge lint and git diff --check before a PR. Include the required contributor trailers. The sprint times are planning estimates. Get the current base SHA and due time from your teammate.

**Current assignments** — Dispatch C1 on P01, C2 on P02 and C3 on P03. Use the injected authorization and store fakes for local checks. Confirm operator access before any site action. The original F01–F03 prompts below are historical.

| Agent | Ticket order | Responsibility |
|---|---|---|
| C1 · Codex Plus | F01 → P01 → P05 | Contracts, probes, integration and release candidate |
| C2 · Codex Plus | F02 → P02 → P04 | Bootstrap, authorization and workflow |
| C3 · Codex Plus | F03 → P03 | Fixtures, storage and independent replay of permission tests |

You own merge order and any changes to root configuration. Keep only one active root editor at a time. C1 and C3 can use the second wave to rerun P02 and P03 checks independently. Send P2 and P3 a foundation SHA, then a second SHA and mode record after P01. During P05 bind B06 to B04 and U05 to U04. Record the final counts and hand P2 the real external install URL and U06 guide privately. A passing lint result alone cannot release the app.

## Shared release · R01–R03

All three teammates share these three tickets. The 20 development tickets split 8 / 6 / 6 across Persons 1, 2 and 3. Start R01 after P05 passes and U06 is ready.

| Ticket | Person 1 | Person 2 | Person 3 |
|---|---|---|---|
| [R01](https://github.com/prasunjha12/recallops/issues/21) | Deploy the approved build and share the installation link | Check APIs, permissions and data access | Verify the deployed screens and navigation |
| [R02](https://github.com/prasunjha12/recallops/issues/22) | Investigate integration failures and coordinate fixes | Run the independent clean install and E2E test | Test usability and check the judge instructions |
| [R03](https://github.com/prasunjha12/recallops/issues/23) | Write the Forge architecture explanation | Check technical claims against the test results | Prepare the demo video and entry, then coordinate publication |

Run each shared prompt once. C1 records R01, the independent verifier records R02 and L2 records R03. Each teammate contributes their results to the same ticket. Review the evidence together before moving on. All three review the final entry before the authorized representative submits it.

## Dispatch instructions

Give each agent only the prompt for its current ticket and the shared brief below. Fill the base SHA, due time and mode. The linked GitHub issues include the brief. Keep one active ticket per agent. Commands describe checks the worker must supply and run. A new ticket owns its named check files. A passing fixture test never certifies live behavior.

## [F01](https://github.com/prasunjha12/recallops/issues/1) · Freeze v1 contracts and ownership

**Person 1 · C1 · Codex Plus · Wave 0 · Must · 60 min**
Depends on Kickoff. Branch `p1/f01`.

### Copy-paste agent prompt

```text
You are C1, the Codex Plus worker for Person 1 on recallOps.
Execute F01 only — Freeze v1 contracts and ownership. Timebox 60 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites Kickoff. Read the attached shared brief and accepted contracts.
You are creating the first contract. Use the brief and ownership table as inputs.

Exclusive writes
contracts/, docs/ownership.md
checks/F01/ and evidence/F01/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Translate the shared v1 brief into runtime-validated schemas, typed port declarations, client examples, allowed state transitions and the ticket-to-path map. Use dependency-free Node assertions until the toolchain lands. Publish the exact exports and error types for every adapter. Define common view props, data-testid conventions and mock call counters.

Acceptance and replay
Accept valid start and approval payloads. Reject extra actor, supplied comment body, stale revision and illegal close. Check path owners and all seven client methods. Publish a versioned interface inventory. No worker may infer missing types.

Supply the named check in your scope. Run from the repo root.
node --test checks/F01/check.test.mjs
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
If a platform field is unknown, keep it optional and mark it unverified. Block only dependent adapters.

Return evidence/F01/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [F02](https://github.com/prasunjha12/recallops/issues/2) · Prepare the existing Forge app and test harness

**Person 1 · C2 · Codex Plus · Wave 1 · Must · 75 min**
Depends on F01. Branch `p1/f02`.

### Copy-paste agent prompt

```text
You are C2, the Codex Plus worker for Person 1 on recallOps.
Execute F02 only — Prepare the existing Forge app and test harness. Timebox 75 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F01. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
manifest.yml, package.json, package-lock.json, .gitignore, .env.example, root Vite/Vitest/Playwright configs, index.html, src/index.js, src/frontend/index.jsx, tools/base/
checks/F02/ and evidence/F02/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Preserve the existing registered Jira global page, UI Kit and resolver. Add the planned test, check, build and fixture-preview scripts using the existing root lockfile. Provide an isolated preview loader for feature modules even if siblings are missing. Exclude mock clients and probe controls from production.

Acceptance and replay
From a fresh clone install cleanly, compile, build and lint. Verify one registered ID matches operator record. Open preview root, see recallOps heading and no console errors. Attach screenshot, dependency versions, and app identity confirmation. Hand root files to Person 1 after merge.

Supply the named check in your scope. Run from the repo root.
npm ci
npx playwright install chromium
npm run typecheck
npm run test:all
npm run build
npm run test:ui
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
node --test checks/F02/check.test.mjs
Use a clean checkout for the final build. Save the browser states, build ID and sanitized logs.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
If registration or consent is missing, return BLOCKED for deployment. Other people can still design against v1.

Return evidence/F02/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [F03](https://github.com/prasunjha12/recallops/issues/3) · Publish shared fixtures and fake ports

**Person 1 · C3 · Codex Plus · Wave 1 · Must · 60 min**
Depends on F01. Branch `p1/f03`.

### Copy-paste agent prompt

```text
You are C3, the Codex Plus worker for Person 1 on recallOps.
Execute F03 only — Publish shared fixtures and fake ports. Timebox 60 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F01. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
fixtures/, tools/fakes/
checks/F03/ and evidence/F03/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Build the v1 synthetic seeds, typed fake Client, reader, store and writer with call counters. Provide time control, paging, double click, access denial, stale revision, 429 and lost acknowledgment scenarios. Supply independent feature preview data. Use Node built-ins for the seed check so F02 can run concurrently.

Acceptance and replay
Assert S/A/B/D produces one actionable reply, one excluded warning and one pending copy. Confirm E correction on page two, redaction of I, mock writer call counts, reproducible reset and isolation of two installations. No live targets in fixtures.

Supply the named check in your scope. Run from the repo root.
node --test checks/F03/check.test.mjs
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Use normalized synthetic envelopes while measured site responses are unavailable. Label synthetic data explicitly.

Return evidence/F03/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [P01](https://github.com/prasunjha12/recallops/issues/4) · Prove deployment and lock live modes

**Person 1 · C1 · Codex Plus · Wave 2 · Must · 90 min**
Depends on F02 F03. Branch `p1/p01`.

### Copy-paste agent prompt

```text
You are C1, the Codex Plus worker for Person 1 on recallOps.
Execute P01 only — Prove deployment and lock live modes. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F02 F03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
tools/probes/, docs/modes.md, manifest.yml, src/index.js, src/frontend/index.jsx
checks/P01/ and evidence/P01/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Assemble a development-only probe screen with minimal user-context reads, one authorized disposable comment test, create-only storage contention, version lookup and app sharing preflight. Person 1 operates the site. Record roles, active scopes, response shapes, public counts, actual workflow transitions and selected modes. Verify the clean shell can be shared externally. Remove probe UI from the release build.

Acceptance and replay
Load Jira Apps → recallOps as agent and restricted user. Prove denial, read closed A and warning B, compare S versions and D when linked. Test closed and open disposable twins with one approval apiece. Record 20 concurrent claim attempts with one winner. Save sanitized P01 modes and before/after screenshot log. Production sharing preflight must distinguish eligibility from a completed install.

Supply the named check in your scope. Run from the repo root.
npm ci
npx playwright install chromium
npm run typecheck
npm run test:all
npm run build
npm run test:ui
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
node --test checks/P01/check.test.mjs
Use a clean checkout for the final build. Save the browser states, build ID and sanitized logs.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
If closed posting fails or reopens the request, use J. If claims or writes fail, select manual reconciliation. If wiki connection fails, select manual source. Missing safe JSM access blocks the live gate.

Return evidence/P01/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [P02](https://github.com/prasunjha12/recallops/issues/5) · Enforce resolver authorization

**Person 1 · C2 · Codex Plus · Wave 2 · Must · 75 min**
Depends on F02 F03. Branch `p1/p02`.

### Copy-paste agent prompt

```text
You are C2, the Codex Plus worker for Person 1 on recallOps.
Execute P02 only — Enforce resolver authorization. Timebox 75 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F02 F03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/resolvers/
checks/P02/ and evidence/P02/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Build a typed handler factory for all seven v1 operations with injected services. Derive actor and installation from trusted context. Enforce project role, recall creator, target membership and current access on every relevant read or mutation. Reject client-supplied identity, raw draft and visibility. Redact lost-access evidence.

Acceptance and replay
Directly invoke handlers as valid agent, requester, stranger, revoked agent and wrong installation. Only authorized requests succeed. Invalid input, swapped target and forged actor trigger zero writes. Return typed DENIED or INVALID without sensitive text.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/P02/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Without positive permission proof deny the action and expose an actionable error.

Return evidence/P02/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [P03](https://github.com/prasunjha12/recallops/issues/6) · Persist recall history and reserve sends

**Person 1 · C3 · Codex Plus · Wave 2 · Must · 90 min**
Depends on F02 F03. Branch `p1/p03`.

### Copy-paste agent prompt

```text
You are C3, the Codex Plus worker for Person 1 on recallOps.
Execute P03 only — Persist recall history and reserve sends. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F02 F03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/storage/
checks/P03/ and evidence/P03/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Implement v1 Store using Forge KVS behind an injected storage port. Guard revisions with create-only writes. Isolate installation and owner data, persist resumable progress, replay start safely and retain the send reservation across reloads and repeated recalls. Recover durable events when derived view writes fail.

Acceptance and replay
Race 20 reservations for the same instruction and request. Require one winner, one revision winner, no duplicate start, distinct tenant state and successful replay after interruption. A lost acknowledgment leaves the claim held. Persist no internal body.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/P03/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
If conditional writes are unproven, force manual-only delivery and preserve review history.

Return evidence/P03/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [P04](https://github.com/prasunjha12/recallops/issues/7) · Implement the recall lifecycle

**Person 1 · C2 · Codex Plus · Wave 3 · Must · 90 min**
Depends on P01 P02 P03. Branch `p1/p04`.

### Copy-paste agent prompt

```text
You are C2, the Codex Plus worker for Person 1 on recallOps.
Execute P04 only — Implement the recall lifecycle. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites P01 P02 P03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/orchestration/
checks/P04/ and evidence/P04/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Implement start, get, bounded scan, decide, approve delegation and close with injected v1 ports. Pin source versions. Merge evidence by target. Honor cursors, revisions, date bounds, unresolved decisions and new corrections. Assign D locally. Re-read D before verifying. Keep history and ownership through reloads.

Acceptance and replay
Run S/A/B/D, replay a cursor, reload, simulate partial read, send via fake, rescan twice. Assert one posted, one excluded and D pending. Deny early close. Verify a newer corrected D then close. A changed source invalidates the draft and a 403 preserves an open gap.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/P04/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Reduce batch size to one target. Keep incomplete coverage visible and disallow false closure.

Return evidence/P04/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [P05](https://github.com/prasunjha12/recallops/issues/20) · Integrate and prove the real workflow

**Person 1 · C1 · Codex Plus · Wave 4 · Must · 90 min**
Depends on P04 B04 B06 U04 U05. Branch `p1/p05`.

### Copy-paste agent prompt

```text
You are C1, the Codex Plus worker for Person 1 on recallOps.
Execute P05 only — Integrate and prove the real workflow. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites P04 B04 B06 U04 U05. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/index.js, src/frontend/index.jsx, manifest.yml, qa/integration/
checks/P05/ and evidence/P05/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Person 1 merges accepted modules in the published order. Wire real resolver services and Client, compose views, bind selected modes and remove probes. Include B05 only if accepted. Run the development app on approved synthetic data. Use the first half for A/B with explicit keys and the second half for S/A/B/D. Capture request visibility and IDs independently in JSM.

Acceptance and replay
Run the live protocol in the brief. Confirm no writes before approval, stale second tab cannot resend, two rescans preserve D, permission refusal is safe, verification unlocks close. Attach Jira screenshots, sanitized counts and version. Explicitly label any manual step. Repeat affected tests after a wiring change.

Supply the named check in your scope. Run from the repo root.
npm ci
npx playwright install chromium
npm run typecheck
npm run test:all
npm run build
npm run test:ui
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
npx vitest run checks/P05/check.test.js
Use a clean checkout for the final build. Save the browser states, build ID and sanitized logs.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Return failing module to its owner with a minimal regression. Cut broad discovery first. Never ship fixtures in place of a live service.

Return evidence/P05/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [R01](https://github.com/prasunjha12/recallops/issues/21) · Freeze candidate and provide judge installation link

**Shared by all three teammates · C1 · Codex Plus · Wave 5 · Must · 90 min**
Depends on P05 U06. Branch `shared/r01`.

### Copy-paste agent prompt

```text
You are C1, the Codex Plus working with all three recallOps teammates.
Execute R01 only — Freeze candidate and provide judge installation link. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites P05 U06. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Shared responsibilities
Person 1 — Deploy the approved build and share the installation link.
Person 2 — Check APIs, permissions and data access.
Person 3 — Verify the deployed screens and navigation.
Record all three contributions in one report. Review the results together.

Exclusive writes
release/candidate/, manifest.yml, src/index.js, src/frontend/index.jsx
checks/R01/ and evidence/R01/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 1. Never ask a peer agent to edit a file.

Outcome and inputs
Freeze a clean SHA with recorded modes and scopes. Person 1 performs the authorized production deployment and external Sharing configuration. Verify build provenance, exclusion of probes, installed app version and noncontributor installation landing page. Give Person 2 the actual URL, guide, release SHA and verified mode list through a private channel.

Acceptance and replay
Run clean Build and inspect the external install page as a noncontributor. Capture version, app ID, timestamps, sanitized screenshots, exact required products and a check that production artifacts contain no mock clients. State external install is pending R02.

Supply the named check in your scope. Run from the repo root.
npm ci
npx playwright install chromium
npm run typecheck
npm run test:all
npm run build
npm run test:ui
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
node --test checks/R01/check.test.mjs
Use a clean checkout for the final build. Save the browser states, build ID and sanitized logs.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Use an unlicensed shareable candidate. If an external admin cannot reach installation, stop release and fix distribution.

Return evidence/R01/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [R02](https://github.com/prasunjha12/recallops/issues/22) · Independently install and replay the judge flow

**Shared by all three teammates · Verifier · independent verifier · Wave 6 · Must · 90 min**
Depends on R01. Branch `shared/r02`.

### Copy-paste agent prompt

```text
You are Verifier, the independent verifier working with all three recallOps teammates.
Execute R02 only — Independently install and replay the judge flow. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites R01. Read the attached shared brief and accepted contracts.
For the black-box phase open only the guide and install URL. Review internals afterward.

Shared responsibilities
Person 1 — Investigate integration failures and coordinate fixes.
Person 2 — Run the independent clean install and E2E test.
Person 3 — Test usability and check the judge instructions.
Record all three contributions in one report. Review the results together.

Exclusive writes
qa/judge/
checks/R02/ and evidence/R02/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Person 2 arranges a fresh verification session using only the release link and judge guide first. Use a second clean site, noncontributor admin, new browser profile and fresh test records. No tunnel or developer data. After the black-box run compare to the release SHA and replay automated checks from a clean clone.

Acceptance and replay
Run the full live protocol, including restricted user, no original tenant data, manual or automated send proof, public count deltas, rescan twice and verified closure. Capture setup duration, screenshots, actual steps and discrepancies. Fail if undocumented help was required. Independently validate snapshots using the count checker.

Supply the named check in your scope. Run from the repo root.
npm ci
npx playwright install chromium
npm run typecheck
npm run test:all
npm run build
npm run test:ui
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
node --test checks/R02/check.test.mjs
Use a clean checkout for the final build. Save the browser states, build ID and sanitized logs.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
The authorized independent admin operates the clean site. Follow the live protocol after the unguided installation.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Return reproducible defect to Person 1. Repeat the clean install after a release change. A mock-only run cannot pass.

Return evidence/R02/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [R03](https://github.com/prasunjha12/recallops/issues/23) · Record, publish and confirm the submission

**Shared by all three teammates · L2 · Claude Plus · Wave 7 · Must · 90 min**
Depends on R02. Branch `shared/r03`.

### Copy-paste agent prompt

```text
You are L2, the Claude Plus working with all three recallOps teammates.
Execute R03 only — Record, publish and confirm the submission. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites R02. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Shared responsibilities
Person 1 — Write the Forge architecture explanation.
Person 2 — Check technical claims against the test results.
Person 3 — Prepare the demo video and entry, then coordinate publication.
Record all three contributions in one report. Review the results together.

Exclusive writes
submission/final/, submission/video/, submission/receipt/
checks/R03/ and evidence/R03/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 3. Never ask a peer agent to edit a file.

Outcome and inputs
Use only R02-verified features. Prepare final English materials and a 3:45–4:15 walkthrough, record the real installed app, verify rights and remove private data. Person 3 coordinates the authorized representative for public YouTube upload and Devpost submission. Include actual install link, judge guide, Apps for Business Teams category, Forge explanation and only proven bonuses.

Acceptance and replay
Check video streams and duration, compare every claim to R02, open public video signed out and confirm installation URL. All three teammates review the final entry before the authorized representative submits. Refresh Devpost, record submitted status and timestamp before cutoff, and verify saved links. Keep sanitized receipt and report. Allow separate upload-processing buffer.

Supply the named check in your scope. Run from the repo root.
ffprobe -v error -show_entries format=duration:stream=codec_type -of json submission/video/demo.mp4
node --test checks/R03/check.test.mjs
Check public playback, video and audio streams, runtime below 300 seconds and actual submission receipt.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
Prepare and verify artifacts. The authorized representative performs public actions.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
If recording fails, use one continuous take of the verified core. If publication is processing, report pending until public playback and submission receipt are confirmed.

Return evidence/R03/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## Write ownership by ticket

Each ticket also owns its matching checks and evidence directories. Sequence shared root edits F02 → P01 → P05 → R01. F01 owns contract revisions throughout.

|Ticket|Owner|Exclusive paths|
|---|---|---|
| [F01](https://github.com/prasunjha12/recallops/issues/1) | Person 1 · C1 | contracts/, docs/ownership.md |
| [F02](https://github.com/prasunjha12/recallops/issues/2) | Person 1 · C2 | manifest.yml, package.json, package-lock.json, .gitignore, .env.example, root Vite/Vitest/Playwright configs, index.html, src/index.js, src/frontend/index.jsx, tools/base/ |
| [F03](https://github.com/prasunjha12/recallops/issues/3) | Person 1 · C3 | fixtures/, tools/fakes/ |
| [P01](https://github.com/prasunjha12/recallops/issues/4) | Person 1 · C1 | tools/probes/, docs/modes.md, manifest.yml, src/index.js, src/frontend/index.jsx |
| [P02](https://github.com/prasunjha12/recallops/issues/5) | Person 1 · C2 | src/resolvers/ |
| [P03](https://github.com/prasunjha12/recallops/issues/6) | Person 1 · C3 | src/storage/ |
| [P04](https://github.com/prasunjha12/recallops/issues/7) | Person 1 · C2 | src/orchestration/ |
| [P05](https://github.com/prasunjha12/recallops/issues/20) | Person 1 · C1 | src/index.js, src/frontend/index.jsx, manifest.yml, qa/integration/ |
| [B01](https://github.com/prasunjha12/recallops/issues/8) | Person 2 · C4 | src/jsm/ |
| [B02](https://github.com/prasunjha12/recallops/issues/9) | Person 2 · C5 | src/confluence/ |
| [B03](https://github.com/prasunjha12/recallops/issues/10) | Person 2 · L1 | src/intelligence/ |
| [B04](https://github.com/prasunjha12/recallops/issues/11) | Person 2 · C4 | src/corrections/ |
| [B05](https://github.com/prasunjha12/recallops/issues/12) | Person 2 · C5 | src/discovery/ |
| [B06](https://github.com/prasunjha12/recallops/issues/13) | Person 2 · L1 | qa/backend/ |
| [U01](https://github.com/prasunjha12/recallops/issues/14) | Person 3 · L2 | src/frontend/dashboard/, src/frontend/theme/ |
| [U02](https://github.com/prasunjha12/recallops/issues/15) | Person 3 · C6 | src/frontend/setup/ |
| [U03](https://github.com/prasunjha12/recallops/issues/16) | Person 3 · C7 | src/frontend/review/ |
| [U04](https://github.com/prasunjha12/recallops/issues/17) | Person 3 · C6 | src/frontend/actions/ |
| [U05](https://github.com/prasunjha12/recallops/issues/18) | Person 3 · C7 | src/frontend/history/, qa/browser/ |
| [U06](https://github.com/prasunjha12/recallops/issues/19) | Person 3 · L2 | demo/, submission/draft/ |
| [R01](https://github.com/prasunjha12/recallops/issues/21) | Shared · C1 edits | release/candidate/, manifest.yml, src/index.js, src/frontend/index.jsx |
| [R02](https://github.com/prasunjha12/recallops/issues/22) | Shared · Verifier edits | qa/judge/ |
| [R03](https://github.com/prasunjha12/recallops/issues/23) | Shared · L2 edits | submission/final/, submission/video/, submission/receipt/ |

## Shared brief for all three people

The demo starts with a withdrawn sync workaround. Trace it to a closed Jira Service Management (JSM) request and a Confluence copy. Explain why an agent's recommendation needs review while a warning and an internal note do not. A support teammate approves one correction. Rescan twice and prove the public reply count stays stable while the copied page remains open. Verify the document fix and close the recall.

**One repo, one Forge app, nine sessions.** P1 has C1/C2/C3, P2 has C4/C5/L1, P3 has C6/C7/L2. C means Codex Plus and L means Claude Plus. All three teammates share R01–R03. Person 2 arranges a fresh verifier for R02. If unavailable, use a fresh, isolated session from P2's pool without implementation history. P1 owns merges, app identity, dependencies, manifests and site operations. P2 operates the independent judge test with an authorized admin. P3 coordinates the authorized team representative for publication. No agent-to-agent coordination.

**Timing assumption** — Approval and a shared GitHub repository by 21 Dec 2026 at 23:00 IST. Deadline 23 Dec at 01:30 IST. Aim to submit by 22 Dec at 21:30 IST. All times below are IST. These are estimates for a staffed overnight sprint. Start early whenever prerequisites pass. If starting late, shorten the recovery window, drop B05 and preserve clean installation and publication time.

| Window | Required output |
|---|---|
| Dec 21, 23:00–00:00 | F01 contract accepted. P2 prepares permission questions. P3 checks recording access and sketches the flow. |
| Dec 22, 00:00–01:15 | F02 and F03 in parallel against accepted F01. P1 merges shell first, fixtures second. |
| 01:15–01:45 | P1 checks a clean clone. Publish foundation SHA, v1, test commands and live operator availability. |
| 01:45–03:15 | All nine slots run P01–P03, B01–B03 and U01–U03 against the same SHA. Only P1 operates live probes. |
| 03:15–03:45 | Merge isolated results. Lock source, author, delivery, storage, search and distribution modes and publish the new SHA. |
| 03:45–05:15 | P04, B04–B06 and U04–U06. C1 and C3 independently replay permissions and persistence tests. |
| 05:15–05:45 | Review, merge and pin accepted SHA. Drop B05 on delay. |
| 05:45–07:15 | P05 proves the thin slice then the full live demo. |
| 07:15–08:45 | R01 freezes the actual candidate and external install URL. |
| 08:45–10:15 | R02 independent installation and E2E. |
| 10:15–16:30 | Recovery reserve for failed gates, clean retest and operator availability. If green, record immediately. |
| 16:30–18:00 latest planned production window | R03 records and finalizes entry. Allow separate upload processing and form recovery through 21:30. Submit immediately on verified readiness. |
| 21:30–01:30 | Four-hour emergency margin ending Dec 23. A draft is incomplete. |

### Working agreement

One branch per ticket, one clean checkout per agent. P1 provides the exact repository URL, approved base SHA, contract version, selected delivery mode and due time via the teammates. Replace the placeholders below. Use the actual ID and lowercase branch convention, for example `p2/b04`. Run from a separate parent folder for each checkout. Use local-only preparation until publication is authorized.

```sh
git clone <REPO_URL> recallops-<ID>
cd recallops-<ID>
git switch -c <BRANCH> <BASE_SHA>
git rev-parse HEAD
```

After bootstrap, run `npm ci` and, for browser checks, `npx playwright install chromium`. Use separate local ports or separate machines for concurrent previews. Each task owns its listed paths plus `checks/<ID>/` and `evidence/<ID>/`. Work from the pinned SHA. Only P1 changes global files. Do not commit secrets, browser profiles, private site identifiers, raw tenant exports or video binaries. Share large assets privately with a checksum and access instructions. Capture sanitized logs and screenshots. Use `git status --short`, `git diff --check` and `git diff --name-only <BASE_SHA>...HEAD` after committing. Each human reviews their agent's diff and returns a single scoped PR to P1.

If a contract is missing, send the failing input, expected output and proposed typed delta to your human owner. P1 alone commissions a new v1 revision under F01. Pause dependents, update mocks first, republish the SHA and replay consumers. For a failed gate return a regression to the original owner under the same ticket, allow 60 minutes, then re-run the failed test and the gate. A changed release invalidates R02 and any affected footage. Keep unrelated work on frozen fakes.

### Contract v1 brief

F01 is authoritative after merge. All IDs are opaque strings, dates UTC [from,to), revisions positive integers. Use strict runtime checks and JSDoc-typed JavaScript exports from contracts/. Successful results carry {ok:true,data}. Errors carry {ok:false,error:{code,retryAfter?}} using INVALID, DENIED, STALE, PARTIAL, BUSY, BLOCKED, UNCERTAIN or RETRY. The server derives identity and installation from trusted context. Never accept actor, role, visibility or arbitrary public text from approval input.

```text
Source   {mode:page|manual, pageId?, oldVersion?, currentVersion?, oldText,
          replacement, affectedVersion, variants[]}
Scope    {projectKey, requestKeys[], spaceId?, pageIds[], from, to}
Recall   {id, ownerId, source, scope, revision, phase:open|closed,
          coverage:pending|complete|partial, gaps[]}
Evidence {targetId, evidenceId, kind, authorRole, visibility, at, version?,
          excerpt?, permalink}
Finding  {id, targetId, evidenceIds[], label, reason, state, assignee?,
          evidenceRevision, draftId?, draft?, publicCommentId?}
Event    {id, recallId, findingId?, actorId, at, action, reason, revision, externalId?}
View     {recall, findings[], evidence[], events[], nextCursor?, counts}
Client.source(pageId,oldVersion) -> Source
Client.start(clientId,source,scope) -> View
Client.get(recallId or latest) -> View or empty
Client.scan(recallId,revision,runId,cursor?) -> View
Client.decide(recallId,findingId,revision,evidenceRevision,action,reason,assignee?) -> View
Client.approve(recallId,findingId,revision,evidenceRevision,draftId) -> View
Client.close(recallId,revision) -> View
```

Methods use one named-argument object and the Result envelope. Actions are exclude, assign, escalate, confirm and verify. F01 freezes Reader.thread, Reader.page, optional Reader.requests and Reader.pages, Writer.publicReply, Store.load/commit/claim, Auth.canReview, Matcher.classify, Scanner.step and Sender.approve, with fakes for each. Feature views take an injected Client, current View, onChange and selection callback where relevant. F02 supplies preview routes /dashboard, /setup, /review, /actions, /history and /journey with a scenario selector and visible fake-call counters. Missing sibling components use slots. F03 supplies fixtures only. P05 binds real components and production adapters. No production fixture fallback.

**Rules for every ticket** — Limit demo scope to one project and space with up to 10 requests and 5 copy candidates. Read all relevant comment pages, including later corrections. A gap blocks closure. Restrict access to the recall creator with current project and target permissions. Use independently verified agent role or verified self-authored agent advice. Ambiguous evidence stays under review. Drop internal bodies before persistence, UI, logging or drafting. Use only the approved replacement in a fixed customer template. No bulk sends, automatic reopening or automatic approval. Reserve by installation + stable withdrawal identity + request across runs and recalls. Recheck current history and draft. Never blindly retry a timed-out send. A posted comment proves posting only. Only a complete scan with all actions resolved can close.

### Fixture dictionary

| Alias | Synthetic input and expected behavior |
|---|---|
| S | Confluence v1 “Disable automatic sync and refresh manually every 24 hours.” v2 “Keep automatic sync enabled and run Sync Check.” Product 4.2. |
| A | Closed request. Agent publicly recommends v1. Internal note contains PRIVATE-CANARY. One reviewable recommendation, zero leaked text. |
| B | Agent says “Do not disable automatic sync.” Exclude the warning. |
| C | Customer asks “Should I disable sync?” No recommendation. |
| D | Different page still copying v1. Pending until the later correction is verified. |
| E | Recommendation then public correction on page two after the date window. Show both. Suppress repeat outreach. |
| F | “Turn off auto-sync and refresh daily.” Confirm paraphrase before drafting. |
| H | Customer reports missing records. Escalate for investigation. |
| I | Internal note only. Exclude with no public draft. |
| J | Open synthetic equivalent of A. Alternative when workflow blocks or automatically reopens A. |
| X | Unknown author, stale revision, permission loss, 403, 429, interrupted scan, simultaneous approval, timeout after acceptance. |

### Live protocol and stop conditions

Use fresh synthetic records per test, with disposable twins for probes. P1 confirms the test site, authorization, operator and allowed request aliases before writes. Never reuse real customer cases. P2 repeats these steps independently during R02 on a clean site.

1. In Jira Apps open recallOps as the support agent. Capture baseline public counts and actual request statuses. Start with explicit A/B. Show the exact public recommendation and excluded warning. Open the restricted profile and prove no access to the recall.
2. Review the proposed replacement. Confirm zero writes before approval. Approve once, then retry from a stale second tab. Confirm the real public reply ID and text in JSM. A increases by one and B by zero. If A is blocked or would reopen, preserve A as manual and demonstrate on J. If safe automated delivery is unavailable, an authorized agent posts manually and the app detects the correction. Label the path, with zero app writes.
3. Use fresh S/A/B/D for the full run. Select the old and current source, assign D, approve as above, reload and rescan twice. Confirm no additional public replies and D still pending. No internal text appears. Attempt early close and expect refusal. Correct D manually, verify the later version, then close. In manual source mode record a reviewer attestation and label it. If A remains blocked, keep it open and demonstrate closure on a separate resolved recall.
4. Capture sanitized before/after IDs, public counts, screenshots, transcript, mode and build version. A duplicate, private leak, unauthorized operation, missing JSM read, unverified install or fabricated completion blocks release. Return the evidence to P1. Fix, replay and promote only when green.

**Source links** — [Codegeist challenge](https://codegeist2026.devpost.com/) · [Official rules](https://codegeist2026.devpost.com/rules) · [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)
