# B01 · JSM REST mapping for Person 1 (sanitized)

These are the calls `createJsm` makes through the injected user-context `Transport` (`{context, method, path, query?, body?} → {status, body, retryAfter?}`). Every path and field below is **unverified until P01 proves it live** on the test site. The fixture check only proves the adapter's behaviour against JSM-shaped synthetic bodies. No site URLs, account IDs or tenant data appear here.

The transport must call the product **as the current user** (for example `api.asUser().requestJira(route…)`), never as the app, so JSM's own permissions decide what is readable.

## Reader.thread

| Step | Method · path | Query | Fields used | Notes to verify in P01 |
|---|---|---|---|---|
| 1. Request | `GET /rest/servicedeskapi/request/{key}` | none | `currentStatus.statusCategory`, `reporter.accountId`, `_links.agent` then `_links.web` (must be https) | Closed requests must remain readable. `DONE` maps to closed, `NEW` or `INDETERMINATE` to open, anything else to unknown. A missing https link returns PARTIAL. |
| 2. Comments (paged) | `GET /rest/servicedeskapi/request/{key}/comment` | `public=true`, `internal=true`, `start=<count so far>`, `limit=50` | `values[].id`, `values[].public`, `values[].body`, `values[].author.accountId`, `values[].created.iso8601` or `.epochMillis`, `isLastPage` | Pages are read until `isLastPage=true`. A non-advancing page or more than 40 pages returns PARTIAL. Internal comments are visible only to agents; confirm the reviewer account sees them. |
| 3. Agent check (verified author mode only) | `GET /rest/api/3/user/permission/search` | `permissions=SERVICEDESK_AGENT`, `projectKey`, `accountId`, `maxResults=1` | array entries with `accountId` | Confirm the permission key and that `accountId` filtering is honoured. An error never gives an agent role. The reporter falls back to customer and others to **unknown** (review only). |

**Normalization:**
- **Visibility:** only `public === true` keeps a body, which is trimmed and stored as `excerpt`. `public === false` maps to `internal` with no body. A missing or non-boolean flag maps to `unknown` with no body. Internal and unknown bodies are dropped inside the adapter and never returned, stored or logged.
- **Roles:**
  - in `verified` mode, an author listed by the agent check is `agent`, including an agent who is also the reporter
  - in `self` mode, only an author equal to the trusted `context.actorId` is `agent`, including when they are the reporter
  - otherwise the reporter is `customer`, also when the agent check fails
  - everyone else is `unknown`
- **Timestamps:** `created` becomes contract UTC (`YYYY-MM-DDTHH:MM:SS[.mmm]Z`) without shifting the instant. `+0000`-style offsets are handled.
- **IDs and links:** `evidenceId` = `<requestKey>:<commentId>`. `permalink` = the request's https link plus `?focusedCommentId=<commentId>`.

**Errors (reads):**

| Condition | Code |
|---|---|
| 401, 403 or 404 | `DENIED` |
| 429 or 5xx | `RETRY` (carries `retryAfter` when the transport supplies it) |
| 400 | `INVALID` |
| Malformed body or other status | `PARTIAL` |
| Transport throws | `RETRY` |
| Request outside `scope.requestKeys` or outside `scope.projectKey` | `DENIED` with zero calls |

## Writer.publicReply

| Method · path | Body | Success requires |
|---|---|---|
| `POST /rest/servicedeskapi/request/{key}/comment` | `{"body": correctionText({replacement}), "public": true}` | 2xx and response `public === true` and a non-empty `id` (returned as `commentId` string) |

- At most one POST per invocation. **Never retried** by the adapter.
- `manual`, or any unrecognized `deliveryMode`, returns `BLOCKED` with zero calls.
- `open-only` first reads `GET /rest/servicedeskapi/request/{key}` and posts only if the status is open. A closed or unknown status, or a failed read, returns `BLOCKED` with no POST.
- The body is only the fixed template built from the server-approved replacement. Invalid or extra input fields return `INVALID` with zero calls.

**Errors (POST):**

| Condition | Code |
|---|---|
| 401, 403 or 404 | `DENIED` |
| 400 | `INVALID` |
| 409 or 422 | `BLOCKED` |
| 429 | `RETRY` (rejected before acceptance) |
| 5xx, other status, thrown or timed-out transport, or 2xx without public proof and ID | `UNCERTAIN` (may have been accepted; reconcile by reading the thread, never resend) |

## Composition (P05)

`createJsm` returns a frozen `{thread, publicReply}`. Compose `Reader.thread` from `thread`, and pass `publicReply` **only** to `createSender` (B04). The reader half issues GET requests only. Live transport proof, scopes and the exact `requestJira` wiring stay with Person 1 (P01/P05).
