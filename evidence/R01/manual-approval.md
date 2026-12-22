# R01 · Manual approval after a rescan

[Issue #21](https://github.com/prasunjha12/recallops/issues/21) · Person 1 / C1 · 22 December 2026 IST

Branch `shared/r01` from `4e58494ad38b09b22387e91832164899133cfb10`. The U04 frontend and check changes were explicitly authorized.

**Fixture replay passed. Default Forge lint still requires operator approval.** This check covers the UI correction only. No deployment, installation, live workflow, permission change or approval was performed.

## Reproduction and result

The [R01 check](../../checks/R01/check.test.mjs) uses v1 synthetic transports with the standard profile. Approve A, rescan without changes, then add a neutral public follow-up, rescan and reload. The evidence revision increases and the draft ID changes even though the reply text is identical.

Before the fix, the new rules and resolver tests failed because the UI accepted a missing or obsolete approval reference. Chromium displayed the regenerated draft as approved and hid the review button. After the fix, an unchanged scan retains approval. A regenerated draft requires review again. Only a manual approval for the current draft restores posting guidance. The app made zero public posts.

The [U04 browser checks](../../checks/U04/flow.spec.js) also verify the recipient reminder and absence of posting instructions before approval. Run `npx playwright test checks/U04/flow.spec.js -g manual` to isolate these cases. The tests use the local UI Kit preview.

## Validation

Run from the worktree root with Node 24.24.0, npm 11.21.3 and Forge CLI 16.2.0.

| Command | Exit | Result |
|---|---:|---|
| `npm ci` | 0 | 532 packages installed, 0 vulnerabilities reported |
| `npx playwright install chromium` | 0 | Chromium available with the Ubuntu fallback |
| `node --test checks/R01/check.test.mjs` | 0 | 6 tests, 57 assertions |
| `node --test checks/U04/rules.test.mjs` | 0 | 5 tests |
| `npm run typecheck` | 0 | Passed |
| `npm run test:all` | 0 | 77 Node tests and 415 Vitest tests |
| `npm run build` | 0 | Both entries compiled, digest and handler export independently checked |
| `npm run test:ui` | 0 | 57 Chromium tests, 1,154 assertions |
| `npm run lint` | 0 | Passed |
| `npx eslint checks/R01/check.test.mjs checks/U04/rules.test.mjs checks/U04/flow.spec.js checks/U04/harness.jsx` | 0 | Passed |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 1 | Default environment requested MAJOR_VERSION_RULE approval for a scope difference, 0 errors and 0 warnings. Unapproved. |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint --environment production --non-interactive` | 0 | No issues found |
| `git diff --check` | 0 | Passed |

549 distinct tests passed. The standalone suites are included in the aggregate count. Playwright's regenerated screenshots were kept outside the tracked changes.

Local build ID `02bc6f7a9ee948c92324ae2c7ed16cb52859a656cd0a7889d1e40d9b2aa0979c`.

The manifest, scopes, dependencies, resolver and delivery modes are unchanged. The final release freeze, live verification and distribution remain pending.
