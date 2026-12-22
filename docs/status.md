# recallOps project status

**23 December 2026 IST · Codegeist submission** · [Reviewed main revision b4a849c](https://github.com/prasunjha12/recallops/commit/b4a849c)

| Change on main | What reviewers can expect |
| --- | --- |
| [#55](https://github.com/prasunjha12/recallops/pull/55) | History advances one target at a time while open. Reload and resume interrupted scans. |
| [#56](https://github.com/prasunjha12/recallops/pull/56) | Setup discovers candidates for review. Only selected IDs enter the recall. |
| [#57](https://github.com/prasunjha12/recallops/pull/57) | Eligible sites can offer a recipient preview and a single human-approved send. Standard installs retain manual posting. |

**Verification.** Combined fixture checks passed across reruns (89 Node and 437 Vitest tests), along with type checking and linting. The [development replay](../evidence/P05/live.md) covered manual delivery. See [standard profile](../evidence/R01/default-mode.md), [approval](../evidence/R01/manual-approval.md) and [delivery fixtures](../evidence/P05/automatic-delivery.md) for their separate scopes.

**Deployment.** Forge showed a production deployment and separate development environments. The [installation link](https://tinyurl.com/recallops-codegeist) opened the correct recallOps installer. The deployed Git revision, a fresh external installation and production behavior of all three changes remain unverified here.

## Historical foundation snapshot

The following dispatch notes, ticket states and build counts describe the 22 December foundation milestone. For current testing use the [judge guide](../submission/final/judge-guide.md).

Use [the accepted foundation](https://github.com/prasunjha12/recallops/commit/969c2ae77adb2016fcd7d91613746f9fa5f72c1b) for reproducible replay. Its SHA is `969c2ae77adb2016fcd7d91613746f9fa5f72c1b`. Follow the [branch instructions](../CONTRIBUTING.md#start-a-ticket) if a later dispatch names a new base.

**Contract v1 · Fixtures only.** No foundation blocker remains. Live operations depend on Person 1 confirming authorization, target and supported modes in P01. The native workflow screens and independent install are still pending.

## Original dispatch

- [Person 1](person-1.md) can dispatch P01, P02 and P03 for platform checks, authorization and persistence.
- [Person 2](person-2.md) can dispatch B01, B02 and B03 for readers and classification.
- [Person 3](person-3.md) can dispatch U01, U02 and U03 for dashboard, setup and review.

Readiness reflects satisfied dependencies. The issue board alone does not establish whether someone has begun local work. Wave 3 follows the P01 mode decision and each ticket's prerequisites. Wave 4 integrates the workflow in P05. Waves 5–7 cover release, independent replay and submission.

## Foundation ticket snapshot

| Issue | Work | Owner | Depends on | Status |
|---|---|---|---|---|
| [F01](https://github.com/prasunjha12/recallops/issues/1) | Freeze v1 contracts and ownership | P1 · C1 | Kickoff | Merged |
| [F02](https://github.com/prasunjha12/recallops/issues/2) | Prepare the existing Forge app and test harness | P1 · C2 | F01 | Merged |
| [F03](https://github.com/prasunjha12/recallops/issues/3) | Publish shared fixtures and fake ports | P1 · C3 | F01 | Merged |
| [P01](https://github.com/prasunjha12/recallops/issues/4) | Prove deployment and lock live modes | P1 · C1 | F02 F03 | Ready to start |
| [P02](https://github.com/prasunjha12/recallops/issues/5) | Enforce resolver authorization | P1 · C2 | F02 F03 | Ready to start |
| [P03](https://github.com/prasunjha12/recallops/issues/6) | Persist recall history and reserve sends | P1 · C3 | F02 F03 | Ready to start |
| [P04](https://github.com/prasunjha12/recallops/issues/7) | Implement the recall lifecycle | P1 · C2 | P01 P02 P03 | Planned |
| [P05](https://github.com/prasunjha12/recallops/issues/20) | Integrate and prove the real workflow | P1 · C1 | P04 B04 B06 U04 U05 | Planned |
| [B01](https://github.com/prasunjha12/recallops/issues/8) | Read JSM evidence and isolate the comment transport | P2 · C4 | F02 F03 | Ready to start |
| [B02](https://github.com/prasunjha12/recallops/issues/9) | Read Confluence versions and find stale copies | P2 · C5 | F02 F03 | Ready to start |
| [B03](https://github.com/prasunjha12/recallops/issues/10) | Classify recommendations and exclusions | P2 · L1 | F02 F03 | Ready to start |
| [B04](https://github.com/prasunjha12/recallops/issues/11) | Approve, send once and reconcile | P2 · C4 | P01 B01 B03 P03 | Planned |
| [B05](https://github.com/prasunjha12/recallops/issues/12) | Discover candidates within the selected scope | P2 · C5 | P01 B01 B02 | Optional |
| [B06](https://github.com/prasunjha12/recallops/issues/13) | Independently audit classification and outreach | P2 · L1 | B01 B02 B03 P01 | Planned |
| [U01](https://github.com/prasunjha12/recallops/issues/14) | Design the dashboard and navigation | P3 · L2 | F02 F03 | Ready to start |
| [U02](https://github.com/prasunjha12/recallops/issues/15) | Build source and scope setup | P3 · C6 | F02 F03 | Ready to start |
| [U03](https://github.com/prasunjha12/recallops/issues/16) | Build the review queue and evidence panel | P3 · C7 | F02 F03 | Ready to start |
| [U04](https://github.com/prasunjha12/recallops/issues/17) | Build approval and manual follow-up actions | P3 · C6 | U02 U03 P01 | Planned |
| [U05](https://github.com/prasunjha12/recallops/issues/18) | Show history and test the browser journey | P3 · C7 | U01 U02 U03 P01 | Planned |
| [U06](https://github.com/prasunjha12/recallops/issues/19) | Prepare judge setup, seed recipe and demo script | P3 · L2 | U01 P01 | Planned |
| [R01](https://github.com/prasunjha12/recallops/issues/21) | Freeze candidate and provide judge installation link | All three · C1 | P05 U06 | Planned |
| [R02](https://github.com/prasunjha12/recallops/issues/22) | Independently install and replay the judge flow | All three · Verifier | R01 | Planned |
| [R03](https://github.com/prasunjha12/recallops/issues/23) | Record, publish and confirm the submission | All three · L2 | R02 | Planned |

## Foundation verification

The clean replay used Node 24.24.0, npm 11.21.3 and Forge CLI 16.2.0. The merged tree passed 45 distinct tests with 1,193 assertions. Installation added 526 packages and npm reported zero vulnerabilities at that time. Typecheck, build, ESLint, authenticated Forge lint and whitespace checks passed.

| Suite | Tests | Assertions | Ticket evidence |
|---|---:|---:|---|
| F01 contracts | 9 | 351 | [PR 25](https://github.com/prasunjha12/recallops/pull/25) · [report](../evidence/F01/report.md) |
| F02 harness | 8 | 177 | [PR 27](https://github.com/prasunjha12/recallops/pull/27) · [report](../evidence/F02/report.md) |
| F03 shared fakes | 22 | 537 | [PR 26](https://github.com/prasunjha12/recallops/pull/26) · [report](../evidence/F03/report.md) |
| Vitest | 3 | 9 | [Slot tests](../checks/F02/slots.test.js) |
| Chromium | 3 | 119 | [Browser tests](../checks/F02/preview.spec.mjs) |

The ticket reports capture earlier branch states. F03's isolated Forge lint limitation was resolved during combined verification. Two stub-only expectations in F02 no longer run when F03 is present. Chromium recorded zero console errors, page exceptions or external requests.

Local build ID: `edef4f44a327c3ff3fdee57aa9ec3405c45822645a86727a65cd57329931481d`. [Replay the checks](development.md#validation) from a clean clone.

## Demo readiness across subsequent milestones

- [x] Synthetic replay classified A and B, assigned D and posted one simulated correction.
- [x] Stale approval failed, two rescans kept reply counts stable, and closure required verifying D.
- [x] Verify development agent access and restricted request denial in the [P01 probe](../evidence/P01/report.md).
- [x] Run the same journey on authorized disposable records and confirm public counts independently. Manual delivery only. [Live replay](../evidence/P05/live.md)
- [x] Verify persistence after reload and record the actual delivery path, including any manual steps. [Live replay](../evidence/P05/live.md)

## Release readiness

- [x] Confirm the shared installation URL opens the correct app.
- [ ] Match the production candidate to a reviewed commit.
- [ ] R02 independently installs and replays the judge journey.
- [ ] Confirm signed-out playback of the supplied [demo video](https://youtu.be/OkuFp5O85KI), check it against the installed version and retain the Devpost submission receipt.

## Maintaining this snapshot

At each milestone, check the [issues](https://github.com/prasunjha12/recallops/issues), PRs and replay evidence. Update the date, accepted SHA, modes, dependencies and blockers. Mark confirmed active work **In progress**, an open PR **In review** or a concrete impediment **Blocked** with its owner. Record **Merged** only after confirming the merge. Keep historical counts tied to their tested revision.
