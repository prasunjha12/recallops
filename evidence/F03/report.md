# F03 · Person 1 · C3 · Fixture verification

**Fixture checks PASS. Full Forge lint BLOCKED.** Handoff for [issue #3](https://github.com/prasunjha12/recallops/issues/3).
Contract v1, synthetic fixture pack v1, fixtures only. No live operations or browser steps.
Person 1 owns the merge and the authenticated Forge check. No contract change requested.

- Branch [p1/f03](https://github.com/prasunjha12/recallops/tree/p1/f03) targets main.
- Approved base `c6f89062d4ca6ea2b51408c5995f7c92695459aa`.
- Verified clean starting checkpoint `98ac34e1e0603e5a33cc1736010777f2dbb694f6` on p1/f03.
- [Tested implementation](https://github.com/prasunjha12/recallops/commit/458286f57030996fcbc2037172e4758d440bfe87) `458286f57030996fcbc2037172e4758d440bfe87`.
- The final commit updates only this report. The PR head identifies the full result.

## Files and evidence

| Changed files | Work completed |
|---|---|
| [fixtures/v1.mjs](../../fixtures/v1.mjs), [fixtures/README.md](../../fixtures/README.md) | S, A, B, C, D, E, F, H, I, J, X, deterministic clock constants, usage and ten scenario selections |
| [tools/fakes/index.mjs](../../tools/fakes/index.mjs), [boundary.mjs](../../tools/fakes/boundary.mjs) | CreateFakes, reset, independent previews, context checks, 19 counters and F01 wire guards |
| [services.mjs](../../tools/fakes/services.mjs), [store.mjs](../../tools/fakes/store.mjs) under tools/fakes | Normalized reader, authorization, matcher, simulated writer, revision checks and in-memory claims |
| [views.mjs](../../tools/fakes/views.mjs), [workflow.mjs](../../tools/fakes/workflow.mjs) under tools/fakes | Preview construction, fake Client, Scanner and Sender |
| [checks/F03/check.test.mjs](../../checks/F03/check.test.mjs), evidence/F03/report.md | Replayable proof and this handoff |

All additions are inside the four F03 directories. No root files, manifests, dependencies,
F01 contracts, app code or F02 files changed. No F02 branch was consumed.

## Verification

Node 24.24.0. The checkpoint passed 24 tests and 779 assertions before the review fixes. Replayed both suites in a separate clean
`git clone --no-local` of the implementation commit without node_modules or NODE_PATH.
The default reporter groups cases by file. The additional runs below show individual counts.

| Command or check | Exit | Expected and observed |
|---|---:|---|
| `node --test checks/F01/check.test.mjs` | 0 | Passed. Detailed run showed 9 tests, 351 assertions |
| `node --test checks/F03/check.test.mjs` | 0 | Passed. Detailed run showed 22 tests, 537 assertions |
| Both suites with `--test-isolation=none` | 0 | 31 tests, 888 assertions, zero failures or skips, counted once |
| `npm run lint` | 0 | Baseline src lint passed using external ESLint 8.57.1 and the React Hooks plugin |
| `eslint fixtures/*.mjs tools/fakes/*.mjs checks/F03/*.mjs` | 0 | No diagnostics |
| `tsc --noEmit --strict --allowJs --checkJs --target es2022 --module nodenext --skipLibCheck fixtures/*.mjs tools/fakes/*.mjs` | 0 | Strict JSDoc check passed with external TypeScript 5.9.3 |
| `git diff --check`, staged and base-to-result whitespace checks | 0 | Clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | Forge CLI 16.2.0 returned NOT_LOGGED_IN with an isolated home and network disabled. Full lint includes server validation |
| Offline Forge subset | 0 | Installed @forge/manifest validation and 15 local @forge/lint rules on three src files returned zero errors, warnings and approvals. Excluded network-dependent PermissionLinter, live runtime deprecation data and server checks |

The external lint tools were already installed outside the clone. F02 owns the baseline
dependency mismatch. No installation or root configuration change was needed.

### Behavioral proof

| Expected | Observed in the named F03 suite |
|---|---|
| S/A/B/D | One A draft, B excluded, D pending. No transport before approval. D blocked closure until a newer version was verified |
| E, I and A | E page two after the window supplied correction e2 alongside e1. I and A internal evidence had only metadata. No private body in stored or displayed snapshots |
| Concurrent and repeated approval | 20 simultaneous clicks and one retry produced one successful approval, one writer call and one new public A reply. Two rescans and a new recall added none |
| Acknowledgment loss | UNCERTAIN held the reservation. History contained one new reply. Rescan reconciled without replaying the post |
| Reset and isolation | Same IDs in two installations produced separate histories and counters. Reset restored initial snapshots, IDs, time and counters even with an outstanding operation |
| Ports and counters | All 19 malformed invocations returned validated INVALID envelopes and incremented only their own counters. Successful approval matched the exact nested call counts |
| Remaining scenarios | C excluded, F required confirmation, H escalated, J open, X ambiguous. Revocation, stale revision, 429 recovery, interruption, cursor replay, blocked and manual delivery all exercised |

### Review regressions

- Resuming a scan removes only the interruption marker. An unread first target still blocks
  closure and approval. Replaying either step of the seeded run leaves the view unchanged.
- A decision racing approval returned STALE to the old approval with zero writer attempts.
  A decision committed after reservation invalidated the old claim for writes and commits,
  even when A stayed ready. A fresh approval succeeded once.
- Claims from another installation failed. Both the fake writer and an independent Store
  consumer retained reservations after lost acknowledgments, including across rescans.
- Assignment and escalation retained the delivery blocker. Exclusion remained unavailable.
- Overlapping pages produced one classification for identical evidence. Conflicting copies
  of the same evidence ID returned PARTIAL.

## Independent replay

Run the Node checks without dependencies. For lint and type checking, expose the external
ESLint, React Hooks plugin and TypeScript through PATH and NODE_PATH as appropriate.

```sh
git clone --single-branch --branch p1/f03 https://github.com/prasunjha12/recallops.git recallops-f03-local
cd recallops-f03-local
git rev-parse HEAD
node -v
node --test checks/F01/check.test.mjs
node --test checks/F03/check.test.mjs
node --test --test-isolation=none checks/F01/check.test.mjs checks/F03/check.test.mjs
npm run lint
eslint fixtures/*.mjs tools/fakes/*.mjs checks/F03/*.mjs
tsc --noEmit --strict --allowJs --checkJs --target es2022 --module nodenext --skipLibCheck fixtures/*.mjs tools/fakes/*.mjs
git diff --check
git diff --check c6f89062d4ca6ea2b51408c5995f7c92695459aa...HEAD
git diff --name-only c6f89062d4ca6ea2b51408c5995f7c92695459aa...HEAD
git status --short
```

## Remaining limitation for Person 1

Run the full Forge command in the verification table only with authorized access to the
server checks. The offline subset used the CLI's bundled manifest validator and client
linters with an empty runtime deprecation list, excluding PermissionLinter. It cannot
certify the server checks, permission data, deployment or live behavior. The fixtures
use in-memory state and exact synthetic text matching. No browser or live site was used.
