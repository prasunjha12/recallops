# U05 · History and browser journey

**PASS on synthetic v1 fixtures** · [Issue #18](https://github.com/prasunjha12/recallops/issues/18) · Person 3 / C7 · 22 December 2026 IST

| Item | Result |
| --- | --- |
| Branch | `p3/u05` |
| Original base | `280361f87f23ce1d47ade19026e998f9ba943996` on main, including U01, U02, U03 and P01 |
| Original implementation | `bfac3d3c3dc8caf0115cc8dcdb9d0b1abda11fe8` |
| Recovery fix | `c38aaad39c8108a397a3f50e337353dd44fc0ea6` tested with main `2ef0846a1ed0e6cd6e3986e25be06d5522e49827` including P04 and U04 |
| Artifacts | [Verification output](verification.txt) · [Sanitized Playwright trace](journey-trace.zip) · [P05 replay guide](../../qa/browser/README.md) |
| Scope | `src/frontend/history/`, `qa/browser/`, `checks/U05/` and `evidence/U05/` only. Contracts, shared wiring, manifest, dependencies and existing tickets are unchanged. |
| Mode | Page source and approved delivery simulated through F03. [P01](../../docs/modes.md) still blocks live delivery. No tenant access, app installation, deployment or customer operation. |

## Scan recovery follow-up

**499 repository tests passed** on the combined tree. Node passed 64, Vitest passed 384 and Chromium passed 51 with 989 assertions. The focused U05 browser suite passed 13 tests with 375 assertions, including the two regressions below. Typecheck, build, ESLint, Forge lint and whitespace checks passed. All successful checks exited 0.

The two [regression tests](../../checks/U05/flow.spec.js) failed before the fix because the run ID field was empty on reload. The tests use F03 with P04's saved scan event format. To repeat them, run `npx playwright test checks/U05/flow.spec.js --project=chromium -g "hard reload resumes"`. Each test checks the recovered ID, saved revision and cursor, one additional commit on explicit resume and zero public replies.

A separate temporary Playwright harness used the merged P04 scanner with synthetic storage and site access. Both recovery cases and the full U04 approval journey passed, with 131 assertions across three checks outside the repository total.

| Interruption | Observed after reload with P04 |
| --- | --- |
| [Lost first response](resume-lost.png) | The browser never saw the first result. History restored the read-only run ID and resumed at the saved cursor without repeating the first step. |
| [429 on first read](resume-429.png) | After the retry delay, History restored the run ID and enabled explicit resume. The unread target kept closure disabled until a new scan cleared the gap. |

The remaining tables and original trace document the initial implementation at `bfac3d3`.

## Original implementation

The [History component](../../src/frontend/history/index.jsx) displays the saved revision, scan coverage, gaps, delivery counts, outstanding findings and activity. It uses the injected client for reload, scan and explicit close. Review buttons select the matching finding in U03. The component never sends a reply. It shows recognized event descriptions and omits raw reasons and private bodies.

The [journey](../../qa/browser/journey.mjs) uses U01, U02, U03 and U05 with a [mock action slot](../../qa/browser/mock-actions.jsx) on this base. Its Playwright host keeps the synthetic service outside the page so hard reloads retrieve the saved state through `Client.get`. The standard preview also runs directly at `/history`.

## Expected and observed

| Check | Observed outcome |
| --- | --- |
| [Recover a partial scan](paging.png) | The coverage gap survived a reload. An incorrect run ID caused zero commits. The original ID and cursor completed the scan. |
| [Replay a lost response](interrupted.png) | The service committed the cursor step and the browser missed its response. The retry used the same run ID, cursor and revision. No extra commit or scan event appeared. |
| Review, approve and rescan | B was excluded as a warning. No writer attempt occurred before approval of A's exact text and recipient. [First rescan](rescan-1.png) and [second rescan](rescan-2.png) each survived a hard reload with one posted event, D pending and closure disabled. |
| [Coverage gap with all known findings resolved](gaps.png) | An unread target still prevented closure after reload. Raw gap and event reasons were absent. |
| [Verified D](verified.png) and [closed recall](closed.png) | A newer corrected D and complete coverage enabled explicit closure. After reload, one close event remained and mutation controls were absent. A response naming another recall required a fresh read. |
| [403](denied.png) | Revocation cleared previously visible work. Another read after reload was denied. Zero commits, closes or sends. |
| [429](rate-limit.png) | D remained visible. The scan waited 30 simulated seconds and required an explicit retry. One commit after recovery, zero sends. |
| [Blocked](blocked.png) and [uncertain](uncertain.png) | The saved state stayed open through a hard reload. No posted event was invented and the writer saw no retry. |
| Keyboard and zoom | At 200% CSS zoom, Tab and Enter drove the [full journey](keyboard-rescan.png) with visible focus. A separate [closure test](keyboard-closed.png) also used Space. The 403 and 429 tests used keyboard navigation at the same zoom. Test data was entered with Playwright form controls. |

The independent F03 reader observed these total / public comment counts. Both requests retained their original workflow status. Only the approved target received a new public reply.

| Target | Before approval | After approval | Rescan 1 | Rescan 2 | Closed |
| --- | --- | --- | --- | --- | --- |
| A | 2 / 1 | 3 / 2 | 3 / 2 | 3 / 2 | 3 / 2 |
| B | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 |

## Reproduction

Use Node 24 and the tested revision. Run `npm ci` and `npx playwright install chromium` if needed. This run used Node 24.24.0, npm 11.21.3, Chromium 161.0.8219.4 and Forge CLI 16.2.0. The local dependency install used a populated offline cache and installed 527 locked packages. Playwright started the fixture preview on port 4173. Stop any manual preview before running these checks.

| Command | Exit | Result |
| --- | ---: | --- |
| `npx playwright test checks/U05/flow.spec.js --project=chromium --trace=on` | 0 | 11 tests, 338 assertions. No external requests, browser errors, console warnings or privacy marker in the rendered page. |
| `node --test checks/U05/progress.test.mjs` | 0 | 3 tests, 16 assertions, including a standalone production compile of History. |
| `npm run typecheck` | 0 | No diagnostics. |
| `npx tsc --noEmit --allowJs --checkJs --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --types node qa/browser/journey.mjs` | 0 | Exported runner checked separately. |
| `npm run test:all` | 0 | 59 Node and 225 Vitest tests. |
| `npm run build` | 0 | Both shared Forge entries compiled. |
| `npm run test:ui` | 0 | 30 Chromium tests, 752 assertions. Ran on an isolated export to keep U03's generated screenshots outside this branch. |
| `npm run lint` and `npx eslint qa/browser/*.mjs qa/browser/*.jsx checks/U05/*.js checks/U05/*.mjs` | 0 | Clean. |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | Authenticated lint found no issues. |
| `git diff --check` and `git diff --check origin/main...HEAD` | 0 | No whitespace errors. |

**314 distinct tests passed.** The focused checks are already included in that count. The separate U04 replay is excluded.

Use `npx playwright show-trace evidence/U05/journey-trace.zip` to inspect the full mock journey. The archive passed an integrity check. Local paths were made relative and the test source index updated. Network entries use only loopback on port 4173 with no cookies or authorization headers. The synthetic privacy marker occurs in negative assertions and test source. The checksum is in [verification.txt](verification.txt).

## Handoff to P05

In a separate exported tree with only `src/frontend/actions/` from U04 commit `53b6df8c5556c097ed5ca684a748fd2b888ad42e` added, the same focused command passed 11 tests and 338 assertions, including the [U04 rescan](u04-rescan.png). Repeat with the accepted U04 revision using `runJourney(page)`. The runner requires U04 by default. P05 still needs to confirm native Jira behavior, durable storage and delivery on the authorized site.

With P04, History pairs `nextCursor` with the latest scan event's `externalId`. Reloading restores the run ID without starting a scan. Views missing that value still support manual recovery, including the seeded F03 paging scenario with `run-1`. No contract change is required.
