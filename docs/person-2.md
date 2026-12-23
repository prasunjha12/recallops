# Person 2 · Backend, classification and independent verification

> Historical dispatch plan. See [current status](status.md) for merged work and [operating modes](modes.md) before interpreting the original wave instructions.

**Wave 2** · F01–F03 merged. Use the [accepted baseline](status.md), [branch instructions](../CONTRIBUTING.md) and [development guide](development.md). Run `npm ci` on Node 24 and `npx playwright install chromium` for browser checks. Keep fixture mode until P01 confirms live modes.

**Repository baseline** — Read AGENTS.md, CONTRIBUTING.md and README.md first. Reuse the registered Jira global page, JavaScript, Forge UI Kit, src/index.js and src/frontend/index.jsx. Follow README for local Node 24. The manifest currently specifies nodejs26.x for deployed functions. Preserve the app ID and runtime. Use JavaScript validation and JSDoc contracts. Local previews use mocked UI Kit boundaries. Verify the native UI separately in Jira. Run npm run lint, forge lint and git diff --check before a PR. Include the required contributor trailers. The sprint times are planning estimates. Get the current base SHA and due time from your teammate.

**Current assignments** — Dispatch C4 on B01, C5 on B02 and L1 on B03. Start with the [fixture dictionary](../fixtures/README.md). Exercise the second page of E and the redacted note in I before handing off reader and classifier results. Confirm synthetic identities and disposable records with P1.

| Agent | Ticket order | Responsibility |
|---|---|---|
| C4 · Codex Plus | B01 → B04 | JSM reader and safe correction |
| C5 · Codex Plus | B02 → B05 if time | Confluence adapter and discovery |
| L1 · Claude Plus | B03 → B06 | Evidence rules and independent negative controls |

P1 operates live probes. Send P1 the endpoint and permission requirements, then consume the published modes. Have C5 independently replay B03 and C4 replay B02 so the classifier author is not the sole reviewer. Send P1 the public exports and count checker. During R02 start with only the guide and installation link, and record any extra information the tester needed. Each teammate fixes issues in their own area. Send the verified results to P3 before recording.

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

## [B01](https://github.com/prasunjha12/recallops/issues/8) · Read JSM evidence and isolate the comment transport

**Person 2 · C4 · Codex Plus · Wave 2 · Must · 90 min**
Depends on F02 F03. Branch `p2/b01`.

### Copy-paste agent prompt

```text
You are C4, the Codex Plus worker for Person 2 on recallOps.
Execute B01 only — Read JSM evidence and isolate the comment transport. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F02 F03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/jsm/
checks/B01/ and evidence/B01/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Build v1 Reader.thread and Writer.publicReply with an injected user-context REST transport. Include closed requests, exhaust comment pages, preserve timestamps and verified role evidence, discard private bodies before output. Make transport callable only through the approved sender in the composition root. Supply a sanitized API mapping for Person 1.

Acceptance and replay
Test A/B/E/I, customer-only C, 403, 429, unknown role and missing public flag. Require public=true and a comment ID for success. Never retry POST. Check two-page E and zero PRIVATE-CANARY occurrences in the DTO and logs.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/B01/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Unknown role or visibility means review only. Defer live transport proof to Person 1.

Return evidence/B01/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [B02](https://github.com/prasunjha12/recallops/issues/9) · Read Confluence versions and find stale copies

**Person 2 · C5 · Codex Plus · Wave 2 · Must · 75 min**
Depends on F02 F03. Branch `p2/b02`.

### Copy-paste agent prompt

```text
You are C5, the Codex Plus worker for Person 2 on recallOps.
Execute B02 only — Read Confluence versions and find stale copies. Timebox 75 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F02 F03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/confluence/
checks/B02/ and evidence/B02/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Implement Reader.page using supplied page ID and version, normalize supported body text, compare selected old and current excerpts and check specified copy IDs. Exclude the source itself. Support manual source mode with explicit provenance. Keep denied, unsupported and unlinked states distinct.

Acceptance and replay
Show S v1 versus v2, detect D v1, reject a later D still containing stale advice, verify D with replacement, detect a changed S and keep denied D pending. Manual mode makes zero Confluence calls.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/B02/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
If linking fails, enable labeled manual source and reviewer-confirmed document follow-up. Remove automatic verification claims.

