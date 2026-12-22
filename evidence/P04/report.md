# P04 · Implement the recall lifecycle

**PASS for fixtures. Forge lint is BLOCKED on one scope approval.** Person 1 / C2 · Wave 3 · 22 December 2026 IST · [Issue #7](https://github.com/prasunjha12/recallops/issues/7)

| Item | Recorded value |
|---|---|
| Branch | `p1/p04` targeting `main` |
| Approved and recorded starting SHA | `280361f87f23ce1d47ade19026e998f9ba943996` |
| Tested implementation | [258e09d21427c5ee71a5d765feea2fcd5128b50b](https://github.com/prasunjha12/recallops/commit/258e09d21427c5ee71a5d765feea2fcd5128b50b) |
| Delivered revision | Draft PR head. The commit after the tested implementation adds this report only. |
| Environment | Node 24.24.0, npm 11.21.3, contract v1, F03 synthetic fixtures v1 |
| Scope | [index.js](../../src/orchestration/index.js), [state.js](../../src/orchestration/state.js), [reads.js](../../src/orchestration/reads.js), [scan.js](../../src/orchestration/scan.js), [review.js](../../src/orchestration/review.js), [check.test.js](../../checks/P04/check.test.js) and this report |

The isolated checkout used the exact dispatch SHA. No contract, dependency, manifest, shared wiring or other ticket changes are included. Browser checks regenerate four tracked U03 screenshots. They were restored to the base bytes after the run. The original checkout remained on main.

## Independent reproduction

Use a fresh checkout with Node 24, local Chromium and an available loopback port 4173. Leave operator and tenant settings unset. Run the following from the repository root. Forge lint requires an already authorized CLI.

```sh
git switch --detach 258e09d21427c5ee71a5d765feea2fcd5128b50b
npm ci
npx vitest run checks/P04/check.test.js
npm run typecheck
npm run test:all
npm run build
npm run test:ui
npm run lint
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git diff --check
```

| Command | Exit | Observed |
|---|---:|---|
| `npm ci` | 0 | 526 packages installed. Zero reported vulnerabilities. Existing deprecation and install-script notices. |
| `npx vitest run checks/P04/check.test.js` | 0 | 28 cases, 447 assertions. Append `--disableConsoleIntercept` to print the counter. |
| `npm run typecheck` | 0 | Strict production JavaScript and JSDoc checks passed. |
| `npm run test:all` | 0 | 56 Node and 253 Vitest cases, 309 total. |
| `npm run build` | 0 | Native entries compiled. P05 owns application wiring. |
| `npm run test:ui` | 0 | 19 Chromium cases, 416 assertions. Preview routes, keyboard navigation, setup, restoration, denial and review. Preview uses F03. |
| `npm run lint` and `npx eslint checks/P04/check.test.js` | 0 each | No diagnostics. |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | `MAJOR_VERSION_RULE` for a scope change, 0 errors, 0 warnings, 1 approval. The unchanged manifest omits the existing P01 development probe scopes. No approval or deployment. |
| `git diff --check`, staged and base-to-head whitespace checks | 0 | Clean. Review `git diff --name-only 280361f87f23ce1d47ade19026e998f9ba943996...HEAD` against the scope above. |
| `npx vitest run --disableConsoleIntercept` | 0 | Counts replayed with P04 and adapter counters visible. |
| `node --input-type=module -e "import {compile} from './tools/base/production.mjs'; await compile('src/orchestration/index.js','node')"` | 0 | Standalone P04 production graph passed without test or fixture imports. |

**328 distinct tests, 4,185 assertions** counting each suite once. Node totals 1,284 from F01/F02/F03/P01/U01/U02/U03 (351/177/537/138/2/48/31). Vitest totals 2,485 from B01/B02/B03/F02/P02/P03/P04/U01 (153/169/1304/9/220/145/447/38). Totals combine emitted counters, enforced assertion counts and direct Node assertions in U01/U03. Chromium reported 416. Build ID `d50d3b5fdc682866a4ddb1b05d4f2548bd47503923f2f4b3d5f1b65aff23c711`.

## Fixture replay

The first test runs the full workflow. It uses `createFakes({ scenario, context })`, the merged B03 matcher and P04 factories. Separate cases exercise P02 handlers and Auth over synthetic transports, and fresh P03 stores over a create-only memory double. The F03 Sender uses its own shared fake store. P03 with B04 still needs integration.

| Expected | Actual |
|---|---|
| Pin S and start once | Historical v1 and current v2 read as the authorized actor. Identical start replay returned the same recall. Changed text, version, metadata or conflicting selection returned STALE. |
| Bound and resume scans without duplicate effects | One explicit target per step. Replaying the consumed cursor returned STALE without another read or event. A fresh P03 store recovered the run ID and cursor. Wrong runs failed. |
| Preserve incomplete coverage | An incomplete B read survived the D batch. A reader 403 kept a durable gap and withheld previous excerpts. A 429 retained its delay. No automatic retry. A new successful run cleared the gap. |
| Protect decisions and customer data | Wrong actors, foreign installations, swapped targets, forged inputs and revocations yielded zero claims, commits and sends in the denial checks. A malformed private excerpt never reached classification or storage. No canary appeared in views or console calls. |
| Approve one exact target and message | The command contained only the finding, recall, revisions and draft ID. F03 received the authorized view and fixed template. Public evidence increased from 1 to 2 on A and stayed at 1 on B. Two simultaneous approvals produced one writer call. |
| Preserve ownership and history through two rescans | One posted, one excluded and one pending after each scan. D retained its local assignee, the creator stayed unchanged and prior events remained an exact prefix. |
| Invalidate obsolete drafts | Source drift and same-ID evidence edits rejected the old approval. The old draft disappeared on reload. A later correction resolved the exposure. Repeated advice required fresh review. |
| Handle unknown delivery | Lost acknowledgment returned UNCERTAIN and retained a blocker until full history proved the correction. One writer call. A thrown Sender without proof remained uncertain. |
| Refuse false closure | Incomplete coverage, open actions, same-version D and a mixed replacement failed. Explicit verification re-read S and the newer D, retained both references and allowed close. Closed mutations failed. A stale copy reintroduced before closure required a later verification. |
| Respect mode and date boundaries | Manual attestation made zero wiki reads and sends. Open-only rejected closed A. Exposure at the start was included, at the end excluded. E retained both the original and later out-of-window correction. |

## F01 handoff for Person 1

**Page metadata is missing from the frozen reader.** Minimal example is `source({pageId:'S',oldVersion:1})`. Both v1 Reader.page results contain page ID, revision, time, text and permalink only. Neither text identifies the affected product release or the approved paraphrase. The expected fixture Source includes release `4.2` and one variant. Confluence revision 1 cannot establish either. The release participates in the stable withdrawal identity.

The standard `createOperations` returns `affectedVersion: 'unspecified'` and an empty variant list for an unconfigured comparison and blocks delivery for that selection. For the full fixture journey, the P04-local `withPageMetadata(lookup)` binds trusted release and variant values by installation, page and old revision, returning the same v1 factory signature. Start checks those values against the server selection. Fixture values live only in the checks. No shared schema was changed. Keep unconfigured page comparisons out of live use.

Proposed F01 change for review is a trusted server lookup on the factory dependencies, with a typed missing result that blocks a page selection. Bind a reviewed source of metadata before enabling page delivery. Do not accept a browser override.

```js
/** @typedef {(args: {context: Context, pageId: string, oldVersion: number}) =>
 *   Promise<Result<Pick<Source, 'affectedVersion' | 'variants'>>>} PageMetadataLookup */
// Proposed addition to createOperations dependencies
/** @typedef {{pageMetadata: PageMetadataLookup}} PageSourceDependencies */
```

## P05 integration and remaining gates

- Supply the same authorized Reader, Store, Auth, Matcher, UTC clock, fresh IDs and confirmed modes to the factories. Bind P02 handlers to the seven operations with trusted installation and actor context. Keep the source separate from the copy scope. A copy selection needs a space. Use explicit targets only, up to 10 requests and 5 copies.
- Persist the original run ID in each scan event's `externalId`. Resume using the last scan event, current revision and exact `nextCursor`. A new run starts without a cursor after the prior batches end. P04 sends the consumed cursor and run ID to P03. Reload after STALE, BUSY or failed reads. A failed read can leave committed partial progress. Honor retry delays.
- Show the exact server draft and request key before human approval. Pass Writer only to B04. B04 must recheck actual recipients, role, workflow, source, history, current draft and durable claim immediately before transport. V1 has no participant roster. The fixture proves request binding only. Reconcile uncertain outcomes from evidence without repeating delivery.
- Verify live P03 conditional writes, access-check latency, snapshot limits, source metadata, adapter compatibility and authorized modes before enabling any live workflow. Keep delivery gated. Confirm manual follow-up where required. No live storage, customer communications, installation, registration, deployment, release or merge occurred.

## Wave 3 review follow-up

The original counts above describe the initial implementation. During combined review, U04 expected manual approval to append an approval event while P04 returned BLOCKED. P04 now records the exact draft ID locally after fresh permission, source, revision and history checks. Manual approval leaves the finding ready for human follow-up. It cannot call Sender, claim or Writer. Only actual app delivery goes through B04.

The focused Node 24 replay with console interception disabled passed 28 tests and 456 assertions, including idempotent manual approval, stale replay refusal and zero delivery effects. Typecheck, ESLint and whitespace checks exited 0. This change leaves Forge scopes and all live gates unchanged.
