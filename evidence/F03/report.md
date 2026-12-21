# F03 · Person 1 · C3 · Codex Local handoff

**Fixture checks PASS. Full Forge lint BLOCKED.** Checkpoint for [issue #3](https://github.com/prasunjha12/recallops/issues/3).
Contract v1, synthetic fixture pack v1, fixtures only. No live operations or browser steps.
No PR was opened at this checkpoint. No merge or contract change was requested.

- Branch [p1/f03](https://github.com/prasunjha12/recallops/tree/p1/f03) targets main.
- Approved base `c6f89062d4ca6ea2b51408c5995f7c92695459aa`.
- [Tested implementation](https://github.com/prasunjha12/recallops/commit/82f5cbd90412707dc2f60d6a56add8937d503de4) `82f5cbd90412707dc2f60d6a56add8937d503de4`.
- The follow-up commit adds only this report. Resolve its SHA with `git rev-parse HEAD` after cloning the branch.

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

Node 24.24.0. F01 passed before implementation. Replayed both suites in a separate clean
`git clone --no-local` of the implementation commit without node_modules or NODE_PATH.
The default reporter groups cases by file. The additional runs below show individual counts.

| Command or check | Exit | Expected and observed |
|---|---:|---|
| `node --test checks/F01/check.test.mjs` | 0 | Passed. Detailed run showed 9 tests, 351 assertions |
| `node --test checks/F03/check.test.mjs` | 0 | Passed. Detailed run showed 15 tests, 428 assertions |
| Both suites with `--test-isolation=none` | 0 | 24 tests, 779 assertions, zero failures or skips, counted once |
| `npm run lint` | 0 | Baseline src lint passed using existing external ESLint and React Hooks plugin |
| `eslint fixtures/*.mjs tools/fakes/*.mjs checks/F03/*.mjs` | 0 | No diagnostics |
| `tsc --noEmit --strict --allowJs --checkJs --target es2022 --module nodenext --skipLibCheck fixtures/*.mjs tools/fakes/*.mjs` | 0 | Strict JSDoc check passed with external TypeScript 5.9.2 |
| `git diff --check`, staged and base-to-result whitespace checks | 0 | Clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | CLI could not secure the credential file in the restricted home directory. Isolated data directory returned NOT_LOGGED_IN |
| Offline Forge subset | 0 | Installed @forge/manifest validation and 15 local @forge/lint rules on three src files returned zero errors, warnings and approvals. Excluded network-dependent PermissionLinter, live runtime deprecation data and server checks |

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

## Independent replay and remaining work

```sh
git clone --single-branch --branch p1/f03 https://github.com/prasunjha12/recallops.git recallops-f03-local
cd recallops-f03-local
git rev-parse HEAD
node -v
node --test checks/F01/check.test.mjs
node --test checks/F03/check.test.mjs
node --test --test-isolation=none checks/F01/check.test.mjs
node --test --test-isolation=none checks/F03/check.test.mjs
npm run lint
git diff --check
git diff --check c6f89062d4ca6ea2b51408c5995f7c92695459aa...HEAD
git diff --name-only c6f89062d4ca6ea2b51408c5995f7c92695459aa...HEAD
git status --short
```

1. Review the scoped diff against issue #3. The fakes use in-memory state and exact synthetic text.
   Confirm interrupted scans retain earlier gaps and mixed concurrent mutations cannot post from
   an outdated claim. These combinations were outside the initial race tests.
2. Use external lint tooling while F02 owns the baseline lockfile mismatch. The shell could not
   resolve github.com, so GitHub operations used the connector and the remote tree was checked
   against the local Git tree. No local dependency installation is required for the Node checks.
3. Full Forge CLI lint requires an authorized environment. The installed CLI includes server validation.
   Keep the no-live-API constraint and refer that check to Person 1 if it requires live access.
   The offline subset does not certify full CLI lint or any live behavior.
4. Update evidence for any subsequent changes, use the CONTRIBUTING.md Codex trailer and push only
   p1/f03. Open a PR against main referencing #3 when resuming delivery. Disclose unresolved checks.
   Leave merging to Person 1. Do not proceed to P03.
