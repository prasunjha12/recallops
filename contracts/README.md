# recallOps interface inventory · v1

Use the accepted F01 commit as the version pin. Run `node --test checks/F01/check.test.mjs` on Node 24 from the repository root. No packages, environment variables or tenant access are needed. See [ownership](../docs/ownership.md) for the write and review boundaries.

## Wire format

All calls take **one object**. IDs are opaque, nonblank strings. Use UTC ISO timestamps ending in Z, optional millisecond precision, and half-open intervals [from,to). Revisions and versions are positive safe integers. Omit absent keys. Unknown keys fail validation, including inside nested objects.

[client.mjs](client.mjs) exports `methods`, `isMethod`, `isClient`, `inputs`, `results`, `validateCommand`, `isCode`, `isFailure` and `resultOf`. Import JSDoc types `Client`, `Method`, `Input<M>`, `Output<M>`, `Code`, `Failure`, `Result<T>` from the same file. The seven method names below are also the resolver keys. Each returns a Promise of `{ok:true,data:T}` or `{ok:false,error:{code,retryAfter?}}`. Delays are nonnegative integer seconds. Never send stack traces, raw errors or extra payloads.

| Method | Input fields | Success data |
|---|---|---|
| source | pageId, oldVersion | Source |
| start | clientId, source, scope | View |
| get | recallId **or** latest=true | View or null when empty |
| scan | recallId, revision, runId, cursor? | View |
| decide | recallId, findingId, revision, evidenceRevision, action, reason, assignee only for assign | View |
| approve | recallId, findingId, revision, evidenceRevision, draftId | View |
| close | recallId, revision | Closed View |

[examples.mjs](examples.mjs) exports `examples` with one typed input per method and `review` with A ready and D pending. Each example targets its own snapshot. The close example intentionally fails against review. Never import these examples into production.

```js
import { inputs, results, validateCommand } from './contracts/client.mjs';
import { examples, review } from './contracts/examples.mjs';

inputs.start(examples.start);                              // true
validateCommand('approve', examples.approve, review).ok;    // true
validateCommand('close', examples.close, review).ok;        // false

/** @param {import('./contracts/client.mjs').Client} client */
async function latest(client) {
  const result = await client.get({ latest: true });
  if (!results.get(result)) throw new Error('Invalid response');
  return result;
}
```

Validate the raw payload before extracting properties. Resolve identity and installation from trusted server context. Check current project role, creator, scope membership and access to every relevant target before exposing data or mutating. Recheck permissions on reload and immediately before posting. A positive `validateCommand(method,input,current)` returns the checked input. It checks snapshot preconditions only. Authorization, history reads, deduplication and writes belong to the adapters. Never accept a client-supplied snapshot.

| Error | Required behavior |
|---|---|
| INVALID | Reject malformed input without side effects |
| DENIED | Fail closed on wrong installation, ownership, role, membership or access. Withhold inaccessible data |
| STALE | Reload after revision, evidence, source or draft drift. Require a fresh decision |
| PARTIAL | Keep gaps open on incomplete reads or unsupported content |
| BUSY | Existing reservation or concurrent work. Refresh before further action |
| BLOCKED | Illegal transition, unavailable integration or unsafe workflow. Retain manual follow-up |
| UNCERTAIN | Preserve the claim and reconcile against history. Never replay a possible send |
| RETRY | Respect retryAfter on safe reads. Never automatically retry a POST |

## Data and transitions

[model.mjs](model.mjs) exports matching JSDoc types and `is<Type>` guards for Source, Scope, Recall, Evidence, Classification, Finding, Event, Counts, View, Label, State and Action. It also exports `isDecision` (actions without an assignee), `isPermalink`, `validSelection`, `tally`, `resolved` and `correctionText`. [schema.mjs](schema.mjs) is internal. Use the DTO guards instead of re-creating schemas.

