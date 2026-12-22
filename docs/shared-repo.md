# recallOps · Shared repository launch

> Historical dispatch plan. See [current status](status.md) for merged work and [operating modes](modes.md) before interpreting the original wave instructions.

**Foundation accepted.** F01, F02 and F03 merged in order. [Status](status.md) records the verified SHA, open tickets and live gates. See [development](development.md) for setup and tests.

**Repository baseline** — Read AGENTS.md, CONTRIBUTING.md and README.md first. Reuse the registered Jira global page, JavaScript, Forge UI Kit, src/index.js and src/frontend/index.jsx. Follow README for local Node 24. The manifest currently specifies nodejs26.x for deployed functions. Preserve the app ID and runtime. Use JavaScript validation and JSDoc contracts. Local previews use mocked UI Kit boundaries. Verify the native UI separately in Jira. Run npm run lint, forge lint and git diff --check before a PR. Include the required contributor trailers. The sprint times are planning estimates. Get the current base SHA and due time from your teammate.

[Person 1](person-1.md) · [Person 2](person-2.md) · [Person 3](person-3.md) · [GitHub Issues](https://github.com/prasunjha12/recallops/issues)

Start with Wave 2 using the dispatch template below. Each GitHub issue includes the agent prompt. Use the person and shared labels to filter the backlog.

## Original kickoff checklist (historical)

1. Person 1 confirms access for all teammates, shares the current main SHA and dispatches F01. C2 checks tooling and C3 reviews fixture coverage before editing.

2. **Person 1** records the initial SHA with `git rev-parse HEAD`. Send C1 the F01 prompt, that SHA and this brief. F01 runs first. Use the existing scaffold. C2 checks local tool and account readiness. C3 checks fixture coverage on paper. No parallel edits to root files.
3. **Person 2** confirms the JSM project, agent, requester, restricted user, same-site Confluence space, permitted disposable twins and second clean test site with an independent admin. Prepare example responses or permission questions outside the repo. Give P1 aliases and access confirmations through a private channel.
4. **Person 3** confirms the demo story, recording tools, public YouTube access, registered Devpost team and authorized representative. Prepare a sketch and seed walkthrough outside the repo. D is a copied document, A is the closed request, B is the warning. Agree which test records can be changed.
5. **Everyone** agrees on one repo URL, owner names, review cutoff, permitted live operations and access windows. P1 distributes the pinned SHA and handoff files. Workers report only to their own person. The people route cross-team conflicts through P1.

## Merge order

The first three rows record the completed foundation sequence. Continue at the first nine-way wave.

| When | Action and release condition |
|---|---|
| First | C1 completes F01. P1 reruns `node --test checks/F01/check.test.mjs`, checks exports, ownership, sample payloads and errors. Publish the F01 SHA. |
| Then in parallel | C2 takes F02 and C3 takes F03 from that SHA. Keep the existing app ID. F03 uses Node-only checks and never touches root config. |
| Join | P1 merges F02 then F03. Rerun both checks and the clean build below. Pin the accepted SHA as the foundation. Every worker receives this exact revision. |
| First nine-way wave | C1 P01, C2 P02, C3 P03, C4 B01, C5 B02, L1 B03, L2 U01, C6 U02, C7 U03. Agent work on fakes can proceed while P1 tests the disposable site. |
| Mode decision | P1 reviews P01 first and publishes docs/modes.md. Merge P02, P03, B01, B02, B03, U01, U02, U03 individually with each ticket's test. Stop affected consumers on contract drift. |
| Workflow join | Merge P04, B04, B06, U04, U05 and U06. Accept B05 only if its tests pass on time. Re-run browser checks with the real action slot. C1 integrates under P05. |
| Release | P05 live proof → R01 production candidate → R02 independent clean install → R03 verified video and confirmed submission. Keep evidence for each transition. |

### Foundation tree to hand to the team

```text
contracts/                 F01   schemas, types and ports
docs/ownership.md           F01   exact paths, exports and review owners
manifest.yml                F02   single Forge identity and resource wiring
package.json + lockfile     F02   one root dependency set
.env.example                F02   names only, ignored local values
src/index.js                 F02   composition root, later P01/P05/R01
src/frontend/index.jsx       F02   native production shell
tools/base/                 F02   build, preview commands and independent slots
fixtures/ + tools/fakes/    F03   deterministic data and mock adapters
checks/<ID>/                each  replayable verification
evidence/<ID>/              each  sanitized reports and references
```

[.env.example](../.env.example) lists local-only RO_SITE, RO_JUDGE_SITE, RO_PROJECT, RO_SPACE_ID, RO_SOURCE_ID, RO_OLD_VERSION, RO_COPY_ID, RO_CLOSED_KEY, RO_OPEN_KEY, RO_WARNING_KEY and RO_RUN. No API tokens in source, prompts or logs. Confirm authenticated Forge CLI and current supported runtime. Use the existing registered app only. P1 records actual endpoint scopes and approves dependency changes centrally.

### Foundation acceptance from a separate clean clone

```sh
npm ci
npx playwright install chromium
node --test checks/F01/check.test.mjs
node --test checks/F02/check.test.mjs
node --test checks/F03/check.test.mjs
npm run typecheck
npm run test:all
npm run build
npm run test:ui
npm run lint
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git diff --check
npm run preview:fixtures
```

The last command starts the preview. Open http://127.0.0.1:4173 and confirm the shell loads and each route can display its mock scenario or an isolated slot. Playwright manages its own preview server. Stop the manual preview before running it. Require nonzero test counts, zero failures, one app ID, no mock bindings in production and no untracked credentials. The combined fixture replay passed. Verify native Jira separately with the authorized operator.

### Paste this dispatch message to both other owners

Fill the remaining fields and check the base against the current dispatch before sending.

```text
recallOps foundation accepted
Repository https://github.com/prasunjha12/recallops.git    Branch main
Base SHA 969c2ae77adb2016fcd7d91613746f9fa5f72c1b    Contract v1
Wave 2    Owner <PERSON>    Due <DATE AND TIME IST>
Assigned IDs <ID → AGENT, ID → AGENT, ID → AGENT>
Mode: fixtures only pending P01
Approved live operator and scope <PERSON + ALIASES or none>
Use one isolated checkout per ticket. Paste the matching prompt with its brief.
Return one scoped PR per ticket, exact test output and sanitized proof.
Send contract gaps and blocked assumptions to Person 1.
```

### Time and cut decisions

The central dependency chain is F01 → F02/F03 → P01 and first module wave → P04/B04/U04/U05 and independent checks → P05 → R01 → R02 → R03. Estimates are per agent. Reserve a separate human window for account authorization, setup, recording, video processing and publication. In R03 budget 30 minutes for capture, 30 for edit and packet, 30 for publication checks and receipt, with upload processing outside that estimate.

B05 is the only **Should** ticket. If it slips use explicit request and page IDs. Optional Rovo, model-based ranking, MCP, Teamwork Graph, Marketplace listing, automatic triggers, engineering-ticket propagation and bulk outreach are **Cut** from this baseline. No bonus submission is planned. Deterministic rules, safe review, verified rescan and judge access carry the demo. If a frontier worker is unavailable, Nemotron may validate sanitized fixture aliases for C3 or check the U06 shot-duration arithmetic for L2. The original owner reviews and submits the result. Never assign it credentialed, permission, approval, integration or release decisions.

## The 23-ticket board

| ID | Ticket | Person | Agent | Wave | Dependencies | Minutes | Priority |
|---|---|---|---|---|---|---:|---|
| [F01](https://github.com/prasunjha12/recallops/issues/1) | Freeze v1 contracts and ownership | 1 | C1 | 0 | Kickoff | 60 | Must |
| [F02](https://github.com/prasunjha12/recallops/issues/2) | Prepare the existing Forge app and test harness | 1 | C2 | 1 | [F01](https://github.com/prasunjha12/recallops/issues/1) | 75 | Must |
| [F03](https://github.com/prasunjha12/recallops/issues/3) | Publish shared fixtures and fake ports | 1 | C3 | 1 | [F01](https://github.com/prasunjha12/recallops/issues/1) | 60 | Must |
| [P01](https://github.com/prasunjha12/recallops/issues/4) | Prove deployment and lock live modes | 1 | C1 | 2 | F02 F03 | 90 | Must |
| [P02](https://github.com/prasunjha12/recallops/issues/5) | Enforce resolver authorization | 1 | C2 | 2 | F02 F03 | 75 | Must |
| [P03](https://github.com/prasunjha12/recallops/issues/6) | Persist recall history and reserve sends | 1 | C3 | 2 | F02 F03 | 90 | Must |
| [P04](https://github.com/prasunjha12/recallops/issues/7) | Implement the recall lifecycle | 1 | C2 | 3 | P01 P02 P03 | 90 | Must |
| [P05](https://github.com/prasunjha12/recallops/issues/20) | Integrate and prove the real workflow | 1 | C1 | 4 | P04 B04 B06 U04 U05 | 90 | Must |
| [B01](https://github.com/prasunjha12/recallops/issues/8) | Read JSM evidence and isolate the comment transport | 2 | C4 | 2 | F02 F03 | 90 | Must |
| [B02](https://github.com/prasunjha12/recallops/issues/9) | Read Confluence versions and find stale copies | 2 | C5 | 2 | F02 F03 | 75 | Must |
| [B03](https://github.com/prasunjha12/recallops/issues/10) | Classify recommendations and exclusions | 2 | L1 | 2 | F02 F03 | 75 | Must |
| [B04](https://github.com/prasunjha12/recallops/issues/11) | Approve, send once and reconcile | 2 | C4 | 3 | P01 B01 B03 P03 | 90 | Must |
| [B05](https://github.com/prasunjha12/recallops/issues/12) | Discover candidates within the selected scope | 2 | C5 | 3 | P01 B01 B02 | 75 | Should |
| [B06](https://github.com/prasunjha12/recallops/issues/13) | Independently audit classification and outreach | 2 | L1 | 3 | B01 B02 B03 P01 | 60 | Must |
| [U01](https://github.com/prasunjha12/recallops/issues/14) | Design the dashboard and navigation | 3 | L2 | 2 | F02 F03 | 75 | Must |
| [U02](https://github.com/prasunjha12/recallops/issues/15) | Build source and scope setup | 3 | C6 | 2 | F02 F03 | 75 | Must |
| [U03](https://github.com/prasunjha12/recallops/issues/16) | Build the review queue and evidence panel | 3 | C7 | 2 | F02 F03 | 90 | Must |
| [U04](https://github.com/prasunjha12/recallops/issues/17) | Build approval and manual follow-up actions | 3 | C6 | 3 | U02 U03 P01 | 75 | Must |
| [U05](https://github.com/prasunjha12/recallops/issues/18) | Show history and test the browser journey | 3 | C7 | 3 | U01 U02 U03 P01 | 90 | Must |
| [U06](https://github.com/prasunjha12/recallops/issues/19) | Prepare judge setup, seed recipe and demo script | 3 | L2 | 3 | U01 P01 | 75 | Must |
| [R01](https://github.com/prasunjha12/recallops/issues/21) | Freeze candidate and provide judge installation link | All three | C1 | 5 | P05 U06 | 90 | Must |
| [R02](https://github.com/prasunjha12/recallops/issues/22) | Independently install and replay the judge flow | All three | Verifier | 6 | [R01](https://github.com/prasunjha12/recallops/issues/21) | 90 | Must |
| [R03](https://github.com/prasunjha12/recallops/issues/23) | Record, publish and confirm the submission | All three | L2 | 7 | [R02](https://github.com/prasunjha12/recallops/issues/22) | 90 | Must |

## Shared release · R01–R03

All three teammates share these three tickets. The 20 development tickets split 8 / 6 / 6 across Persons 1, 2 and 3. Start R01 after P05 passes and U06 is ready.

| Ticket | Person 1 | Person 2 | Person 3 |
|---|---|---|---|
| [R01](https://github.com/prasunjha12/recallops/issues/21) | Deploy the approved build and share the installation link | Check APIs, permissions and data access | Verify the deployed screens and navigation |
| [R02](https://github.com/prasunjha12/recallops/issues/22) | Investigate integration failures and coordinate fixes | Run the independent clean install and E2E test | Test usability and check the judge instructions |
| [R03](https://github.com/prasunjha12/recallops/issues/23) | Write the Forge architecture explanation | Check technical claims against the test results | Prepare the demo video and entry, then coordinate publication |

Run each shared prompt once. C1 records R01, the independent verifier records R02 and L2 records R03. Each teammate contributes their results to the same ticket. Review the evidence together before moving on. All three review the final entry before the authorized representative submits it.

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
