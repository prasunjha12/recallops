# B01 · Read JSM evidence and isolate the comment transport

| Field | Value |
|---|---|
| ID / owner | B01 · Person 2 (run by Claude Code in place of C4, at Shailesh's request) |
| Result | **PASS** (fixture transport only) |
| Base | `main` 47272ad4dff43d922fb760d82c3149a74c93aaf6 |
| Branch | `p2/b01` |
| Result SHA | 9c7aa783172d4d959a8d1105459e19a1e7bb6558 (code and checks; later commits only update evidence) |
| PR | https://github.com/prasunjha12/recallops/pull/35 |
| Mode | Fixtures only. Synthetic JSM-shaped bodies through a fake transport. No tenant, live reads, writes, installs or deploys |
| Fixture version | v1 (`fixtures/v1.mjs` threads) |

## Files changed (all inside the exclusive scope)

- `src/jsm/index.js`: `createJsm` (contract `Factories['createJsm']`) returning frozen `{thread, publicReply}`
- `src/jsm/mapping.js`: pure REST paths, response parsing and status mapping
- `checks/B01/check.test.js`: the named vitest check
- `evidence/B01/`: this report, `api-mapping.md` (sanitized mapping for Person 1) and `verification.txt`

No contracts, dependencies, lockfile, manifest, resolvers or wiring changed. `src/jsm` is not imported by `src/index.js` yet; P05 composes it (the build ID is unchanged).

## What it does

**Reader.thread** (user-context transport, GET only):
- Reads the request, then every comment page (`public=true&internal=true`, paged until `isLastPage`), including closed requests.
- Keeps body text only when `public === true`. Internal (`public:false`) and missing-flag comments become `internal` or `unknown` evidence with no body. Private text is dropped inside the adapter.
- Preserves each comment's instant as contract UTC.
- Roles:
  - the reporter is `customer`
  - `verified` mode: an author confirmed by the agent-permission check is `agent`
  - `self` mode: only the trusted `context.actorId` is `agent`
  - otherwise `unknown`, which means review only
- Output is validated against `ports['Reader.thread'].result` before returning; anything else returns PARTIAL.

**Writer.publicReply:**
- One POST with `{body: correctionText({replacement}), public: true}`.
- Success only with 2xx, `public === true` and a comment ID.
- Never retries.
- A thrown call, 5xx or a 2xx without proof returns `UNCERTAIN`.
- Non-`approved` delivery modes return `BLOCKED` with zero calls.

**Isolation:** the reader half can only issue GET. `publicReply` is a separate function for the composition root to hand only to the Sender (B04).

## Commands and results (Node 24.24.0, repo root)

| Command | Exit | Result |
|---|---|---|
| `npx vitest run checks/B01/check.test.js` | 0 | 20 tests, **153 assertions** |
| `npm run typecheck` | 0 | clean |
| `npm run test:all` | 0 | F01 351 and F03 537 assertions, vitest 2 files and 23 tests (B01 153 assertions) |
| `npm run build` | 0 | compiled |
| `npm run test:ui` | 0 | 3 passed, 119 assertions |
| `npm run lint`, `eslint src/jsm checks/B01`, `git diff --check` | 0 | clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder npx -y @forge/cli lint` | 0 | No issues found. Run by Shailesh (app admin) on macOS, branch `p2/b01` at 9c7aa78 |

**Mutation check (run, not committed):**
- Making internal evidence keep a body fails 7 tests.
- Adding a POST retry fails 1 test.

Both mutations were reverted.

## Acceptance coverage (expected = actual)

**Reads by fixture alias:**
- **A:** closed, agent recommendation kept, internal `PRIVATE-CANARY` body absent from the output.
- **B:** warning kept verbatim.
- **C:** customer only (reporter maps to `customer`, no agent check made).
- **E:** two comment pages read (`start` 0 then 1); excerpts and UTC times preserved (`+0000` offset and `epochMillis` inputs).
- **I:** internal marker only.
- **J:** open.
- **X:** unknown author stays `unknown`.

**Edge cases:**
- **Unknown role:** a failing or 403 agent check leaves the role `unknown`.
- **Self mode:** verifies only the actor.
- **Missing `public` flag:** `unknown` visibility with no excerpt.
- **Error statuses:**
  - 403 returns `DENIED`.
  - 429 returns `RETRY` with `retryAfter`, on the request and part-way through comments.
  - 503 returns `RETRY`.
- **Zero-call refusals:** out-of-scope keys and invalid input make zero calls.
- **Broken paging:** malformed, non-advancing, runaway (40 pages), non-https link or a thrown transport all return PARTIAL or RETRY, never complete.

**Matcher compatibility:** B01 output passed to the v1 matcher yields A recommendation, B warning, C question, E corrected, H harm, I internal.

**Writes:**
- Success requires `public:true` and an ID.
- Six "no proof" responses return `UNCERTAIN`.
- Status table: 401, 403 and 404 → DENIED; 400 → INVALID; 409 and 422 → BLOCKED; 429 → RETRY; 5xx and 3xx → UNCERTAIN.
- Exactly one call each; a thrown POST returns `UNCERTAIN` after one call.
- Manual and open-only modes, invalid input and extra fields make zero posts.

**Logs:** every test spies on all console levels and asserts zero log lines and no canary.

## Reproduce

```sh
npm ci
npx vitest run checks/B01/check.test.js
```

## Handoff, limitations and requests

- **Live proof deferred to Person 1 (P01):** every path, query and field in `api-mapping.md` is unverified on a real site. In particular, confirm:
  - internal comments are visible to the reviewer account
  - the `SERVICEDESK_AGENT` permission search with `accountId` filtering
  - the `_links.agent` https link
  - the POST response includes `public` and `id`
- **P05 composition:** use `thread` for Reader and pass `publicReply` only to `createSender`. Select `authorMode` and `deliveryMode` from P01 evidence.
- **Excerpt is the full public body (trimmed).** Exact-match classification (B03) may need body normalization if live bodies contain extra wording or markup.
- No contract change requested.
