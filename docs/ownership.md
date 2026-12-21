# recallOps v1 ownership

Each row owns the listed paths plus `checks/<ID>/` and `evidence/<ID>/`.
A trailing slash includes descendants. Root configs mean `vite.config.*`,
`vitest.config.*` and `playwright.config.*` at repository root.
The three shared files change in order **F02 → P01 → P05 → R01**.
Wait for the preceding merge and use a new branch from the accepted SHA.

Each teammate reviews their own tickets. All three review R01–R03 together.
Only the indicated editor writes each shared result. Person 1 coordinates
merges and routes any contract change through F01. Pause affected consumers,
update fakes first, then replay their checks against the new SHA.

|Ticket|Owner|Exclusive paths|
|---|---|---|
| F01 | Person 1 · C1 | contracts/, docs/ownership.md |
| F02 | Person 1 · C2 | manifest.yml, package.json, package-lock.json, .gitignore, .env.example, root Vite/Vitest/Playwright configs, index.html, src/index.js, src/frontend/index.jsx, tools/base/ |
| F03 | Person 1 · C3 | fixtures/, tools/fakes/ |
| P01 | Person 1 · C1 | tools/probes/, docs/modes.md, manifest.yml, src/index.js, src/frontend/index.jsx |
| P02 | Person 1 · C2 | src/resolvers/ |
| P03 | Person 1 · C3 | src/storage/ |
| P04 | Person 1 · C2 | src/orchestration/ |
| P05 | Person 1 · C1 | src/index.js, src/frontend/index.jsx, manifest.yml, qa/integration/ |
| B01 | Person 2 · C4 | src/jsm/ |
| B02 | Person 2 · C5 | src/confluence/ |
| B03 | Person 2 · L1 | src/intelligence/ |
| B04 | Person 2 · C4 | src/corrections/ |
| B05 | Person 2 · C5 | src/discovery/ |
| B06 | Person 2 · L1 | qa/backend/ |
| U01 | Person 3 · L2 | src/frontend/dashboard/, src/frontend/theme/ |
| U02 | Person 3 · C6 | src/frontend/setup/ |
| U03 | Person 3 · C7 | src/frontend/review/ |
| U04 | Person 3 · C6 | src/frontend/actions/ |
| U05 | Person 3 · C7 | src/frontend/history/, qa/browser/ |
| U06 | Person 3 · L2 | demo/, submission/draft/ |
| R01 | Shared · C1 edits | release/candidate/, manifest.yml, src/index.js, src/frontend/index.jsx |
| R02 | Shared · Verifier edits | qa/judge/ |
| R03 | Shared · L2 edits | submission/final/, submission/video/, submission/receipt/ |

## Review entry points

The [v1 inventory](../contracts/README.md) defines all exported names, types,
transitions and adapter errors. The [shared brief](shared-repo.md) supplies
the merge gates and synthetic scenarios. Run `node --test checks/F01/check.test.mjs`
to compare all 23 rows to that brief and detect unsequenced path overlaps.
