# B06 · Independent outreach checks

These are local QA tools. They require Node 24 and the v1 contracts. Keep them out of the Forge app. The checker makes no network calls. The sender suite supplies isolated, synthetic dependencies.

## Check observed comment histories

Use `checkCounts` for a single before/after comparison and `checkReplay` for a delivery followed by two rescans. The caller supplies the approved target, replacement and expected public comment identity independently of the sender's returned view.

| Field | Meaning |
| --- | --- |
| `requestKeys` | One to ten unique request aliases in the order wanted in the report. Include the non-recipient controls. |
| `before`, `after` | Each is an array of complete v1 `Reader.thread` result envelopes, exactly one per key. Capture every page, including later corrections. Keep internal notes as metadata only. |
| `expected` | Use `null` for zero changes, otherwise `{requestKey, evidenceId, replacement}` for one new agent reply using the fixed template. |
| `rescans` | For `checkReplay` only, two further arrays captured independently after each rescan. |

B01 formats a comment's evidence ID as `requestKey + ':' + commentId`. F03 uses the bare ID. Use the exact reader-specific identifier for the independently observed public reply. Match the raw public ID to the sender's receipt separately. Never infer that a send occurred from a success response alone.

For a new reply, the text must match the approved template exactly. To detect earlier corrections, the checker compares words in public history while ignoring case, formatting characters, spacing and punctuation. A standalone replacement or the full template within a longer comment blocks another send. Inspect any flagged history before proceeding.

For P05 and R02, compare the authorized test site's independent JSM observations with the captured thread histories. Use only approved disposable data. Keep the same aliases, timestamps and visibility in each snapshot. Keep raw tenant exports, credentials and internal bodies out of inputs and Git. For manual delivery, additionally verify zero app writer attempts. Comment counts alone cannot identify which transport was used.

```sh
node qa/backend/check-counts.mjs < sanitized-observations.json
```

The CLI accepts a single replay object on stdin. Exit 0 returns `ok: true` and a row of total and public counts per key in input order. Exit 1 returns a failure code without echoing input. The checker rejects incomplete reads, unknown visibility, unverifiable ordering, changed workflow or old records, unexpected deltas and mismatched reply proof. A duplicate, leak or uncertain result blocks automation. Investigate the affected case before proceeding.

To try the checker using B01 and synthetic data from this checkout, run the following from the repository root.

```sh
node --input-type=module -e "import { snapshots } from './checks/B06/observations.js'; console.log(JSON.stringify(await snapshots()))" | node qa/backend/check-counts.mjs
```

A starts with two comments, one public, and finishes with three, two public. B stays at one public comment. This example uses fixed observations. The named ticket check also runs two F03 scans and reads histories after each.

## Bind the accepted B04 sender in P05

In a P05 test, pass the v1 factory to the suite. Do this after B04 merges. Use the synthetic dependencies supplied to the factory. Never connect the test factory to live transports.

```js
import { expect, test } from 'vitest';
import { createSender } from '../../src/corrections/index.js';
import { runSenderConformance, scenarios } from '../../qa/backend/sender.mjs';

test('B04 conforms to the independent B06 cases', async () => {
  const reports = await runSenderConformance(createSender);
  expect(reports.map(report => report.scenario)).toEqual(scenarios);
  expect(reports.every(report => report.ok)).toBe(true);
});
```

The suite creates a fresh F03 world per scenario and injects B03's classifier. Only the scripted test double uses the extra scenario argument. The factory under test must use the v1 dependencies. Scenarios cover one approved reply, two concurrent tabs, an excluded warning, stale draft/revision/evidence, access loss before or after reservation, a later correction, source drift or denial, manual mode and a lost acknowledgement after acceptance.

Manual approval alone leaves the finding unresolved. A `corrected` finding must reference the original advice and the actual later public reply. The suite checks both returned and stored views, including any delivery events. After a timeout, a stale command must leave the outcome uncertain unless the observed history supports reconciliation.

A failure throws a case name and a sanitized code. For diagnosis, `runSenderCase(name, createSender)` returns the case result and writer attempt count. The timeout case replays the stale approval command to detect a blind resend. The suite never retries the writer itself. Passing the scripted checks establishes the behavior of the auditor only. Repeat with the actual B04 factory, then check authorized site observations separately.
