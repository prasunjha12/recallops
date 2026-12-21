# recallOps

Start with [README](README.md), [contributing](CONTRIBUTING.md), [status](docs/status.md), the assigned issue and comments, the [shared plan](docs/shared-repo.md), your teammate guide, [ownership](docs/ownership.md) and the [v1 contracts](contracts/README.md).

## Work on one ticket

- Use a separate checkout and the assigned branch from the accepted base. Respect a pinned dispatch SHA. Record the base before editing.
- Change only owned paths, including your ticket's checks and evidence. Person 1 coordinates shared files, dependencies and merges. Report contract gaps with a failing example and proposed typed change through F01.
- Use Node.js 24 locally, JavaScript and JSDoc. Preserve the registered Forge app, deployed `nodejs26.x` runtime and native Jira global page.
- UI lives in `src/frontend`, handlers in `src/resolvers`. Keep `src/index.js` as the handler entry. Use the [fixture guide](fixtures/README.md) to inject `createFakes({ scenario, context })` from `tools/fakes/index.mjs`. Keep mocks, examples and probes out of production.

## Protect customers

Validate permissions in resolvers using trusted installation and actor context. Never trust browser identity or role claims. Require human approval of the exact message and recipients for any customer-facing correction. Never automatically retry an uncertain send.

Never commit credentials, log customer data or retain internal note bodies. Work on fixtures until Person 1 confirms live modes. Leave registration, deployment, installation and live operations to the explicitly authorized operator.

## Before a PR

Run the ticket check and the [validation sequence](docs/development.md#validation) from the repository root.

```sh
npm run typecheck
npm run test:all
npm run build
npm run test:ui
npm run lint
ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint
git diff --check
```

Report failed or unavailable checks honestly. Keep sanitized evidence separate for fixture and live results. Follow the [attribution rules](CONTRIBUTING.md#ai-attribution) and open a scoped PR to `main` for review.
