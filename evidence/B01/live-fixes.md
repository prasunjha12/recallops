# B01 follow-up · Agent reporters and open-only delivery

**PASS** on synthetic transport · base `main` 280361f87f23ce1d47ade19026e998f9ba943996 · branch `p2/b01-live-fixes` · Refs #8. Found while testing B04 (#38). This updates the behavior described in [report.md](report.md), which records the original delivery.

| Problem | Cause | Fix |
|---|---|---|
| P01's live requests A and J would get no draft | The seeded test agent is also the reporter, and any reporter was labeled `customer` before the agent check | Agent proof comes first, in both author modes. A reporter without that proof is still `customer` |
| `open-only` could never send | The writer refused every mode except `approved` | The writer reads the request status and posts only if it is open. Closed, unknown or unreadable means `BLOCKED` with no POST |

`manual` and unrecognized modes still make zero calls. Delivery stays off in `docs/modes.md`.

**Cost:** in `verified` mode one extra permission read per thread that has a comment by the reporter. In `open-only` mode one extra request read per send.

**Regression proof:** the two new tests for these problems fail on the merged code and pass with the fix. See `live-fixes-verification.txt` for all commands. The fix was also merged locally with `p2/b04` (not committed), and both named checks passed there with B01 running in the real `open-only` mode.

**Still unverified live:** the permission search and status fields in [api-mapping.md](api-mapping.md). Person 1 can confirm by checking that the app classifies A as a recommendation on the development site.
