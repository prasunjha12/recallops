# Human-approved delivery

Synthetic integration only · 23 December 2026 IST · [P05](https://github.com/prasunjha12/recallops/issues/20)

Branch `codex/automatic-delivery` started at `6f60a1336d9d2bf9fccec2e0663891815bc54ac3`. The draft PR identifies the tested commit. This evidence leaves the [manual live decision](../../docs/modes.md) unchanged.

## Operator handoff

Unconfigured installations stay on the standard manual profile. The existing backend-only `RECALLOPS_P05_CONFIG` still requires the matching installation ID, confirmed permissions, durable claims and modes, plus reviewed page/version metadata for page sources. Attested manual sources always use manual posting.

For a reviewed installation, the authorized operator may list specific project keys in the optional `reporterOnlyProjects` array. This attests that the project's sharing, organization access, watchers, notification rules and automation cannot add customer recipients beyond the reporter when the participant list is empty. Leave a project out unless this holds for every eligible request. Reassess after configuration changes. A legacy `reply` record, when present, limits delivery to that exact unexpired approval instead. Both paths require a fresh in-app preview and an explicit human click.

- Keep `manual` until the [P01 controls](../../tools/probes/README.md) pass. The app saves approval of the current draft and shows instructions for posting and checking public history.
- Use `open-only` only for verified open workflows. Closed requests retain manual follow-up.
- Use `approved` only where the operator has verified both open and closed workflows permit a public comment without reopening or other unsafe automation. The app never requests a transition.
- The reviewer needs current agent access, full participant visibility and Add Comments on that issue. The [Jira permission check](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-permissions/#api-rest-api-3-mypermissions-get) and [JSM participant and comment endpoints](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/) use scopes already in the manifest.

## Approval and limits

The native bridge wraps `get` with the v1 approval identifiers and displayed mode. The server authorizes the stored recall, finds the request and exact draft, and reads the reporter, workflow, issue permission and complete participant list as the reviewer. Missing proof or any additional participant prevents app delivery. Ineligible requests offer text approval only. Check recipients, source, workflow and prior public replies in Jira before posting manually.

The server creates a random preview ID with a five-minute lifetime. The corresponding create-only KVS value contains a digest of the exact selection and an expiry. The server checks the deadline independently of [asynchronous KVS expiry](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/#time-to-live-ttl). The browser supplies the ID on **Approve and send**. It supplies no message, actor or recipient. Preview alone cannot reserve or send a reply.

The existing Sender reserves by installation, withdrawal and request. The delivery guard checks the audience before and after reservation, compares the current pin, thread and stored revision, then rechecks access and the audience at the writer. Jira reads and the public POST are separate calls. A concurrent external change after the last read cannot be ruled out. The endpoints cannot independently enumerate all site-specific notification rules. Native latency and live workflow behavior remain unverified.

A confirmed public ID appears in persistent history. It proves posting only. A lost acknowledgment or contradictory receipt requires reconciliation. Never send or paste another copy while an outcome is uncertain. The durable reservation outlives the preview.

## Targeted fixture replay

Run from the checkout root on Node 24 with matching dependencies and local Chromium. The P05 browser integration uses a loopback page, a mocked bridge and synthetic Jira, Confluence and KVS transports.

```sh
node node_modules/vitest/vitest.mjs run checks/P05/delivery.test.js
node node_modules/vitest/vitest.mjs run checks/P05/check.test.js checks/B01/check.test.js checks/B04/check.test.js -t 'Writer.publicReply|one approved reply|unknown and refused outcomes|delivery modes|changes after the reservation|approval|approv|open-only|reservation|acknowledgment|POST|final journal|S/A/B/D|B06 independently|measure permission reuse'
node --test --test-name-pattern='manual|unconfigured' checks/R01/check.test.mjs checks/U04/rules.test.mjs
node node_modules/@playwright/test/cli.js test checks/P05/flow.spec.mjs --project=chromium
```

All four commands exited 0 on Node 24.24.0. The 22 delivery tests, 65 selected resolver, Sender and writer tests, four manual checks and three Chromium integrations passed. The browser checks made 66 assertions. Two distinct previews raced to one claim and one simulated reply. Reload and two rescans retained the receipt. An ambiguous response remained reserved across another recall. Closed open-only requests and incomplete participant reads produced zero app posts.

No live tests, customer messages, installation, deployment, operator setting changes or full validation suite were performed.
