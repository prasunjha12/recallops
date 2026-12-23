# Replay the recall journey

Use Node 24, the locked dependencies and Playwright Chromium. Run from the repository root with port 4173 free.

```sh
npx playwright test checks/U05/flow.spec.js --project=chromium --trace=on
```

The spec uses the U04 actions screen. The [mock actions](mock-actions.jsx) remain available for isolated fixture checks. The separate [Playwright host](host.jsx) mounts U01, U02, U03 and U05 with that slot and the local UI Kit boundary. A per-test F03 service stays in the test process. A browser reload discards React state and retrieves the saved recall through `Client.get`. The standard preview is also tested directly at `/history`.

## P05 integration

Use the following in a Playwright spec with the repository's local Vite configuration. Calling the runner without options requires U04. It never substitutes the mock on a missing or broken U04 import.

```js
import { test } from '@playwright/test';
import { runJourney } from '../../qa/browser/journey.mjs';

test('integrated UI with U04 and v1 services', async ({ page }) => {
  await runJourney(page);
});
```

The runner creates a new synthetic S/A/B/D recall. It interrupts a scan, reloads, replays a cursor after a lost response, reviews the warning and the exact public reply, approves once, rescans twice and reloads after each run. It compares public and total thread counts independently of the returned view. D remains pending until the fake clock advances to the updated page. Verification then enables explicit closure. The final reload must show one posted event, one close event and no mutation controls.

For each run, use a fresh Playwright page. The optional `capture(name)` callback saves each checkpoint. The optional `activate(locator)` callback replaces clicks for keyboard navigation. The tests use CSS zoom at 200% and check visible keyboard focus. Browser field values come from synthetic setup data.

## Recover a saved scan

When P04 returns a cursor, History reads the run ID from the latest scan event's `externalId`. After a full page reload, choose **Resume scan** to continue with the saved revision and cursor. The ID is read-only. If a target could not be read, finish the remaining steps and rescan to clear the gap.

Run `npx playwright test checks/U05/flow.spec.js --project=chromium -g "hard reload resumes"` to replay both interruptions. The tests use F03 with P04's scan event format. They drop the first response or return a 429 after saving progress, then reload without typing an ID. Resuming continues from the saved cursor, processes remaining targets sequentially and sends no replies. Leaving History stops further requests. An in-flight step can still finish.

## Manual preview

Run `npm run preview:fixtures` and open [History](http://127.0.0.1:4173/history?scenario=paging). The built-in F03 paging scenario omits the scan event's run ID, so it exercises manual recovery. Enter the [fixture run ID](../../fixtures/README.md#selection) `run-1`, choose **Resume scan**, then **Reload history**. A stale ID requires a reload.

Switch to **Verified** to close explicitly, then reload history. **Denied** requires a read to show the access error. **Rate limit** throttles reads on rescan. The ordinary preview resets its in-memory world on a browser refresh. Use the automated runner above for durable fixture state across page reloads.

All checks use synthetic data. Keep the runner disconnected from live transports. P05 must verify native Jira, site permissions, storage and delivery separately.
