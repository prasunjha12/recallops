# recallOps

When a workaround becomes unsafe, updating the original Confluence page leaves old advice in closed Jira Service Management requests and copied pages. recallOps is a Codegeist 2026 project to help support teams find those copies, review the evidence and track corrections.

## Try recallOps in Jira

[Watch the recallOps demo on YouTube](https://youtu.be/OkuFp5O85KI) · [Install recallOps on an Atlassian Cloud test site](https://tinyurl.com/recallops-codegeist) · [Follow the judge guide](submission/final/judge-guide.md) · [Check release status](docs/status.md)

Open **Jira → Apps → recallOps** as a Jira Service Management agent. Compare two Confluence page versions or enter the old and new instructions manually. The standard installation treats your own public replies as agent advice and leaves posting to you.

For example, “Disable automatic sync” and “Do not disable automatic sync” mention the same setting. The review queue shows the first as a recommendation and excludes the warning. Inspect the original reply before approving a correction.

## Run the local fixture preview

With Git, Node.js 24 and npm installed, run the following in a new directory.

```sh
git clone https://github.com/prasunjha12/recallops.git
cd recallops
npm ci
npm run preview:fixtures
```

Open [the dashboard](http://127.0.0.1:4173/dashboard). In **Review**, click **Read latest**. The shared fixture contains three findings. Switch the scenario to **Denied** and read again. The response should say **DENIED** and the writer count should stay at zero. **Reset** clears the counters.

The preview needs no site credentials. Stop it with Ctrl+C before running browser tests.

## How the recall works

The [synthetic workflow tests](checks/F03/check.test.mjs) cover the core decisions. The following steps describe the native Jira app on main.

1. In **Setup**, compare the guidance. Discover candidates or enter IDs directly. Review up to 10 requests in one project and 5 copies in one space. Discovery may be incomplete.
2. Start the recall. In **History**, start the scan and keep the screen open. Coverage applies only to selected records.
3. Review the evidence and assign any stale copy to its editor.
4. Approve the text, check recipients and existing replies, then post once in Jira. Use **Check for a public reply** to reconcile the finding. Separately configured sites can offer **Approve and send** for eligible requests.
5. Keep the recall open until the copied page has a verified correction and coverage is complete.

Internal note bodies must stay out of views, storage, logs and drafts. A public comment ID proves posting only. The [live verification plan](docs/shared-repo.md#live-protocol-and-stop-conditions) requires separate evidence in Jira and Confluence.

## Development

| Command | Purpose |
|---|---|
| `npm run preview:fixtures` | Start Vite on loopback with mock UI Kit and shared fakes |
| `npm run typecheck` | Check JavaScript and JSDoc with TypeScript |
| `npm test` or `npm run test:all` | Run Node tests and Vitest |
| `npm run build` | Compile the two Forge entries and check production imports |
| `npm run test:ui` | Start the preview, run Chromium checks and stop the server |
| `npm run lint` | Run the configured ESLint checks |

Install Chromium with `npx playwright install chromium` before the first browser run. See the [development guide](docs/development.md) for individual tests, Forge validation and troubleshooting.

## Where to work

| Path | Responsibility |
|---|---|
| [src/frontend](src/frontend/) | Native React 18 and Forge UI Kit entry |
| [src/index.js](src/index.js) and [resolvers](src/resolvers/) | Forge handler and server-side permission boundary |
| [contracts](contracts/README.md) | Frozen v1 data, client, adapter and view interfaces |
| [tools/base](tools/base/) | Preview, UI Kit mocks and build checks |
| [fixtures](fixtures/README.md) and [tools/fakes](tools/fakes/) | Synthetic data and isolated in-memory services |
| [checks](checks/) and [evidence](evidence/) | Ticket tests and sanitized replay records |

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) · [Ownership](docs/ownership.md) · [Team plan](docs/shared-repo.md)
