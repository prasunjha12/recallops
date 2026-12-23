# recallOps project status

**23 December 2026 IST · Codegeist submission** · [Reviewed main revision b4a849c](https://github.com/prasunjha12/recallops/commit/b4a849c)

| Change on main | What reviewers can expect |
| --- | --- |
| [#55](https://github.com/prasunjha12/recallops/pull/55) | History advances one target at a time while open. Reload and resume interrupted scans. |
| [#56](https://github.com/prasunjha12/recallops/pull/56) | Setup discovers candidates for review. Only selected IDs enter the recall. |
| [#57](https://github.com/prasunjha12/recallops/pull/57) | Eligible sites can offer a recipient preview and a single human-approved send. Standard installs retain manual posting. |

**Verification.** Combined fixture checks passed across reruns (89 Node and 437 Vitest tests), along with type checking and linting. The [development replay](../evidence/P05/live.md) covered manual delivery. See [standard profile](../evidence/R01/default-mode.md), [approval](../evidence/R01/manual-approval.md) and [delivery fixtures](../evidence/P05/automatic-delivery.md) for their separate scopes.

**Deployment.** Forge showed a production deployment and separate development environments. The [installation link](https://tinyurl.com/recallops-codegeist) opened the correct recallOps installer. The deployed Git revision, a fresh external installation and production behavior of all three changes remain unverified here.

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
