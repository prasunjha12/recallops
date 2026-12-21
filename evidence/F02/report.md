# F02 · Forge shell and fixture preview

**PASS for fixtures** · Person 1 / C2 · [Issue #2](https://github.com/prasunjha12/recallops/issues/2) · 22 Dec 2026 IST

| Reference | Value |
|---|---|
| Approved base | `c6f89062d4ca6ea2b51408c5995f7c92695459aa` |
| Resumed checkpoint | `2c7898c3b63b85f58de383246bede795675dfd10` |
| Tested implementation | [0a4e1ddc84c1ca37780f5688acd4807f608577ad](https://github.com/prasunjha12/recallops/commit/0a4e1ddc84c1ca37780f5688acd4807f608577ad) |
| Artifacts | [Branch comparison](https://github.com/prasunjha12/recallops/compare/main...p1/f02) · [sanitized command output and SHA-256 checksums](verification.txt) |
| Contract and mode | F01 v1, fixtures only, temporary local stubs |
| Build ID | `edef4f44a327c3ff3fdee57aa9ec3405c45822645a86727a65cd57329931481d` |

The evidence commit adds this report, the transcript and three PNGs. Run `git log -1 --format=%H -- evidence/F02/report.md` for its SHA. The [checkpoint](handoff.md) describes the earlier environment. Its network, browser and Forge lint blockers were resolved locally.

## Verification

The working checkout and a second clone of the committed branch with no existing dependencies passed all commands below. The clean replay finished at 00:19 IST, before the original 01:07 cutoff. The frontend, resolver and three screenshots were byte-identical across runs.

| Command | Exit in both | Expected and observed |
|---|---|---|
| `npm ci` | 0 | Lockfile accepted, 526 packages installed, npm reported zero vulnerabilities |
| `npx playwright install chromium` | 0 | Chromium 161.0.8219.4 available |
| `node --test checks/F01/check.test.mjs` | 0 | 9 tests, 351 assertions |
| `node --test checks/F02/check.test.mjs` | 0 | 8 tests, 177 assertions including negative controls |
| `npm run typecheck` | 0 | Strict JavaScript and JSDoc checks passed |
| `npm run test:all` | 0 | Same 17 Node tests plus 3 Vitest tests with 9 enforced assertions |
| `npm run build` | 0 | Both native entries compiled and passed dependency checks |
| `npm run test:ui` | 0 | 3 Chromium tests, 121 successful Playwright assertions, server managed by Playwright |
| `npm run lint` | 0 | ESLint passed |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` | 0 | No issues found |
| `git diff --check` | 0 | No whitespace errors |

**Total per replay** is 23 distinct tests and 658 assertions, excluding duplicate standalone runs. Vitest enforces 5, 3 and 1 assertions with `expect.assertions`. The Playwright reporter counts successful expect steps.

### Browser evidence

- [Dashboard](dashboard.png) shows the root heading, Review scenario and all 19 counters at zero. Direct navigation checked `/dashboard`, `/setup`, `/review`, `/actions`, `/history` and `/journey`.
- [Journey](journey.png) shows all five missing feature slots. Vitest separately rendered a named Review export without loading a broken sibling. A default-only export was rejected.
- [Denied read](denied.png) shows DENIED with one Client.get and zero Writer.publicReply calls. The browser exercised all ten selector values, history navigation, manual mode, rate limiting and reset. All 19 counters returned to zero.
- Across the three browser tests in the clean replay there were 8 informational and 16 debug messages, zero console errors or warnings, zero page exceptions, zero intercepted external requests and zero console canary matches. Only counts were retained. The terminal color warning came from Node.

## Scope and integration

- The sole app ID is `ari:cloud:ecosystem::app/05071810-c3c6-4686-8660-b65d23368cc3`. The manifest matches the approved base byte for byte. A read-only authenticated `forge environments list --json` returned a nonempty list for this registration. No environment details were saved. The approved manifest was the identity reference available to C2. No separate operator ledger was provided.
- The Jira global page, native UI Kit, resolver, app ID and deployed `nodejs26.x` runtime remain intact. The production heading now reads recallOps. The existing greeting call validates its response. Build checks inspect resolved local inputs and reject development imports, unexpected external dependencies and preview markers. The local build leaves npm packages to Forge. Its ID hashes the manifest, lockfile and both compiled outputs.
- Node 24.24.0, npm 11.21.3 and Forge CLI 16.2.0 were used. Bridge 7.5.1-next.6 and Forge React 12.6.2-next.1 are locked. React and React DOM resolve to 18.3.1. The two scoped React peer overrides retain one React version for older peers. The scoped Atlaskit ProseMirror View override pins 1.42.3. `npm ls --all` passed. The transcript lists all direct versions including Playwright 1.66.1, Vite 8.4.5, Vitest 5.1.2 and esbuild 0.28.2.
- npm warned about deprecated ESLint 8 dependencies and missing allowScripts entries for esbuild and iframe-resizer. Playwright used its Ubuntu 24.04 fallback on this Linux host. These warnings did not prevent compilation or browser execution.
- The preview resolves the named `createFakes` export from `tools/fakes/index.mjs` when present. The local fallback varies F01 examples, returns controlled failures and blocks writes. No F03 branch was read. Shared fake semantics, later features and native Jira rendering still require their respective integration checks. No live writes, Forge registration, app installation or deployment occurred. No contract change requested.
- Person 1 takes back the shared root files after merge. The original resolver still logs its request in the starter code outside F02 ownership. Review that logging before any customer use.

### Files against the approved base

All 29 paths are within F02 ownership. The manifest, `src/index.js`, `src/resolvers/` and `contracts/` have no diff.

| Area | Changed files |
|---|---|
| Root | `.env.example`, `.gitignore`, `package.json`, `package-lock.json`, `index.html`, `vite.config.mjs`, `vitest.config.mjs`, `playwright.config.mjs` |
| Native UI | `src/frontend/index.jsx` |
| `tools/base/` | `bridge.mjs`, `build.mjs`, `features.jsx`, `preview.css`, `preview.jsx`, `production.mjs`, `session.mjs`, `stub.mjs`, `tsconfig.json`, `ui-kit.jsx` |
| `checks/F02/` | `assertions.mjs`, `check.test.mjs`, `preview.spec.mjs`, `slots.test.js` |
| `evidence/F02/` | `handoff.md`, `report.md`, `verification.txt`, `dashboard.png`, `denied.png`, `journey.png` |

## Independent replay

Use a new directory, Node 24 and an already authenticated Forge CLI with contributor access. Leave operator fields blank. Keep port 4173 free for Playwright.

```sh
git clone --single-branch --branch p1/f02 https://github.com/prasunjha12/recallops.git recallops-f02-replay
cd recallops-f02-replay
nvm use 24
git rev-parse HEAD
npm ci
npx playwright install chromium
node --test checks/F01/check.test.mjs
node --test checks/F02/check.test.mjs
npm run typecheck
npm run test:all
npm run build
npm run test:ui
npm run lint
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git diff --check
git diff --check c6f89062d4ca6ea2b51408c5995f7c92695459aa...HEAD
git diff --name-only c6f89062d4ca6ea2b51408c5995f7c92695459aa...HEAD
git status --short
npm run preview:fixtures
```

The last command is a long-running server. Open [the preview](http://127.0.0.1:4173/), choose Denied on Review, click Read latest and then Reset. Check the counter and response against the screenshots above. Stop the server before rerunning Playwright. Regenerated PNGs are under `test-results/` and the local build ID is in `dist/build-id.txt`.
