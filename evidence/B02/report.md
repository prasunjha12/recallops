# B02 · Read Confluence versions and find stale copies

**PASS on v1 fixtures** · [Issue #9](https://github.com/prasunjha12/recallops/issues/9) · Person 2 / C5 · 22 December 2026 IST

A rescan alone cannot mark D fixed. The reviewer must request verification. That check reads S again and requires a newer D with the replacement and no match for the withdrawn instruction or its known variants. The shared F03 replay preserved both D versions and made zero reply attempts.

| Revision | Value |
| --- | --- |
| Base on main | `47272ad4dff43d922fb760d82c3149a74c93aaf6` |
| Tested implementation | `2b113def3b03c924aa27e99cd3cd14052f545078` on local branch `p2/b02` |
| Scope | [Reader](../../src/confluence/index.js), [storage normalization](../../src/confluence/storage.js), [review helpers](../../src/confluence/review.js), [tests](../../checks/B02/check.test.js) and this report |
| Environment | Node 24.24.0, npm 11.21.3, Vitest 5.1.2, Chromium 161.0.8219.4, Forge CLI 16.2.0 |

No changes to shared contracts, fixtures, dependencies, manifest or app wiring. No tenant reads, writes, installation or deployment. The authenticated Forge command validated the registered app. It did not exercise the Confluence transport.

## What the tests proved

| Case | Expected | Observed |
| --- | --- | --- |
| S for product 4.2 | Read v1 by number and latest v2 independently | Two GETs with trusted context. V1 recommends disabling sync. V2 keeps it enabled and runs Sync Check. |
| Pin drift | Refuse a different excerpt, retained obsolete advice or a newer S, even with identical wording | `STALE` before reading D, including on explicit verification |
| Explicit copy scope | Scan only requested IDs in one space and exclude the source | S as a copy, duplicates, missing space and six IDs all returned `INVALID` before transport |
| D v1 | Identify stale advice with bounded evidence | Pending, version 1, exact matched excerpt only. A variant retained the copy's spelling. |
| D remains unsafe | Reject same version, old advice, mixed instructions, a known variant, a missing replacement or a negated replacement | `BLOCKED` for all cases, including a soft break after the negation |
| Corrected D | Require a fresh verification decision | A scan returned `no-match`. Verification returned D v1 and v2 evidence with distinct IDs. |
| Access loss and incomplete reads | Keep gaps open and withhold inaccessible content | Denied D stayed pending with incomplete coverage. Unsupported content returned `PARTIAL`. Throttling preserved the delay and stopped further reads. |
| Missing connection and manual mode | Keep unlinked pages distinct from access denial. Require reviewer confirmation | `BLOCKED` for an unlinked source. Manual selection returned `reviewer-attested`, no pins, space or copies, and zero wiki calls. |
| Shared F03 service | Replay stale D, failed verification, then D after `copyFixedAt` | Nine page reads, zero writer calls. The newer D verified. |

## Independent replay

Use the tested commit in an isolated checkout. Run from the repository root with Node 24, the locked dependencies and Chromium installed. On a fresh machine run `npm ci` and `npx playwright install chromium`. Stop any preview on port 4173 first. The fixture tests require no site credentials. Authenticated Forge lint needs contributor access.

| Command | Exit | Result |
| --- | --- | --- |
| `npm ci --offline --no-audit --no-fund` | 0 | 527 packages from the local cache |
| `npx vitest run checks/B02/check.test.js` | 0 | 20 tests. Add `--reporter=verbose` to see all names and 169 assertions. |
| `npm run typecheck` | 0 | No diagnostics |
| `npm run test:all` | 0 | 39 Node tests with 1,065 assertions. 23 Vitest tests with 178 assertions, including B02. |
| `npm run build` | 0 | Both native entries compiled. The B02 suite also compiled the two unwired server modules through the production import guard. |
| `npm run test:ui` | 0 | 3 Chromium tests, 119 assertions. Preview routes, selection, reads and reset passed. Zero page errors or external requests. |
| `npm run lint` and `npx eslint checks/B02/check.test.js` | 0 each | Clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | No issues found |
| `git diff --cached --check` and `git diff --check origin/main...HEAD` | 0 each | Clean and within ticket scope |

The aggregate and browser runs total **65 distinct tests and 1,362 assertions**. The first sandboxed browser run could not bind the local port (exit 1). The first sandboxed Forge process reported credentials and network errors despite returning 0. Both were rerun successfully with the required host access, including on the tested commit.

## Integration notes

- P05 can compose `createConfluence({ wiki }).page` into the v1 Reader. The injected user-context transport sends `GET /wiki/api/v2/pages/{id}` with `body-format=storage` and an optional `version`. The [Confluence v2 page reference](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-id-get) lists the `read:page:confluence` scope and access to the space and page. P01 still needs to verify historical bodies, version timestamps, same-site UI links and the connection signal on the authorized site.
- This adapter maps 401, 403 and 404 to `DENIED`. The fixture transport uses 424 to signal a known missing connection. That is a local convention pending P01 confirmation. Malformed responses, unknown failures, macros and unsupported storage elements return `PARTIAL`. The supported subset covers paragraphs, headings, lists, block quotes, simple inline formatting, links, soft breaks and common entities. Matching is deterministic and limited to selected instructions and known variants.
- P02 owns authorization and current space membership. P04 may use `inspectPages({ reader, context, source, scope })` with an authorized selection. Copy errors and skipped IDs leave coverage incomplete. A successful read alone cannot clear a prior finding.
- For an explicit verify decision, supply the previous page evidence from the trusted snapshot to `verifyCopy({ reader, context, source, scope, previous })`. On success keep both references. P04 owns persistence, reviewer history and closure. Manual mode requires reviewer-confirmed document follow-up and makes no automatic verification claim.

No contract change requested. The remaining dependency is live validation by Person 1.
