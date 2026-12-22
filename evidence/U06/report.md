# U06 | Judge setup and demonstration

**PASS on v1 fixtures** · [Issue #19](https://github.com/prasunjha12/recallops/issues/19) · Person 3 / L2 · 22 December 2026 IST

The English [judge guide and seed recipe](../../demo/README.md), [proof checklist](../../demo/checklist.md), [four-minute recording plan](../../demo/shots.md) and [Devpost draft](../../submission/draft/devpost.md) are ready for team review. Installation, live delivery, recording and submission remain unverified.

| Item | Value |
| --- | --- |
| Base | `280361f87f23ce1d47ade19026e998f9ba943996` on main with U01 and P01 merged |
| Tested revision | `6bc3a6183814dc3130418d4bc9364d9a48497b0a` on `p3/u06` |
| Scope | `demo/`, `submission/draft/`, `checks/U06/` and `evidence/U06/` only |
| Environment | Node 24.24.0, npm 11.21.3, Chromium 161.0.8219.4, Forge CLI 16.2.0 |
| Modes | Local mock UI Kit and v1 fakes. Page and manual setup, seeded review and a separate in-memory approval replay. No tenant operations. |

## Browser evidence

All seven screenshots contain synthetic fixtures. The full run reproduced the focused run's PNGs byte for byte. The browser checked for external requests, errors, private marker exposure and public writes. All were zero.

| Step | Expected and observed | Screenshot |
| --- | --- | --- |
| Empty setup | New recall with zero start attempts | [Empty](01-empty.png) |
| Compare S | Two page reads, v1 and v2 for 4.2, explicit A/B/D and UTC dates | [Selected scope](02-scope.png) |
| Start once | One start, revision 1, pending coverage and no scan. Restore returned the same recall. | [Receipt](03-pending.png) |
| Switch to the seeded Review scenario | Dashboard showed one of three resolved. A was ready for approval, B excluded and D still needed review. Selecting evidence never wrote a reply. | [A](04-review-A.png) · [B](04-review-B.png) · [D](04-review-D.png) |
| Manual source | Reviewer attestation, no Confluence targets, zero source or wiki reads | [Manual receipt](05-manual.png) |

**Scope of proof.** The empty setup did not become the seeded review queue. The preview lacks connected scan and approval screens on this base. The Node test independently starts from an empty fake, scans, assigns D and approves A once. A stale approval fails. Complete public histories show A +1 and B +0 after posting and after each of two rescans. D blocks early closure, verifies after its replacement and retains both version references. Restoring the closed recall and attempting another scan confirms read-only behavior in memory.

## Replay

Use an isolated checkout with Node 24. Run `npm ci` and install Chromium with `npx playwright install chromium` if needed. Stop the manual preview before browser tests so port 4173 is free. Follow the [local walkthrough](../../demo/checklist.md) for the exact inputs. The normal Playwright command saves screenshots under ignored test results. Set `U06_CAPTURE=1` only when intentionally refreshing U06 evidence.

| Command | Exit | Result |
| --- | --- | --- |
| `npm ci --offline --no-audit --no-fund` | 0 | 527 locked packages from cache |
| `node --test checks/U06/check.test.mjs` | 0 | 5 tests, 106 replay assertions. Eight setup steps, 12 proof rows, 10 continuous shots, 240 seconds. Negative controls rejected missing steps, private destinations, broken counts, gaps and 256 seconds. |
| `U06_CAPTURE=1 npx playwright test checks/U06/rehearsal.spec.mjs --project=chromium` | 0 | One rehearsal, 67 assertions and seven captures |
| `npm run typecheck` | 0 | No diagnostics |
| `npm run test:all` | 0 | 61 Node tests and 225 Vitest tests |
| `npm run build` | 0 | Native UI and resolver compiled |
| `npm run test:ui` | 0 | 20 Chromium tests and 483 assertions |
| `npm run lint` and `npx eslint checks/U06/*.mjs` | 0 each | Clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | Authenticated validation found no issues |
| `git diff --cached --check` and `git diff --check origin/main...HEAD` | 0 each | Clean within U06 scope |

The suites passed **306 distinct tests**, including the focused checks. The existing U03 suite refreshed four screenshots. Their original versions were restored and are outside this change.

## Handoff

- **P01 and P05** must confirm the actual live modes, product connections and scopes, native workflow, owner and restricted profiles, persistent state, correction path, real public counts, two rescans and closure. The [mode record](../../docs/modes.md) supports agent reads and restricted request denial on a development site only. It does not establish recall-level authorization or delivery.
- **R01 and R02** must supply and independently test the external installation link with this guide, a noncontributor admin, a second clean site and fresh test records. Record any extra instructions the verifier needed.
- **R03** must use the verified mode and build for one continuous recording, check the actual duration and public playback, and confirm saved links. The 240 seconds are planned. Only the authorized representative publishes.

No change to shared contracts, dependencies, application wiring or manifest. No installation URL or recording was invented. The offline link guard permits only the two public reference links in the draft and cannot verify a future destination's sharing settings.
