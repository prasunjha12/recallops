# B05 · Discover candidates within the selected scope

**PASS on v1 fixtures** · [Issue #12](https://github.com/prasunjha12/recallops/issues/12) · Person 2 / C5 · 22 December 2026 IST

The fixture replay found closed request A and copied page D on their respective second pages. It also preserved the later correction on E. Live use stays on explicit IDs while broader discovery awaits P01 validation.

| Item | Result |
| --- | --- |
| Wave 2 base on main | `280361f87f23ce1d47ade19026e998f9ba943996` |
| Tested implementation | `a702bd8021be2d64034e85efe4aa26b078cabd02` on `p2/b05` |
| Scope | [Reader factory](../../src/discovery/index.js), [queries and parsing](../../src/discovery/search.js), [selection and exposure](../../src/discovery/exposure.js), [fixture suite](../../checks/B05/check.test.js) and this report |
| Environment | Node 24.24.0, npm 11.21.3, Vitest 5.1.2, Chromium 161.0.8219.4, Forge CLI 16.2.0 |

No changes to shared contracts, dependencies, manifest, fixtures, production wiring or other tickets. No live product reads, writes, installation or deployment. Forge lint used the authenticated CLI.

## Replay results

| Expected | Observed |
| --- | --- |
| Include closed requests and stay in one project | Page one yielded B. Page two yielded closed A. Overlapping records and an unrelated project added no IDs. |
| Stay in the selected space and exclude the source | The page reader ignored other spaces and drafts. Source filtering removed S while preserving the cursor. Page two yielded D once. |
| Keep supplied targets authoritative | Explicit request, copy and mixed selections required zero search calls. No space meant zero wiki calls. An unavailable search with no supplied targets returned `BLOCKED`. |
| Use the UTC interval [from, to) for exposure | The first instant counted and the end instant did not. A public correction after the window remained in the history. B01 exhausted E's two comment pages, and B03 classified E as corrected with both evidence IDs. |
| Respect 10 requests and 5 page candidates across pages | Exactly full final batches completed. Overflow or a continuation at the cap returned incomplete coverage with a cursor. A cap cannot be cleared by resuming. |
| Preserve gaps on throttling | Both readers returned a partial batch and an opaque handle on 429. Early attempts returned `RETRY` with the remaining delay and no request. Explicit resume reused the same query and duplicate history. |
| Protect scope and progress | Invalid query inputs made zero calls. A changed installation, actor, reader, scope or expired handle failed before transport. Malformed results, conflicting ID mappings and cursor loops left coverage incomplete. |
| Keep the build isolated | Both server modules passed the production import guard. The F03 closed-A replay retained only metadata for the private note and made zero reply attempts. |

## Independent replay

Use a separate checkout of the tested revision on Node 24. Install with `npm ci` and `npx playwright install chromium` if needed. From the repository root, keep port 4173 free and run these commands in order. The focused test uses synthetic v1 records, injected REST responses and the shared F03 reader.

| Command | Exit | Outcome |
| --- | --- | --- |
| `npm ci --offline --no-audit --no-fund` | 0 | 527 packages from the local cache |
| `npx vitest run checks/B05/check.test.js` | 0 | 22 tests, 271 assertions. Add `--reporter=verbose` for the count and individual results. |
| `npm run typecheck` | 0 | No diagnostics |
| `npm run test:all` | 0 | 56 Node tests and 247 Vitest tests, including the 22 above |
| `npm run build` | 0 | Both native entries compiled |
| `npm run test:ui` | 0 | 19 Chromium tests, 416 assertions. The suite exercised the existing preview, dashboard, setup and review. |
| `npm run lint` and `npx eslint checks/B05/check.test.js` | 0 each | Clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | No issues found |
| `git diff --check`, `git diff --cached --check` and `git diff --check origin/main...HEAD` | 0 each | Clean |

The aggregate and browser suites passed **322 distinct tests**. The existing U03 browser test regenerates four tracked screenshots. The original files were restored after replay and excluded from B05.

## Integration and limits

- Keep the explicit-ID workflow from [P01](../../docs/modes.md) as the live default. P05 can omit the optional readers entirely. If accepted, `createDiscovery({ jsm, wiki })` exposes v1 `requests` and `pages` over injected user-context GET transports. Only invoke broad discovery for a deliberate search with both ID lists empty. A selection on either side keeps the other side empty. Enumerating supplied IDs proves neither access nor scan coverage.
- [Jira enhanced search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/#api-rest-api-3-search-jql-get) uses server-built project and date constraints and a stable ordering. Date padding accommodates timezone differences. Exact UTC comparisons discard tickets created too late or last updated too early. No workflow status or upper update bound hides a closed or subsequently corrected request.
- [Confluence space pages](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-spaces-id-pages-get) uses current pages in one space. Only the cursor is taken from a matching [pagination link](https://developer.atlassian.com/cloud/confluence/rest/v2/intro/#pagination). Pre-existing pages may still contain obsolete advice. Apply `copyCandidates({ source, result })` before presenting suggestions because the frozen reader input lacks a source ID. S can consume a raw page slot. Preserve any resulting gap.
- Search returns candidates only. Reauthorize selected targets with P02 and validate the explicit scope before reading evidence. Pass the B01 reader to `readExposure({ reader, context, scope, requestKey })`. Use its public in-window IDs for inspection and its full history for B03 classification. B02 handles copy verification.
- Keep one factory instance per discovery session. Checkpoints are server-local, bounded to 128 handles and 15 minutes. A lost, evicted or expired handle requires a fresh search. A cap or 20 provider pages with more results requires narrowing the selection. A 429 can resume after the provider delay. No automatic retries occur. Preserve incomplete coverage while a gap remains.
- No contract changes requested. Person 1 still needs to prove wider search on approved disposable data and decide whether to enable B05. Until then, use the supplied IDs and label that scope.