- Pin both page versions with oldVersion < currentVersion. Exclude the source page from copies. Manual mode omits page pins and space, requires empty pageIds and records reviewer attestation in history. It makes zero wiki calls. Revalidate user-supplied page text against the selected versions on the server.
- Scope covers one project, at most 10 request keys and 5 copy IDs in one space. Deduplicate across pages. Explicit keys are the default. A cap, unread page, denied target or interrupted run leaves incomplete coverage. Check dates on exposure, then read through later corrections even outside the interval.
- Evidence IDs are unique within the View. Use the request key or page ID as targetId. Keep public comment or authorized page excerpts only. For internal or unknown visibility keep metadata only. Drop private bodies before persistence, logging, classification, drafting or display. Reasons and gaps contain sanitized codes, never pasted messages.
- Use verified agent provenance or verified self-authorship. A public agent recommendation can become ready. Unknown authors and ambiguous matches stay pending. Warnings, questions, unrelated material and internal-only cases are excluded. Harm is escalated. A later verified public correction marks corrected. Keep both evidence references. Repeated advice requires fresh review.
- `tally(findings)` groups ready, assigned, escalated and pending as pending, and uncertain and blocked as blocked. Remaining states have individual counts. Use `isView` before trusting any snapshot. Counts, event revisions, target references and draft content must agree.

| From | Command or event | Allowed result |
|---|---|---|
| Empty | start | Open, pending coverage, revision 1. Replay the same installation, owner and clientId without a duplicate |
| Open | scan | Bounded progress, complete or partial. Resume by runId and cursor. Replaying a completed step never adds effects |
| Pending, ready, assigned, escalated, blocked | assign or escalate | Assigned with an owner or escalated for review. Preserve outstanding blockers |
| Unresolved paraphrase with verified public agent evidence | confirm | Reclassify as recommendation and prepare a fresh draft after checks |
| Reviewable non-copy, except blocked or uncertain | exclude | Excluded with reason. Never hide a delivery uncertainty or unresolved copy |
| Open copy | verify | Read D again. Require a newer version with replacement and without obsolete advice. Retain both version references. Otherwise keep open |
| Ready recommendation | approve | One target and one matching draft. Posted requires a public ID. Blocked stays open. Unknown outcome becomes uncertain |
| Uncertain | Reconcile by ID or full history | Posted or corrected on proof, otherwise still uncertain |
| Open | close | Closed only when `resolved(view)` holds for a valid View. Require complete coverage, no gap or cursor and only posted, corrected, excluded or verified findings |
| Closed | get | Read only. Reject all mutations |

Increment the recall revision on each successful commit. Increment evidenceRevision on changed evidence and invalidate affected drafts. Preserve local decisions and send history on rescan. Reevaluate new evidence before preserving terminal status. A posted reply proves posting only. No automatic approval, bulk send or ticket reopening.

## Server ports

[ports.mjs](ports.mjs) exports `ports[name].input`, `.result` and `.errors` for each method below. Import `PortName`, `Args<K>`, `Reply<K>`, `PortError<K>`, `Call<K>`, `Context`, `Reader`, `Writer`, `Store`, `Auth`, `Matcher`, `Scanner`, `Sender`, `Operations`, `Handlers` and `Factories` there. Each method returns a Promise of its Result except the pure synchronous classifier. Every row permits INVALID. **Read errors** also include DENIED, PARTIAL, BLOCKED and RETRY.

| Method | Input fields | Success data | Additional errors |
|---|---|---|---|
| Reader.thread | context, scope, requestKey | requestKey, status (open/closed/unknown), evidence[], complete | Read errors |
| Reader.page | context, pageId, version? (latest if absent) | pageId, version, at, text, permalink | Read errors |
| Reader.requests and Reader.pages (optional) | context, scope, cursor? | ids[], complete, nextCursor? | Read errors |
| Writer.publicReply | context, requestKey, replacement, claimId | public=true, commentId | DENIED, BLOCKED, UNCERTAIN, RETRY |
| Store.load | context, lookup (get input or clientId object) | View or null | DENIED, RETRY |
| Store.commit | context, expectedRevision, view, clientId?, runId?, cursor?, claimId? | Committed View | DENIED, STALE, BUSY, RETRY, UNCERTAIN |
| Store.claim | context, withdrawalId, requestKey, recallId, findingId, revision | claimId | DENIED, STALE, BUSY, UNCERTAIN, RETRY |
| Auth.canReview | context, scope?, ownerId?, targetId? | true | DENIED, RETRY |
| Matcher.classify | source, scope, targetId, evidence[] | Classification with label, reason and evidenceIds | PARTIAL |
| Scanner.step | context, view, command (scan) | View | Read errors, STALE, BUSY |
| Sender.approve | context, view, command (approve) | View | Read errors, STALE, BUSY, UNCERTAIN |

