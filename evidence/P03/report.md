# P03 · Persist recall history and reserve sends

**PASS for fixtures** · Person 1 / C3 · [Issue #6](https://github.com/prasunjha12/recallops/issues/6) · 22 Dec 2026 IST

- Branch `p1/p03`, approved base `47272ad4dff43d922fb760d82c3149a74c93aaf6`.
- Tested implementation [c6392351f79768d89c0094a168c58e524857e8c2](https://github.com/prasunjha12/recallops/commit/c6392351f79768d89c0094a168c58e524857e8c2). The following commit adds only this report.
- Complete diff against the base includes [src/storage/index.js](../../src/storage/index.js), [checks/P03/check.test.js](../../checks/P03/check.test.js) and [evidence/P03/report.md](report.md). No dependency, manifest, wiring, shared fixture or contract changes.
- Frozen v1, F03 v1 synthetic snapshots and a separate asynchronous Storage double. No live KVS reads or writes, transport, registration, site installation or deployment. Live delivery remains manual pending P01.

## Storage and replay

Only server code supplies Context and constructs Views. Each entry contains the checked Store.commit input, including its snapshot, revision, audit history and any client, scan or claim metadata. The Store validates inputs before I/O, detaches them from caller mutation, checks the creator and pinned source and preserves prior events. It revalidates records during replay. Closed records reject mutations. Closing requires a resolved previous snapshot and unchanged findings and evidence.

The following examples abbreviate SHA-256 hex digests of JSON tuples. Installation and recall IDs remain opaque and exact.

| Sanitized key | Purpose |
|---|---|
| `p03:start:ab…01:1` | Installation start slot. Revision 1 requires expectedRevision 0, clientId, open phase and pending coverage. |
| `p03:index:cd…02` | Derived installation and recall ID lookup pointing to a start slot. Always check the referenced ID and owner. |
| `p03:revision:cd…02:2` | Immutable next snapshot for this installation and recall. Only one create can advance a given revision. |
| `p03:claim:ef…03` | Permanent installation, withdrawal and request reservation. Value holds an opaque claim ID, timestamp, recall, finding and revision. |

A contiguous installation start log arbitrates both recall ID uniqueness and owner/client idempotency with one create. A collision causes a fresh search, with BUSY after four unsuccessful attempts. Duplicate starts return the original recall at its current revision. Latest means the owner's most recently started recall, matching F03. Missing, stale or failed derived indexes fall back to the log. No mutable cached View can obscure a committed event.

For updates, replay follows consecutive revision keys until the first absent key. Expected revision, cursor and run checks precede atomic create. A repeated run/consumed-cursor pair returns STALE even if resubmitted at a newer revision. Reload supplies the committed View without another event. Never delete, expire or skip journal slots. The adapter must return null or undefined only for absence and throw on failed reads.

B04 supplies withdrawalId as JSON of the normalized oldText and affectedVersion array, in that order. Normalize each with NFC, trim, collapse whitespace runs to one space, then lowercase. The Store independently derives it from the durable source and rejects mismatches. The claim key hashes the exact installation ID, that JSON string and normalized request key. Actor, replacement, recall, finding, draft and run do not affect it. Only a ready in-scope finding with complete coverage can claim. The Store checks revision again after winning. Even an invalidated or unacknowledged reservation stays held. A commit carrying claimId must match the reserved recall, revision and single ready finding transitioning to posted, blocked or uncertain.

Malformed requests return INVALID and unauthorized access returns DENIED. An absent lookup returns null. Stale or closed state returns STALE. A collision on a claim returns BUSY. Failed reads or invalid durable history fail closed with RETRY. An exception or ambiguous response at authoritative create returns UNCERTAIN. An index failure after acknowledgment leaves the successful commit intact. No automatic send or release exists.

## Verification and independent replay

Use a fresh checkout of `p1/p03` on Node 24 with a free loopback port 4173, Chromium installed and an authenticated Forge CLI for lint. Run the commands below in order from its root. Node 24.24.0 and npm 11.21.3 were used.

| Command | Exit | Observed |
|---|---:|---|
| `npm ci` | 0 | 526 packages installed, zero reported vulnerabilities. Existing deprecation and install-script warnings. |
| `node --test checks/F01/check.test.mjs` | 0 | 9 tests, 351 assertions |
| `node --test checks/F02/check.test.mjs` | 0 | 8 tests, 177 assertions |
| `node --test checks/F03/check.test.mjs` | 0 | 22 tests, 537 assertions |
| `npx vitest run checks/P03/check.test.js` | 0 | 16 tests, 145 enforced assertions, including four parameterized race cases |
| `npm run typecheck` | 0 | Strict JSDoc checks passed |
| `npm run test:all` | 0 | 39 Node and 19 Vitest tests including 3 F02 slot tests with 9 assertions |
| `npm run build` | 0 | Existing native entries compiled. P03 awaits P05 wiring. |
| `node --input-type=module -e "import {compile} from './tools/base/production.mjs'; await compile('src/storage/index.js','node')"` | 0 | Standalone production graph and bundle check passed |
| `npm run test:ui` | 0 | 3 tests, 119 assertions in Chromium. Checked root counters, routes, journey, scenario reads, history and reset. Zero console errors, page errors, external requests or canary hits. Preview uses F03. |
| `npm run lint` and `npx eslint checks/P03/check.test.js` | 0 each | No diagnostics |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | No issues found |
| `git diff --check`, `git diff --cached --check` | 0 each | Clean |

Total counted once including Chromium is **61 tests and 1,338 assertions**. Recheck the three paths with `git diff --name-only 47272ad4dff43d922fb760d82c3149a74c93aaf6...HEAD` and whitespace with `git diff --check 47272ad4dff43d922fb760d82c3149a74c93aaf6...HEAD`.

| Fixture expectation | Observed |
|---|---|
| 20 fresh instances contend at the write boundary | 1 revision winner and 19 STALE. 1 reservation winner and 19 BUSY. Both deliberately broken adapters reported 20 apparent winners, demonstrating sensitivity to a check-then-write race. |
| 20 starts with distinct candidate IDs and one client ID | One durable start and the same recall returned to all callers |
| Interrupted scan and lost revision acknowledgment | Fresh instance recovered cursor and gaps. Wrong run rejected. Committed completion recovered with exact event history and no replay effects. |
| Failed index, stale pointer and lost start acknowledgment | Lookup recovered by ID or client. Retrying start created no duplicate. |
| Lost claim acknowledgment or concurrent decision | UNCERTAIN or STALE respectively. Subsequent eligible attempts returned BUSY, including after rescan. |
| Isolation and normalization | Identical IDs worked independently in two installations. Another creator could not read or change the recall. Same withdrawal across owners, runs, equivalent Unicode and replacement changes stayed reserved. Different requests and versions succeeded independently. |
| Privacy | Internal body and excerpt, credential-bearing URL, extra metadata and forged fields rejected. Synthetic private marker absent from all durable values. Keys contained only prefixes, digests and counters. Five console spies recorded zero calls including fault paths. |

## Production handoff and open gates

- **P01 and Person 1** must verify strict reads, collision error mapping and one winner in 20 real conditional writes on authorized disposable data. Forge MCP and the official [KVS overview](https://developer.atlassian.com/platform/forge/storage-reference/kvs/) and [API](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/) describe strict point reads and conditional writes. The installed SDK's exact conflict signal and live behavior remain unverified.
- **P05** needs the missing `@forge/kvs` dependency and `permissions.scopes` entry `storage:app`. Bind Storage.get to `kvs.get(key)` and Storage.create to `await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' })`. Return true on acknowledged success, false only on proven key conflict and throw otherwise. No TTL, overwrite, listing or query cursor. Inject trusted UTC now and fresh opaque newId. Frozen Storage exposes only get and create. There is no separate set method or capability flag. Never substitute unconditional set. If create cannot be trusted, keep existing history readable and disable unsafe writes. Select manual-only delivery until proven.
- **P02/P04** supply authorized context, scoped and sanitized DTOs and append-only events. Recheck current access independently. DTO validation cannot establish provenance or detect arbitrary secrets disguised as approved text. Strip private content, credentials and raw responses upstream. Pass runId and consumed cursor on every scan commit. Preserve the original run ID across reload, for example in the scan event's optional externalId by convention. Store.load returns only View. Without such a convention a fresh caller cannot infer the run ID from nextCursor alone. No contract changes made.
- **B04** must gate on delivery mode and exact human approval, recheck role, source, history, workflow and current draft immediately before a post, and reconcile any ambiguous outcome manually against history. Never retry a possible send. Storage cannot atomically couple a revision check, claim and external POST. Held claims can block an unsent attempt permanently. This trades availability for duplicate prevention.
- **Operational limits** include linear start scans for latest/client lookup and linear revision replay with one full snapshot per commit. Bound histories and check the [240 KiB raw value and throughput limits](https://developer.atlassian.com/platform/forge/limits-kvs-ce/) before integration. Plan retention, account reporting and erasure outside v1 before customer use under the [privacy guide](https://developer.atlassian.com/platform/forge/user-privacy-guidelines/). Reinstallation creates a different installation boundary under the [hosted storage lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/). No continuity across uninstall or data loss is claimed.
