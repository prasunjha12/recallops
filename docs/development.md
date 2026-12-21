# Developing recallOps

## Local setup

Start in the root of an [isolated checkout](../CONTRIBUTING.md#start-a-ticket). Use Node.js 24 and npm. The first command assumes nvm and Node 24 are installed.

```sh
nvm use 24
node --version
npm ci
npx playwright install chromium
npm run preview:fixtures
```

The server binds to [127.0.0.1:4173](http://127.0.0.1:4173/). The preview uses [shared fakes](../fixtures/README.md) and runs without Forge login. Leave every field in [.env.example](../.env.example) blank. The site, project, page, request and run fields are for the authorized operator only. Keep local values in ignored files and credentials out of the repository.

## Inspect a scenario

Open [Review with the seeded recall](http://127.0.0.1:4173/review?scenario=review). **Read latest** calls `Client.get`. Inspect the result and the counters on the right. Navigating between routes keeps the current session. Changing the scenario starts a new session. **Reset** restores the selected seed, clock, selection and counters.

| Select | Exercise |
|---|---|
| `empty`, `review`, `verified` | No recall, a draft with outstanding work, or a recall ready to close |
| `paging`, `stale` | Interrupted scan or outdated displayed revision |
| `denied`, `rate-limit` | Access loss or a throttled reader |
| `blocked`, `uncertain`, `manual` | Blocked posting, lost acknowledgment or manual handling |

Some scenarios require invoking a specific method. For example, a rate limit affects Reader calls. A successful read of stored state alone cannot exercise that failure. Use the [fixture examples](../fixtures/README.md#selection) and [F03 tests](../checks/F03/check.test.mjs) for the full behavior.

### Try the client directly

From the repository root, this read-only example runs without the browser.

```sh
node --input-type=module <<'JS'
import { createFakes } from './tools/fakes/index.mjs';
const context = { installationId: 'local', actorId: 'reviewer' };
const preview = createFakes({ scenario: 'review', context });
const result = await preview.client.get({ latest: true });
if (!result.ok) throw new Error(result.error.code);
console.log(result.data?.counts, preview.calls['Client.get']);
preview.reset();
JS
```

Each of the 19 counters measures attempted calls, including errors. An approval can invoke several ports. Compare public thread counts separately to verify accepted replies.

## Add a feature in its assigned ticket

The [loader](../tools/base/features.jsx) discovers named exports from `src/frontend/<route>/index.jsx`. Use the lowercase route without the leading slash as the directory name.

| Route | Export |
|---|---|
| `/dashboard` | `Dashboard` |
| `/setup` | `Setup` |
| `/review` | `Review` |
| `/actions` | `Actions` |
| `/history` | `History` |
| `/journey` | The preview shell composes all five |

Use [ViewProps and test IDs](../contracts/ui.mjs). Accept the injected client and nullable view. Send updated snapshots through `onChange` and finding IDs through `onSelect`. Selection alone must never write. Use the UI Kit imports intended for Jira. Vite supplies local mocks. Keep fake imports out of feature code.

## Validation

Stop any manual preview first. Run the individual checks to isolate a ticket failure.

```sh
node --test checks/F01/check.test.mjs
node --test checks/F02/check.test.mjs
node --test checks/F03/check.test.mjs
npx vitest run
```

For a full replay, run the following. The aggregate suite repeats the Node and Vitest checks. Count each test once.

```sh
npm run typecheck
npm run test:all
npm run build
npm run test:ui
npm run lint
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git diff --check
```

Playwright starts and stops its own server. Inspect screenshots under `test-results/`. The local build writes `dist/frontend.mjs`, `dist/resolver.cjs` and `dist/build-id.txt`. See [architecture](architecture.md) for what these checks cover.

### Troubleshooting

- **Port 4173 occupied** — Stop your other preview. Playwright refuses to reuse an existing server.
- **Missing Chromium** — Run `npx playwright install chromium` under the same account as the tests.
- **Placeholder on a route** — Check the directory, capitalization and named export. Missing siblings are expected during parallel work.
- **Forge lint unavailable** — Follow [Forge setup](https://developer.atlassian.com/platform/forge/set-up-forge/) and request contributor access to recallOps in the Codegeist 2026 Developer Space. Sign in locally with `forge login` if needed. [Forge lint](https://developer.atlassian.com/platform/forge/cli-reference/lint/) requires network access for full validation. Record any failure separately. Do not register a replacement app.
