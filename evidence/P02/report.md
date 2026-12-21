# P02 · Enforce resolver authorization

**PASS in fixture mode** · Person 1 / C2 · 22 December 2026 IST · [Issue #5](https://github.com/prasunjha12/recallops/issues/5)

| Item | Value |
|---|---|
| Branch and target | `p1/p02` → `main` |
| Approved base | `47272ad4dff43d922fb760d82c3149a74c93aaf6` |
| Tested implementation | `2107b6ccd96e9d18fd9aa78df36515a716bc0c02` |
| Runtime and fixtures | Node 24.24.0, npm 11.21.3, frozen contract v1, F03 synthetic fixture pack v1 |
| Final revision | The next commit adds this evidence report only. The draft PR head identifies the delivered revision. |

The diff is confined to [auth.js](../../src/resolvers/auth.js), [handlers.js](../../src/resolvers/handlers.js), [index.js](../../src/resolvers/index.js), [the P02 tests](../../checks/P02/check.test.js) and this report. These paths belong to P02. The registered global page still calls `getText`, which returns the existing greeting without logging its invocation. The starter handler returns `INVALID` for unknown keys. P05 owns binding the seven v1 methods.

## Authorization matrix

Every method checks the original payload against the frozen input guard, requires a trusted normalized actor and installation, and requires current JSM agent and browse permission. For commands without a project in the input, the initial gate requires positive agent and browse proof in at least one accessible desk. The actual recall project is verified against the stored snapshot by Operations and checked again before a view is released by the handler.

| Method | Resolver gate and disclosure | Authority inside Operations |
|---|---|---|
| `source` | Agent proof and access to the named Confluence page before delegation and again before returning. Match the response page and old version. | Fetch the two versions as the authorized actor from the same installation. |
| `start` | Before delegation, check the selected project, every request and copy, and the source page in page mode. After delegation, require the same source and scope and recheck the returned view. | Revalidate the source text against the pinned versions, attest manual sources and isolate idempotency by installation, actor and client ID. Recheck permissions before committing. |
| `get` | For a view, require creator, scoped project, selected targets and source access. An explicit lookup must match the returned recall ID. Accept a valid empty result. | Load only from the caller's installation and authorize the snapshot, including latest lookups. |
| `scan` | Validate the run, revision and optional cursor. Bind the returned recall and withhold the whole view on access loss. | Check the authoritative scope, permissions, revision and cursor before processing or committing. Recheck each read target. |
| `decide` | Validate the finding, action, revision and evidence revision. Check the returned finding, scope and disclosure. | Resolve the finding within the authorized recall, recheck target access and validate the transition before persisting. |
| `approve` | Accept the exact v1 identifiers and revisions. Reject draft bodies, extra recipient fields and arbitrary text. Require the returned finding to point to an in-scope request. Withhold the view on lost access. | Show the exact rendered message and recipient in the UI before explicit approval. Validate the current draft, target, history, source and reservation. Recheck permission immediately before any send. |
| `close` | Accept a well-formed recall ID and revision. Require a closed v1 result and current permission before disclosure. | Authorize the current open snapshot immediately before commit and close only once complete and resolved. |

Project checks require positive `BROWSE_PROJECTS` and an agent-only queue read as the actor. A request read must return the exact issue key and the service desk matched to the selected project. Copy reads must return the exact page ID and selected space. Copies require a pinned space. The pinned source is checked separately because v1 excludes it from the copy list. Manual-source selections with no copies make no Confluence calls. An ID present in both request and copy lists is ambiguous and is denied. [JSM service desks and agent-only queues](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-servicedesk/#api-rest-servicedeskapi-servicedesk-servicedeskid-queue-get) · [Jira permissions](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-permissions/#api-rest-api-3-mypermissions-get) · [JSM request reads](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/#api-rest-servicedeskapi-request-issueidorkey-get) · [Confluence page access](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-id-get)

Malformed input returns `INVALID`. Missing proof, access loss and inconsistent target binding return `DENIED`. Authorization rate limits and server errors can return `RETRY` with a validated delay. Strict v1 failure envelopes pass through. A thrown exception or invalid Operation response returns `BLOCKED`, or `UNCERTAIN` after approval delegation. If an approval succeeds and disclosure then fails, the handler withholds the view and returns `DENIED` without a retry hint. There is no automatic resend.

## Verified results

| Command | Exit | Observed |
|---|---:|---|
| `npm ci` | 0 | 526 locked packages installed. Baseline deprecation notices. |
| `node --test checks/F01/check.test.mjs` | 0 | 9 cases, 351 assertions in the expanded suite run |
| `node --test checks/F02/check.test.mjs` | 0 | 8 cases, 177 assertions in the expanded suite run |
| `node --test checks/F03/check.test.mjs` | 0 | 22 cases, 537 assertions in the expanded suite run |
| `npx vitest run checks/P02/check.test.js` | 0 | 56 cases, 220 assertions on the final run with `--disableConsoleIntercept` |
| `npm run typecheck` | 0 | Strict JavaScript and JSDoc passed |
| `npm run test:all` | 0 | 39 Node and 59 Vitest cases, 1,294 assertions including P02 and the 9 enforced F02 Vitest assertions |
| `npm run build` | 0 | Forge UI Kit and resolver compiled |
| `npm run test:ui` | 0 | 3 Chromium preview tests, 119 assertions |
| `npm run lint` and `npx eslint checks/P02/check.test.js` | 0 | Both passed |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | No issues found on retry. An earlier replay exited 1 with a filesystem write-quota error. |
| `git diff --check`, staged check and base-to-head check | 0 | No whitespace errors, scope reviewed |

Across distinct suites, **101 tests and 1,413 assertions** passed. Standalone reruns are counted once. Chromium exercised local fixture preview navigation, scenario changes and reset. Its three runs recorded zero console errors or warnings, page exceptions, external requests or canary matches.

All seven handlers rejected a missing identity, requester and wrong installation before any Operation call. Forged identity and installation, client role, client visibility, supplied view, bad revision, swapped request, unpinned or wrong copy space, and arbitrary approval text were rejected. A same-installation agent who did not create a recall received no view. In the snapshot-backed approval denial tests, all three attempts left claim, commit and writer counters at zero. In the authorized F03 approval replay, two explicit attempts produced one fixture reply and a `STALE` replay. No console method received the synthetic private canary. Evidence and drafts were withheld after access loss.

```text
F01 v1 · 351 assertions passed · synthetic inputs only
F02 v1 · 177 assertions · fixtures only
F03 v1 · 537 assertions passed · synthetic fixtures only
P02 fixtures · 220 assertions
Playwright · 119 successful assertions
Forge lint · No issues found.
```

## P04 and P05 integration

**P04** owns the pre-effect checks on existing recalls. Load in the trusted installation, validate the stored view and creator, then resolve the target from that view and verify its explicit membership, current project, agent role, and target access. Run `validateCommand` on this authoritative snapshot and recheck at the side-effect boundary. Storage must isolate identical IDs across installations. Reader, Sender and state transitions must keep internal note bodies and unsanitized reason, gap and event text out of views. Approval requires server-derived copy and recipient from the approved draft, explicit matching revisions, and evidence/history checks and reservation before the writer. Preserve uncertain state and reconcile against authoritative history without resending. An Operation handling source or recalling a manual selection must honor the selected integration modes.

**P05** owns context normalization and production wiring. Derive `actorId` from the Forge resolver's backend account and `installationId` from the backend installation identity that P01 verifies. Request a positive identity on every call and pass the untouched browser payload separately. Bind all seven resolver names using an allowlist. The `jsm` and `wiki` permission transports must execute as the invoking user in the matching installation. Scope requirements, Confluence linkage, installed backend identity fields, actual agent/permission response semantics and permission-check latency remain unverified in live Forge. The desk search stops after four pages of up to 25 desks. Sites outside that envelope may be denied without proof. P01 should verify the selected test site's capability before activation. No Jira or Confluence tenant calls, installation, registration or deployment were performed for P02. [Forge resolver context](https://developer.atlassian.com/platform/forge/runtime-reference/forge-resolver/) · [Forge context security](https://developer.atlassian.com/platform/forge/app-context-security/) · [Forge authorization and app context](https://developer.atlassian.com/platform/forge/runtime-reference/authorize-api/)

### Frozen-interface gap for Person 1

Minimal case: reviewer has agent access to project A but receives a valid-shaped command `approve({ recallId: 'r', findingId: 'f', revision: 2, evidenceRevision: 1, draftId: 'd' })` for a recall in project B after losing access to B. The expected result is `DENIED` and zero claims, commits and sends. Only Operations can bind those IDs to B's installation-scoped recall before effect. The handler receives `{ auth, operations }`, with no snapshot service, and a result `View` carries no installation field. A post-delegation check can suppress a view but cannot undo a side effect.

For F01 review, if Person 1 needs resolver-owned preflight for existing recalls, the minimal typed factory delta is `(deps: { auth: Auth, operations: Operations } & Pick<Services, 'store'>) => Handlers`. The store would load the read-only snapshot by caller context before delegation. Operations would still need to reauthorize its own current snapshot at mutation and send time. The fixture handoff can proceed on v1 with that Operations guarantee. Live use of existing-recall mutations is blocked until the guarantee is proven in P04/P05. An authorized, current snapshot with explicit scope is required for disclosure. Discovery results outside the bound scope stay withheld.

## Independent replay

Use a fresh checkout. Keep port 4173 free and use an already authorized Forge CLI for lint. Leave all live operator configuration blank.

```sh
git clone --single-branch --branch p1/p02 https://github.com/prasunjha12/recallops.git recallops-p02-replay
cd recallops-p02-replay
git switch --detach 2107b6ccd96e9d18fd9aa78df36515a716bc0c02
nvm use 24
npm ci
node --test checks/F01/check.test.mjs
node --test checks/F02/check.test.mjs
node --test checks/F03/check.test.mjs
npx vitest run checks/P02/check.test.js --disableConsoleIntercept
npm run typecheck
npm run test:all
npm run build
npx playwright install chromium
npm run test:ui
npm run lint
npx eslint checks/P02/check.test.js
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git diff --check
git diff --check 47272ad4dff43d922fb760d82c3149a74c93aaf6...HEAD
```