Return evidence/B02/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [B03](https://github.com/prasunjha12/recallops/issues/10) · Classify recommendations and exclusions

**Person 2 · L1 · Claude Plus · Wave 2 · Must · 75 min**
Depends on F02 F03. Branch `p2/b03`.

### Copy-paste agent prompt

```text
You are L1, the Claude Plus worker for Person 2 on recallOps.
Execute B03 only — Classify recommendations and exclusions. Timebox 75 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites F02 F03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/intelligence/
checks/B03/ and evidence/B03/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Build a pure classifier from normalized ordered evidence. Prioritize negation, provenance, questions, public versus internal and chronology over keyword matches. Detect known variants and later public corrections. Return label, reason code and evidence IDs. Use deterministic rules and reserve ambiguous cases for people.

Acceptance and replay
Assert the labeled cases A/B/C/E/F/H/I, unknown author, negated paraphrase, repeated advice after correction and retraction outside the original window. Only an eligible public recommendation can enable a draft. Provide a labeled decision matrix.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/B03/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Ambiguous meaning stays under review. Never infer actual harm or customer receipt from an agent reply.

Return evidence/B03/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [B04](https://github.com/prasunjha12/recallops/issues/11) · Approve, send once and reconcile

**Person 2 · C4 · Codex Plus · Wave 3 · Must · 90 min**
Depends on P01 B01 B03 P03. Branch `p2/b04`.

### Copy-paste agent prompt

```text
You are C4, the Codex Plus worker for Person 2 on recallOps.
Execute B04 only — Approve, send once and reconcile. Timebox 90 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites P01 B01 B03 P03. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/corrections/
checks/B04/ and evidence/B04/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Implement Sender.approve with v1 ports. Render a fixed preview using the approved replacement only. Match draft ID, owner, role, evidence and source revision. Check for a newer correction, obtain the durable claim, recheck before transport and persist the result. Reconcile by public ID or history. Support manual follow-up and no automatic reopening.

Acceptance and replay
Simulate two tabs, concurrent recalls, stale text, role revocation, a new public correction, blocked closed ticket and timeout after server acceptance. Zero unauthorized writes, at most one permitted POST and no blind retries. Unknown outcome remains unresolved until confirmed. Assert no internal text in drafts.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/B04/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Manual mode records approval, exposes safe copyable text and checks later public history. Never mark a copied draft as posted.

Return evidence/B04/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [B05](https://github.com/prasunjha12/recallops/issues/12) · Discover candidates within the selected scope

**Person 2 · C5 · Codex Plus · Wave 3 · Should · 75 min**
Depends on P01 B01 B02. Branch `p2/b05`.

### Copy-paste agent prompt

```text
You are C5, the Codex Plus worker for Person 2 on recallOps.
Execute B05 only — Discover candidates within the selected scope. Timebox 75 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites P01 B01 B02. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
src/discovery/
checks/B05/ and evidence/B05/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Implement paged project and space readers with server-built constrained queries. Include closed requests. Filter exposure timestamps while still reading later corrections. Deduplicate stable IDs. Explicit key mode is the default when discovery is unavailable.

Acceptance and replay
Closed A and D on page two are found, duplicate records collapse, unrelated project is excluded, caps and 429 produce partial coverage with cursor. Verify maximum 10 requests and 5 copy candidates for the demo.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/B05/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Drop discovery entirely if unproven. P05 uses supplied IDs and labels the actual scan scope.

Return evidence/B05/report.md and a concise handoff
- ID, owner, PASS / FAIL / BLOCKED, base and result SHA, PR or artifact reference
- Files changed, scope check, fixture version, selected mode
- Commands and browser steps, exit codes, assertion counts, expected vs actual
- Sanitized proof paths and independent reproduction instructions
- Blockers, limitations and any requested contract change
Stop at the timebox. Do not start another ticket.
```

## [B06](https://github.com/prasunjha12/recallops/issues/13) · Independently audit classification and outreach

**Person 2 · L1 · Claude Plus · Wave 3 · Must · 60 min**
Depends on B01 B02 B03 P01. Branch `p2/b06`.

### Copy-paste agent prompt

```text
You are L1, the Claude Plus worker for Person 2 on recallOps.
Execute B06 only — Independently audit classification and outreach. Timebox 60 minutes.
Base <SHA> | due <IST> | mode <confirmed mode or fixtures only>
Prerequisites B01 B02 B03 P01. Read the attached shared brief and accepted contracts.
Use the frozen interfaces. Inject fakes for unfinished dependencies.

Exclusive writes
qa/backend/
checks/B06/ and evidence/B06/
Do not edit files outside your scope. Work in an isolated checkout.
Do not change contracts, dependencies, manifests or wiring without named ownership.
Coordinate only through Person 2. Never ask a peer agent to edit a file.

Outcome and inputs
Create a separate adversarial test suite and public-comment count checker using accepted reader and classifier exports. Test against fixed envelopes for the sender while B04 runs. Export an injected sender conformance suite. Person 1 binds the real sender in P05 and replays the same cases against site observations.

Acceptance and replay
Reject false success, injected duplicate, internal leak, inaccessible document, stale correction and warning-as-instruction. Check total and public counts per target. Produce evidence of the negative controls and a small synthetic classification score with a denominator.

Supply the named check in your scope. Run from the repo root.
npx vitest run checks/B06/check.test.js
Include actual positive and negative assertions. A file-existence check is insufficient.
All checks must exit 0 with nonzero assertions. Distinguish fixture from live evidence.
No live writes, registration, installs or deploys by workers. Refer operator steps to the authorized human.
Never place secrets or private customer content in evidence.
If blocked, report at halfway and apply only the approved fallback.
Block automation on any duplicate or leak. Drop unmeasured speed claims and document the failing branch.

Return evidence/B06/report.md and a concise handoff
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
