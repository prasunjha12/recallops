# B06 · Independent classification and outreach audit

**PASS on v1 synthetic fixtures** · [Issue #13](https://github.com/prasunjha12/recallops/issues/13) · Person 2 / L1 · 22 December 2026 IST

The merged readers and classifier passed the independent cases. The auditor detected false delivery claims, duplicates, leaks and stale evidence. Both the scripted sender and a separate B04 branch replay used isolated F03 services. **Live delivery remains blocked** under [P01](../../docs/modes.md). P05 still needs to verify the integrated sender and authorized site observations.

| Item | Value |
| --- | --- |
| Branch | `p2/b06` |
| Base | `280361f87f23ce1d47ade19026e998f9ba943996` on main, with all nine Wave 2 merges including P01, B01, B02 and B03 |
| Tested implementation | `0daa163c1a685d3d5b22dbbd42a04ece79f59832` · [PR #40](https://github.com/prasunjha12/recallops/pull/40) |
| Artifacts | [Sanitized verification output](verification.txt) · [P05 and R02 replay guide](../../qa/backend/README.md) |
| Scope | `qa/backend/`, `checks/B06/` and `evidence/B06/` only. No production, dependency, manifest, contract or shared wiring changes. |
| Environment | Node 24.24.0, npm 11.21.3, Vitest 5.1.2, Chromium 161.0.8219.4, Forge CLI 16.2.0 |

## Results

**16/16 synthetic comment labels matched.** Each expected label was specified independently in [the ticket test](../../checks/B06/check.test.js) before comparison with B03. The inputs used the merged B01 reader with a synthetic transport, one comment per page, and the self-author mode. This sample describes these cases only.

| Synthetic inputs | Expected and observed |
| --- | --- |
| A, J, exposure at the inclusive start | 3 recommendations. A retained only the public evidence ID in its finding. |
| B and a second negated instruction | 2 warnings. Neither qualified as a recommendation. |
| C, F, H and I | 1 question, 1 paraphrase, 1 harm report and 1 internal-only finding. No private excerpt escaped. |
| E | 1 corrected finding retained both IDs, including the later correction on page two outside the exposure interval. |
| Unknown author, unverified correction, earlier fix followed by advice, repeated advice after a fix, unknown visibility | 5 ambiguous findings that require review. |
| Exposure at the exclusive end | 1 unrelated finding. |

**Confluence D** was independently classified as a copy. A 403 left coverage incomplete and D pending. Verification rejected denied, unavailable, throttled, stale, negated and mixed old/new content. A newer accessible revision containing the replacement and no old advice passed. This page check is separate from the 16 comment cases.

## Independently observed counts

The [count checker](../../qa/backend/counts.mjs) compared complete thread histories, including metadata for internal notes. The fixed B01 snapshots and a separate F03 replay with an approval, a stale second tab and two distinct scan runs produced the same results. Each cell is total / public.

| Target | Before | After | Rescan 1 | Rescan 2 |
| --- | --- | --- | --- | --- |
| A · recommendation | 2 / 1 | 3 / 2 | 3 / 2 | 3 / 2 |
| B · warning | 1 / 1 | 1 / 1 | 1 / 1 | 1 / 1 |

The F03 writer received exactly one attempt. The second approval returned `STALE`. Both scans kept one posted finding, D pending and the recall open. The checker rejected 26 altered captures, including a delayed duplicate, a target swap with the same aggregate delta, private text, an invented ID, a backdated reply, changed workflow and incomplete history. The [CLI](../../qa/backend/check-counts.mjs) returned exit 1 on bad or private input without echoing that input.

Review found that the original checker accepted a duplicate when an earlier correction used different capitalization. Three new histories cover a lowercase template, a reformatted replacement and a template with a greeting. B03 labeled each history corrected and the checker now returns `ALREADY_CORRECTED` for another reply. A case change in the new reply still fails the exact approval check.

## Sender checks

The [injected suite](../../qa/backend/sender.mjs) ran 13 cases with [fixed v1 envelopes](../../checks/B06/envelopes.js). The approved case and two-tab race each produced one attempt. In the timeout case the writer accepted one reply, the first result remained uncertain and replaying the stale approval made no further attempt. The other ten cases each produced zero attempts. These include the warning, stale draft, stale revision, stale evidence, denied role, revocation after reservation, existing correction, changed source, inaccessible source and manual mode.

Deliberately faulty senders failed when they reported a post without a new comment, attempted a duplicate even when the writer refused it, used the wrong public ID, claimed a lost acknowledgement as success, ignored safety checks or included private text. A duplicate or leak blocks automation.

The original suite also allowed a manual approval to claim a correction with no public reply. The new checks reject that claim in the response, store or event log. They allow reconciliation with the observed evidence, reject an invented receipt and prevent a stale command from restoring a ready draft after a timeout. Six regression tests failed before the fixes and passed afterward.

In a separate temporary checkout, the B04 factory from `016013497c08610c9e3e65316f131f0730946a17` passed the same 13 scenarios with the same attempt counts. To repeat, export the tested B06 tree to an empty directory, overlay only `src/corrections/` from that B04 revision using `git archive`, then run the following from the exported root. No live services were used.

```sh
node --input-type=module <<'JS'
import { createSender } from './src/corrections/index.js';
import { runSenderConformance } from './qa/backend/sender.mjs';
const reports = await runSenderConformance(createSender);
console.log(reports.length + ' scenarios passed');
console.log(reports.map(r => r.scenario + '=' + r.attempts).join(', '));
JS
```

## Reproduction and validation

Use Node 24 in an isolated checkout at the tested revision. Run `npm ci` and `npx playwright install chromium` if needed. The local install used `npm ci --offline --no-audit --no-fund` with a populated cache and installed 527 locked packages. Run the following from the repository root. The focused tests are included in the aggregate totals.

| Command | Exit | Observed |
| --- | ---: | --- |
| `npx vitest run checks/B06/check.test.js` | 0 | 41 tests and 283 assertions. Add `--reporter=verbose` to print the score and negative controls. |
| `npm run typecheck` | 0 | No diagnostics |
| `npx tsc --noEmit --allowJs --checkJs --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --types node qa/backend/*.mjs` | 0 | QA exports checked separately |
| `npm run test:all` | 0 | 56 Node and 266 Vitest tests passed |
| `npm run build` | 0 | Native entries compiled. Build ID `d50d3b5fdc682866a4ddb1b05d4f2548bd47503923f2f4b3d5f1b65aff23c711` |
| `npm run test:ui` | 0 | 19 Chromium tests, 416 assertions. Playwright started the fixture preview on port 4173 and exercised dashboard, setup, review, navigation and mock slots. |
| `npm run lint` and `npx eslint qa/backend/*.mjs checks/B06/*.js` | 0 | Both clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | Authenticated lint returned “No issues found.” |
| `git diff --check` and `git diff --cached --check` | 0 | No whitespace errors |

The full suite passed **341 distinct tests**. The browser run used an isolated export and the existing Chromium cache via `PLAYWRIGHT_BROWSERS_PATH` because the default cache was empty. U03 screenshots stayed outside this checkout. The separate B04 replay is excluded from the test total.

## Handoff

Person 1 can bind `runSenderConformance(createSender)` after B04 merges and use `checkReplay` with independently captured, sanitized observations from authorized disposable records. See the [guide](../../qa/backend/README.md) for the exact input and a runnable example. The same checker is available for R02. No changes to F01 are requested. Passing fixtures do not establish site permissions, durable reservations, real delivery or performance.
