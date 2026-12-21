# F03 synthetic fixtures · v1

Use only in checks and local previews. No network, tenant, Forge app or installed packages are needed.
From the repository root on Node 24, run `node --test --test-isolation=none checks/F03/check.test.mjs`.

```js
import { createFakes } from './tools/fakes/index.mjs';
import { source, scope, keys, copyFixedAt } from './fixtures/v1.mjs';

const context = { installationId: 'installation-1', actorId: 'reviewer' };
const p = createFakes({ scenario: 'empty', context });
const selection = scope(['A', 'B', 'D']);
const started = await p.client.start({ clientId: 'demo', source: source(), scope: selection });
if (!started.ok) throw new Error(started.error.code);
const { id, revision } = started.data.recall;
const result = await p.client.scan({ recallId: id, revision, runId: 'first' });
if (!result.ok) throw new Error(result.error.code);
const history = await p.services.reader.thread({ context, scope: selection, requestKey: keys.A });
p.setTime(copyFixedAt); // D v2 is now available for a verify decision.
p.reset();
```

Each call to `createFakes` creates an isolated in-memory world. Inject its client into any feature.
Read `p.view` for a detached snapshot, and refresh via `client.get({ latest: true })` after mutations.
Use the current recall revision, finding ID, evidence revision and draft ID for approvals.
The injected reader, store, auth and synchronous matcher live under `p.services`.
Separate `p.writer`, `p.sender` and `p.scanner` implement the other v1 ports.
Every attempted call counts once, including failures. Read `p.calls['Writer.publicReply']` for attempts
and inspect the reader's public evidence separately to count accepted replies. Reset restores the clock,
claims, IDs, history, cursors and all counters. Captured methods continue to work across resets.

Resume a partial scan with its original run ID and cursor. This clears the interruption marker
and keeps earlier read failures visible. A new run ID starts a fresh scan after the last batch.
Any competing commit on the same recall invalidates unsent approvals. Reload before approving
again. Accepted replies keep their reservation even if the acknowledgment was lost. Assigning
or escalating a blocked delivery records the action and keeps the blocker visible.

## Selection

S is the pinned source for 4.2. The default scope selects A (closed advice), B (warning) and D
(stale copy). Pass other aliases to `scope` for C (question), E (later correction), F (confirm
paraphrase), H (harm), I (internal only), J (open advice) and X (unknown author).
The `keys` map translates request aliases to synthetic keys. `threads()` returns detached redacted
comment pages. E's second page falls after the exposure interval. Reader.thread drains all pages
per invocation. Reader.requests returns two IDs per page. Use its nextCursor as the next cursor.

| Scenario | Initial state and control |
|---|---|
| empty | No recall. Start and scan a custom selection. |
| review | S/A/B/D ready for review. Use the F01 approval example for A. Race two approvals on the same instance for double click. |
| paging | Interrupted A/E/D. Resume runId `run-1` at the returned nextCursor. New multi-target runs interrupt after one target. |
| denied | Simulated 403. For permission loss, set time before `epoch`, load the view and return to `epoch`. |
| stale | Displayed revision 2 trails stored revision 3. Reload before acting. |
| rate-limit | Simulated 429 on reads. Advance to `retryAt` before retrying. |
| blocked | A rejects posting and stays open for follow-up. Start another recall with J to simulate an open request. |
| uncertain | Accepted reply with lost acknowledgment. Reload, then scan under a new runId to reconcile. Never resend. |
| manual | Attested source, no page reads or app sends through the client. |
| verified | A posted, B excluded and D verified. Ready for close. |

Use UTC strings with `setTime`. The constants `epoch`, `retryAt` and `copyFixedAt` are exported
from `fixtures/v1.mjs`. These are normalized synthetic examples with exact text matching.
They do not model production authorization, real storage durability or live transport behavior.