Context contains actorId and installationId. Supply scope and ownerId whenever a recall exists, and targetId for each targeted check. Fetch the entire thread before returning complete. Unknown or missing platform fields are unverified until P01. Map unverifiable roles, visibility or status to unknown and withhold any unproven success. Distinguish denied, unsupported and unlinked page reads with DENIED, PARTIAL and BLOCKED respectively.

Store.commit requires expectedRevision + 1, using 0 and a clientId for creation. Persist run progress and events durably. Reserve exclusively by **installationId + stable withdrawalId + requestKey**. For v1, normalize each string with Unicode NFC, trim, collapse whitespace runs to a single space and lowercase. Derive withdrawalId from the JSON array of normalized oldText and affectedVersion in that order, independent of recall, run, actor, replacement and draft. Use an opaque stable digest as the stored key and never log the input. Never release a claim on a lost acknowledgment. Recheck current source, role, workflow, draft and full history before transport. Only Sender receives Writer. Render `correctionText({replacement})` from the server-approved source. Manual mode makes zero app posts.

### Named exports for consuming tickets

These are integration contracts for future tickets. F01 supplies no live implementations. Each factory signature is `import('./contracts/ports.mjs').Factories['name']`. Use `Transport`, `Response`, `Transports`, `Storage`, `Runtime`, `Services` and `Modes` from that file. Keep raw platform bodies unknown until normalized. Storage.create is create-only, returning false on a collision. Runtime.now returns UTC. Runtime.newId returns a fresh opaque string.

| Ticket | Module | Named exports |
|---|---|---|
| P02 | src/resolvers/index.js | createAuth, createHandlers |
| P03 | src/storage/index.js | createStore |
| P04 | src/orchestration/index.js | createScanner, createOperations |
| B01 | src/jsm/index.js | createJsm |
| B02 | src/confluence/index.js | createConfluence |
| B03 | src/intelligence/index.js | classify |
| B04 | src/corrections/index.js | createSender |
| B05 | src/discovery/index.js | createDiscovery if accepted |

P05 injects normalized trusted context and payload into Handlers, which delegate validated commands to Operations. Compose Reader from thread, page and optional discovery methods. Omit discovery when unavailable. Bind the seven Client methods to the same resolver names. Select modes only from P01 evidence. No production fallback to examples, fakes or probes.

## Views and preview

[ui.mjs](ui.mjs) exports `routes`, `counterKeys`, `counterTestId` and `testIds`, plus JSDoc types `Route`, `ViewProps<Element>`, `Counter`, `Counters`, `Scenario`, `Preview` and `CreateFakes`. Each feature exports a named component from `src/frontend/<route>/index.jsx` taking ViewProps with the UI element type. Use Dashboard, Setup, Review, Actions and History for the corresponding lowercase routes. The shell owns /journey. Render absent slots as placeholders.

- Inject client, nullable view, onChange, selectedId, onSelect, navigate, ownerId, sourceMode, deliveryMode and slots. Selection uses a finding ID or null and never writes. Treat displayed identity and modes as presentation only.
- In the local preview use `data-testid` from testIds. Use `review-row-<index>` for zero-based visible rows and `actions-<action>` for decisions. Keep IDs stable, lowercase and free of customer identifiers. Verify native Jira separately.
- F03 exports `createFakes` of type CreateFakes from `tools/fakes/index.mjs`. The preview uses a scenario and synthetic context. Start every counter at zero, count each invocation including errors exactly once, and reset state, clock and counts together. Include optional ports even when inactive. Display `calls[key]` with `counterTestId(key)`. For example `Client.approve` and `Writer.publicReply` measure distinct calls. Independently verify actual public counts.
