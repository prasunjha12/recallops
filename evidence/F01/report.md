# F01 · PASS · Person 1 · C1

- [Issue #1](https://github.com/prasunjha12/recallops/issues/1) · branch `p1/f01` · 21 Dec 2026 IST
- Base on main `a93e69365fc3121d5a3cc930c58789c880d4d3b8`
- [Tested result](https://github.com/prasunjha12/recallops/commit/cc55ae79046bc20977677a58f4bdfd0208b8ce81) `cc55ae79046bc20977677a58f4bdfd0208b8ce81`. The next commit adds only this report.
- Contract v1 · F01 synthetic examples v1 · fixtures only. No shared fixture pack, tenant data, browser steps, live probes, registrations, installs or deployments.
- Artifacts include [interface inventory](../../contracts/README.md), [wire examples](../../contracts/examples.mjs), [ownership](../../docs/ownership.md), [runtime checks](../../checks/F01/check.test.mjs) and [type consumer](../../checks/F01/consumer.mjs).

## Clean replay

Cloned the result separately with no node_modules. Both Node commands exited 0 on Node 24.24.0. The default sandbox reporter grouped tests by file. Running without process isolation displayed every case and the assertion total.

```sh
git clone --branch p1/f01 https://github.com/prasunjha12/recallops.git recallops-f01-check
cd recallops-f01-check
git switch --detach cc55ae79046bc20977677a58f4bdfd0208b8ce81
node --test checks/F01/check.test.mjs
node --test --test-isolation=none checks/F01/check.test.mjs
```

| Check | Expected | Observed |
|---|---|---|
| Runtime replay | All positive and negative controls pass | 9 tests, 351 assertions, 0 failures, 0 skips |
| Valid start, matching approval | Accept both | Both accepted |
| Extra actor, arbitrary body | Reject each as INVALID | Both INVALID |
| Revision, evidence or draft drift | Reject as STALE | All STALE |
| Early close, partial scan, unresolved copy or uncertain delivery | Reject as BLOCKED | All BLOCKED |
| Complete, resolved snapshot and closed response | Accept | Passed. A response still open fails |
| Ports and view boundaries | Enforce DTOs, error sets, method names and test IDs | 12 port methods, 7 client methods, 19 counter keys checked |
| Paths | Only three sequenced overlaps | All 23 rows matched. Only manifest.yml, src/index.js and src/frontend/index.jsx overlap |

The separate replay also used a hand-built manual source and one synthetic public recommendation at revision 8. Its six controls returned OK, OK, INVALID, INVALID, STALE and BLOCKED for start, approve, extra actor, commentBody, revision 7 and early close respectively. Compared all 23 path rows and the seven method names directly against the live GitHub issue.

## Additional checks

All commands below exited 0. ESLint and strict JSDoc checks produced no diagnostics. Forge CLI 16.2.0 reported “No issues found.” Git reported a clean working tree, no whitespace errors and only the files listed below.

The existing lockfile mismatch is tracked in [issue #2](https://github.com/prasunjha12/recallops/issues/2). For these additional checks use an authenticated Forge CLI and existing external tooling with ESLint 8.57.1, eslint-plugin-react-hooks 4.6.2 and TypeScript 5.9.2. Set NODE_PATH to that node_modules directory and include its .bin and tsc on PATH. No dependency or lockfile changes were needed for F01.

```sh
npm run lint
eslint contracts/*.mjs checks/F01/*.mjs
tsc --noEmit --strict --allowJs --checkJs --target es2022 --module nodenext --skipLibCheck contracts/*.mjs checks/F01/consumer.mjs
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git status --short
git diff --check
git diff --check a93e69365fc3121d5a3cc930c58789c880d4d3b8...HEAD
git diff --name-only a93e69365fc3121d5a3cc930c58789c880d4d3b8...HEAD
```

| Scope | Changed files |
|---|---|
| contracts/ | README.md, client.mjs, examples.mjs, model.mjs, ports.mjs, schema.mjs, ui.mjs |
| docs/ | ownership.md |
| checks/F01/ | check.test.mjs, consumer.mjs |
| evidence/F01/ | report.md in the evidence-only commit |

No F01 blockers or requested contract changes. These checks establish the interface only. Platform-specific fields, real permissions, transport behavior, storage contention, UI and installation remain unverified. The registered app, runtime, wiring, package files and main branch are unchanged.
