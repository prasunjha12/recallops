# recallOps contributor guide

Start with [project status](status.md), [local development](development.md) and the [ownership table](ownership.md). The repository includes the native Jira app and a synthetic preview. Use the [judge guide](../submission/final/judge-guide.md) for a short walkthrough.

## Review and integration

- [Platform](person-1.md) coordinates app identity, shared files, dependencies, contract changes and merges.
- [Backend](person-2.md) reviews evidence handling and independently checks the release.
- [User experience](person-3.md) reviews the native screens and submission materials.

Use the issue's accepted base and one checkout per change. Land contracts before their consumers. Keep the two ownership tables synchronized. Resolve shared changes in order and verify the combined revision before release.

## Write ownership by ticket

Each ticket also owns its matching checks and evidence directories. Sequence shared root edits F02 → P01 → P05 → R01. F01 owns contract revisions throughout.

|Ticket|Owner|Exclusive paths|
|---|---|---|
| [F01](https://github.com/prasunjha12/recallops/issues/1) | Person 1 · C1 | contracts/, docs/ownership.md |
| [F02](https://github.com/prasunjha12/recallops/issues/2) | Person 1 · C2 | manifest.yml, package.json, package-lock.json, .gitignore, .env.example, root Vite/Vitest/Playwright configs, index.html, src/index.js, src/frontend/index.jsx, tools/base/ |
| [F03](https://github.com/prasunjha12/recallops/issues/3) | Person 1 · C3 | fixtures/, tools/fakes/ |
| [P01](https://github.com/prasunjha12/recallops/issues/4) | Person 1 · C1 | tools/probes/, docs/modes.md, manifest.yml, src/index.js, src/frontend/index.jsx |
| [P02](https://github.com/prasunjha12/recallops/issues/5) | Person 1 · C2 | src/resolvers/ |
| [P03](https://github.com/prasunjha12/recallops/issues/6) | Person 1 · C3 | src/storage/ |
| [P04](https://github.com/prasunjha12/recallops/issues/7) | Person 1 · C2 | src/orchestration/ |
| [P05](https://github.com/prasunjha12/recallops/issues/20) | Person 1 · C1 | src/index.js, src/frontend/index.jsx, manifest.yml, qa/integration/ |
| [B01](https://github.com/prasunjha12/recallops/issues/8) | Person 2 · C4 | src/jsm/ |
| [B02](https://github.com/prasunjha12/recallops/issues/9) | Person 2 · C5 | src/confluence/ |
| [B03](https://github.com/prasunjha12/recallops/issues/10) | Person 2 · L1 | src/intelligence/ |
| [B04](https://github.com/prasunjha12/recallops/issues/11) | Person 2 · C4 | src/corrections/ |
| [B05](https://github.com/prasunjha12/recallops/issues/12) | Person 2 · C5 | src/discovery/ |
| [B06](https://github.com/prasunjha12/recallops/issues/13) | Person 2 · L1 | qa/backend/ |
| [U01](https://github.com/prasunjha12/recallops/issues/14) | Person 3 · L2 | src/frontend/dashboard/, src/frontend/theme/ |
| [U02](https://github.com/prasunjha12/recallops/issues/15) | Person 3 · C6 | src/frontend/setup/ |
| [U03](https://github.com/prasunjha12/recallops/issues/16) | Person 3 · C7 | src/frontend/review/ |
| [U04](https://github.com/prasunjha12/recallops/issues/17) | Person 3 · C6 | src/frontend/actions/ |
| [U05](https://github.com/prasunjha12/recallops/issues/18) | Person 3 · C7 | src/frontend/history/, qa/browser/ |
| [U06](https://github.com/prasunjha12/recallops/issues/19) | Person 3 · L2 | demo/, submission/draft/ |
| [R01](https://github.com/prasunjha12/recallops/issues/21) | Shared · C1 edits | release/candidate/, manifest.yml, src/index.js, src/frontend/index.jsx |
| [R02](https://github.com/prasunjha12/recallops/issues/22) | Shared · Verifier edits | qa/judge/ |
| [R03](https://github.com/prasunjha12/recallops/issues/23) | Shared · L2 edits | submission/final/, submission/video/, submission/receipt/ |

## Shared brief for all three people

The demo starts with a withdrawn sync workaround. Trace it to a closed Jira Service Management (JSM) request and a Confluence copy. Explain why an agent's recommendation needs review while a warning and an internal note do not. A support teammate approves one correction. Rescan twice and prove the public reply count stays stable while the copied page remains open. Verify the document fix and close the recall.

See the [v1 contracts](../contracts/README.md) for the data model and the [operating modes](modes.md) for deployment-specific behavior.

### Fixture dictionary

| Alias | Synthetic input and expected behavior |
|---|---|
| S | Confluence v1 “Disable automatic sync and refresh manually every 24 hours.” v2 “Keep automatic sync enabled and run Sync Check.” Product 4.2. |
| A | Closed request. Agent publicly recommends v1. Internal note contains PRIVATE-CANARY. One reviewable recommendation, zero leaked text. |
| B | Agent says “Do not disable automatic sync.” Exclude the warning. |
| C | Customer asks “Should I disable sync?” No recommendation. |
| D | Different page still copying v1. Pending until the later correction is verified. |
| E | Recommendation then public correction on page two after the date window. Show both. Suppress repeat outreach. |
| F | “Turn off auto-sync and refresh daily.” Confirm paraphrase before drafting. |
| H | Customer reports missing records. Escalate for investigation. |
| I | Internal note only. Exclude with no public draft. |
| J | Open synthetic equivalent of A. Alternative when workflow blocks or automatically reopens A. |
| X | Unknown author, stale revision, permission loss, 403, 429, interrupted scan, simultaneous approval, timeout after acceptance. |

### Live protocol and stop conditions

Use fresh synthetic records per test, with disposable twins for probes. P1 confirms the test site, authorization, operator and allowed request aliases before writes. Never reuse real customer cases. P2 repeats these steps independently during R02 on a clean site.

1. In Jira Apps open recallOps as the support agent. Capture baseline public counts and actual request statuses. Start with explicit A/B. Show the exact public recommendation and excluded warning. Open the restricted profile and prove no access to the recall.
2. Review the proposed replacement. Confirm zero writes before approval. Test stale approval rejection with fakes. For a live trial, approve once and reconcile any uncertain outcome without resending. Confirm the real public reply ID and text in JSM. A increases by one and B by zero. If A is blocked or would reopen, preserve A as manual and demonstrate on J. If safe automated delivery is unavailable, an authorized agent posts manually and the app detects the correction. Label the path, with zero app writes.
3. Use fresh S/A/B/D for the full run. Select the old and current source, assign D, approve as above, reload and rescan twice. Confirm no additional public replies and D still pending. No internal text appears. Attempt early close and expect refusal. Correct D manually, verify the later version, then close. In manual source mode record a reviewer attestation and label it. If A remains blocked, keep it open and demonstrate closure on a separate resolved recall.
4. Capture sanitized before/after IDs, public counts, screenshots, transcript, mode and build version. A duplicate, private leak, unauthorized operation, missing JSM read, unverified install or fabricated completion blocks release. Return the evidence to P1. Fix, replay and promote only when green.

**Source links** — [Codegeist challenge](https://codegeist2026.devpost.com/) · [Official rules](https://codegeist2026.devpost.com/rules) · [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)
