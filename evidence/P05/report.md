# P05 · Integrated recall workflow

**Fixture PASS · Live BLOCKED** · Person 1 / C1 · Wave 4 · 22 December 2026 IST · [Issue #20](https://github.com/prasunjha12/recallops/issues/20)

| Revision | Value |
|---|---|
| Branch and base | `p1/p05` from `779e55393b6ddecf248d42c2de3b051cff79e010`. Fetched origin and checked the isolated worktree HEAD before editing. |
| Tested implementation | [07a19342ea4986b2b94304891d5f5f6952eae60b](https://github.com/prasunjha12/recallops/commit/07a19342ea4986b2b94304891d5f5f6952eae60b). The following commit adds evidence only. |
| Local build ID | `13b1b6ecbadc14add4e07ac9d3fd450f841387bfe314034c8976d853d15f8215` |
| Environment | Node 24.24.0, npm 11.21.3, Playwright Chromium 161.0.8219.4, contracts v1 and synthetic fixture pack v1 |

## What the build does

The [backend entry](../../src/index.js) binds seven v1 commands through Forge. It reads the actor and installation from the backend resolver context. P02 controls authorization and disclosure, P03 persists the journal, B01/B02 read evidence, B03 classifies, P04 orchestrates, and only B04 receives Writer. The [native entry](../../src/frontend/index.jsx) loads the latest recall and composes Dashboard, Setup, Review, Actions and History. The other changes are confined to [integration support](../../qa/integration/), [P05 checks](../../checks/P05/) and this evidence. Explicit IDs only. Manifest, app identity, deployed runtime, contracts, packages and lockfile are unchanged.

**The installed path is disabled.** The approved base lacks both `@forge/api` and `@forge/kvs`. The exported handler binds no platform and returns BLOCKED for valid, identified calls. The native shell shows an unavailable state. Its presentation defaults are manual source and manual delivery. Person 1 needs a separately owned change adding those two production dependencies and updating the lockfile. Follow with the reviewed SDK bindings, installation-specific mode configuration and matching UI modes. Do not infer permission from this build or enable delivery by setting a mode alone. No worker performed tenant operations, selected live modes, approved scopes, registered, installed or deployed an app, or sent a customer message.

## What ran

- [P05 integration](../../checks/P05/check.test.js) uses the real resolver, readers, matcher, journal, scanner, operations and Sender. The [synthetic SDK](../../qa/integration/site.mjs) supplies user-context Jira and Confluence responses, a clock, IDs and create-only memory storage. Tests select self authorship, page or attested manual source, and approved, open-only or manual delivery.
- [P05 Chromium](../../checks/P05/flow.spec.mjs) mounts the actual Workspace and bridge client with page/approved presentation, a local UI Kit boundary and the same resolver composition. It verifies blocked startup, [partial progress](partial.png), [review before approval](approval.png) and [closed history after reload](closed.png). No external browser requests, console warnings/errors, page errors or private canary were observed. Screenshots contain synthetic data only.
- [U05 Chromium](../../checks/U05/flow.spec.js) separately replayed the U04 journey through F03, including saved-run recovery after a lost response or a 429. [B06](../../qa/backend/README.md) separately exercised the merged `runSenderConformance(createSender)` against its isolated dependencies. No preview, probe or fake code enters either production bundle.

| Expected | Actual on synthetic transports |
|---|---|
| Protect access and pinned selection | Invalid actor fields, forged messages and recipients failed validation. Missing identity, restricted users, non-owners and foreign installations could not obtain the recall or approve. Wrong installation, page or old revision could not borrow a release. Browser changes to metadata or pinned text failed. Removing reviewed metadata prevented approval. |
| Resume without duplicate progress | Each scan event carried the run ID in externalId. Reload restored the last scan event's ID and next cursor. P03 stored the consumed cursor. Wrong runs and replayed steps returned STALE. A 403 or 429 left a gap until a fresh scan. Partial coverage blocked approval and closure. |
| One exact correction | S pinned versions 1 and 2. A was ready, B excluded as a warning, D assigned. Zero posts before approval. B06 compared independent B01 histories. A public count went from 1 to 2 and total from 2 to 3. B stayed at 1 public and 1 total. The new A comment matched the receipt, fixed text and unchanged workflow. Both rescans preserved those counts and D's assignment. |
| Require explicit document verification | Early close and verification of the old D failed. Making D version 2 available alone could not close the recall. Explicit verification retained versions 1 and 2. Close and reload showed one posted, one excluded and one verified finding. |
| Respect manual and open-only modes | Manual approval stored the draft ID and made zero claims and posts. A later independent correction reconciled on scan. Attested manual source made no wiki calls. Open-only refused closed A and posted once on open J. |
| Preserve safety within a call | Revocation during journal replay, loss of target access before disclosure, and changes to role, source, workflow, reporter, participants or history after reservation stopped disclosure or delivery as applicable. A correction during the recipient check also prevented posting. |
| No blind retry | Simultaneous approvals had one winner, one collision and one post. A stale tab failed. Lost reservation acknowledgment meant zero posts. Lost POST acknowledgment meant one accepted reply, held reservation and UNCERTAIN until reconciliation. A rejected 403/429 POST consumed its claim without retry. All 13 B06 scenarios passed, with one attempt each for approval, race and timeout and zero in the remaining ten. |
| Protect private content | The internal note had metadata only. The canary was absent from captured console calls, views, drafts, persisted records, sent payloads and browser content. |

## Read reuse and timing

The [proposal on PR 45](https://github.com/prasunjha12/recallops/pull/45#issuecomment-7937660446) was adapted in the backend entry. Each resolver invocation has a fresh map keyed by actor, installation, service, path and ordered query entries. Only P02 permission GETs share work. The cache projects a minimal proof, detaches results and evicts failed or malformed reads. Invalidation separates in-flight work from later checks. Conditional storage writes reauthorize at create time. The reservation clears proofs before B04 rechecks. Final disclosure, target access, source, audience, workflow and thread checks use fresh reads. KVS reads, writes, comment pages and source bodies bypass the cache.

One paired synthetic sample from the verbose suite used the same S/A/B/D setup with a 1 ms timer per product API call and in-memory KVS. Counts include the extra safety checks in both arms. Elapsed wall time varies with machine load.

| Operation | Without reuse, Jira + wiki | With reuse, Jira + wiki | KVS reads in each arm | Elapsed before → after |
|---|---:|---:|---:|---:|
| First scan step | 124 + 16 = 140 | 22 + 10 = 32 | 9 | 167 → 44 ms |
| Approval | 149 + 24 = 173 | 47 + 21 = 68 | 43 | 220 → 96 ms |

The comment's 122 → 11 and 111 → 23 figures were reference measurements only. Live latency, journal growth, platform response shapes and transaction behavior remain unmeasured. JSM and KVS cannot atomically combine the last read, post and receipt. A concurrent change after the final check can still race the POST. Keep ambiguous reservations and reconcile against history.

## Reproduce and validate

Use an isolated clean checkout at the tested SHA with Node 24 and port 4173 free. Run each command below from the repository root in order. The clean replay used a Git archive of that SHA to contain regenerated U03/U04 images. Forge lint and Git checks ran in the linked checkout. Keep all tenant configuration unset. Only an already authorized CLI should run Forge lint.

| Command | Exit | Observed |
|---|---:|---|
| `npm ci` | 0 | 526 packages added, 527 audited. Deprecation and install-script notices. |
| `npx playwright install chromium` | 0 | Playwright reported an OS fallback. |
| `npx vitest run checks/P05/check.test.js` | 0 | 29 tests, 240 assertions |
| `npm run typecheck` | 0 | No diagnostics |
| `npm run test:all` | 0 | 65 Node tests, 1,387 assertions. 413 Vitest tests, 4,022 assertions. |
| `npm run build` | 0 | Both production entries and import checks passed. Build ID above. |
| `npm run test:ui` | 0 | 54 Chromium tests, 1,045 assertions |
| `npm run lint` | 0 | No diagnostics |
| `npx eslint checks/P05/check.test.js checks/P05/flow.spec.mjs qa/integration/site.mjs qa/integration/boundary.jsx` | 0 | Scoped checks and harness clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | MAJOR_VERSION_RULE for scope modification, zero errors, zero warnings, one approval requested. Left unapproved. |
| `git diff --check`, staged and pinned-base whitespace checks | 0 | Scoped files only |

**532 distinct tests and 6,454 assertions.** The following replays are excluded from the totals.

- `npx vitest run --disableConsoleIntercept --reporter=verbose` exited 0 and printed counters and timings. F02, P03 and U01 enforce 9, 145 and 38 Vitest assertions. Node counters report 1,251 with a further 136 direct assertions across U01, U03, U04 and U05.
- `npx playwright test checks/P05/flow.spec.mjs checks/U05/flow.spec.js --project=chromium` exited 0 with 14 tests and 418 assertions. The P05 test alone passed 43 assertions. Screenshots regenerate under `test-results/P05-*/`.
- `node qa/backend/check-counts.mjs` exited 0 on independent synthetic before, after and two rescan histories. To repeat the same checks in process, run `npx vitest run checks/P05/check.test.js -t "S/A/B/D"`. The CLI replay emitted a Node module-type warning on importing the mixed JS/ESM tree.
- Initial local harness runs exposed default-import and mixed-module loading errors. The production entry now uses the named Forge resolver API. The Playwright worker bundles its Node harness with esbuild. Both replays passed after these fixes.

## F01 and operator handoff

1. **Reviewed release.** For `source({ pageId: 'S', oldVersion: 1 })`, Reader.page returns revision and content but no product release or reviewed variants. P05 binds P04's `withPageMetadata` to a unique installation, page and historical revision. Unconfigured comparisons fail closed. For F01, consider `(context: Context, selection: Input<'source'>) => Result<Pick<Source, 'affectedVersion' | 'variants'>>` as the typed lookup. No shared schema changed.
2. **Recipients.** The same valid v1 approval can outlive a reporter change. U04 displays the request key and text. The synthetic test separately supplies a trusted, expiring approval record binding actor, draft, revisions, exact text, issue ID, key and reporter. Only a matching reporter and a complete, empty participant list qualify. This does not prove the site's full visibility or notification audience. For F01, consider a trusted `(context: Context, command: Input<'approve'>) => Promise<Result<ReviewedReply>>` lookup using the server-side type in src/index.js. Keep live sends blocked until the exact audience can be independently reviewed and proven.
3. **Development preflight.** Person 1 must separately authorize the site, operator, disposable targets, SDK and scope changes. Confirm [P01 modes](../../docs/modes.md), linked products, backend installation identity, agent and restricted profiles, self authorship, explicit target membership and access. Time a development scan early, including KVS and pagination. Confirm pinned historical and current S, reviewed release and variants, and both D versions. Use attested manual source only when selected and omit D in that mode.
4. **Storage and workflow.** Prove strict reads, revision contention, tenant isolation, recovery, size limits and conditional create with 1 winner, 19 collisions and the retained value on a fresh approved key. Independently verify reporter, all recipients, workflow and public counts on approved closed and open twins. Require human approval of each exact message and audience. Preserve manual follow-up where automation cannot be proven safe.
5. **Replay and stop conditions.** Record before, after, stale-tab and two-rescan observations in JSM. Confirm zero pre-approval writes, the exact public reply ID and text, unchanged workflow and controls, D pending until explicitly verified, and closure after reload. Keep sanitized native Jira screenshots, counts, mode, timing and deployed version separate. Stop on denial, uncertainty, duplicates, private leakage or unproven audience. Never automatically repeat a possible send.

**R01 remains gated** on live P05 proof, Person 1's review and U06 readiness. No merge, release or distribution action occurred.
