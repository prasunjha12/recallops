# U03 · Review queue and evidence panel

| Field | Value |
|---|---|
| ID / owner | U03 · Person 3 (run by Claude Code in place of C7) |
| Result | **PASS** (fixtures only) |
| Base | `main` 47272ad4dff43d922fb760d82c3149a74c93aaf6 (Merge PR #28) |
| Branch | `p3/u03` |
| Result (tested) SHA | `36b1144226` code commit, same file content as the tested snapshot; later commits on this branch change only this report |
| PR | [#32](https://github.com/prasunjha12/recallops/pull/32) |
| Mode | Fixtures only, v1 fakes (`tools/fakes/index.mjs`). No live tenant, writes, installs or deploys |
| Fixture version | v1 (`fixtures/v1.mjs`) |

## Files changed (all inside the exclusive scope)

- `src/frontend/review/index.jsx`: `Review` feature (named export picked up by the `review` slot)
- `src/frontend/review/present.mjs`: pure presentation rules (filters, ordering, labels, excerpt suppression)
- `checks/U03/flow.spec.js`: the named Playwright check
- `checks/U03/present.test.mjs`: unit test (picked up by `npm run test:all`)
- `checks/U03/harness.html`, `checks/U03/harness.jsx`: local check harness (see below)
- `evidence/U03/`: this report, sanitized screenshots and `verification.txt`

No contracts, dependencies, lockfile, manifest, `src/index.js`, `src/frontend/index.jsx` or `tools/` files changed.

## What it does

- **Queue.** Filter buttons (All / Needs review / Excluded / Resolved) with counts. Urgent findings sort first, then actionable ones. Each row is a native button that only calls the injected `onSelect`; selection never touches the client or any port.
- **Evidence panel.** Shows the withdrawn instruction and approved replacement with source version metadata, then every evidence item with role, author role, UTC time, visibility, page version and the reason in plain language.
  - E (corrected): both public messages, labelled *Original advice* and *Later correction*, plus "Repeat outreach suppressed".
  - I (internal only): an indicator only. The body is never rendered (`visibleExcerpt` returns null for internal or unknown visibility even if an excerpt were present).
  - H (harm): *Urgent* badge in the queue and an urgent message in the detail.
- **Action slot.** `props.slots.actions(props)` renders inside the detail only for actionable findings (Needs review group). Excluded or resolved findings show "No action needed".
- **Empty view.** Guidance plus "Go to setup" instead of an empty queue.
- Only UI Kit components present in both `@forge/react` and the preview mock are used (Box, Stack, Inline, Text, Heading, Button, Lozenge, SectionMessage). No `dangerouslySetInnerHTML`.

### Why a harness

The preview's built-in `review` scenario only contains A, B and D. The acceptance replay needs A, B, E, I and H. `checks/U03/harness.html` (served by the same Vite preview at `/checks/U03/harness.html`) starts and scans a recall with those aliases on the shared v1 fakes and mounts `Review` with an injected action slot. It exposes `window.__u03.calls()` so the check can prove selection causes zero port or client calls. It lives in the U03 check scope and is never bundled into Forge.

## Commands and results (Node 24.24.0, from the repo root)

| Command | Exit | Result |
|---|---|---|
| `npx playwright test checks/U03/flow.spec.js --project=chromium --trace=on` | 0 | 6 passed, 112 successful assertions |
| `npm run typecheck` | 0 | clean |
| `npm run test:all` | 0 | F01 351 and F03 537 assertions, node tests incl. 3 U03 unit tests, vitest 3 passed |
| `npm run build` | 0 | Forge UI Kit and resolver compiled |
| `npm run test:ui` | 0 | 9 passed (F02 + U03), 229 successful assertions |
| `npm run lint` and `eslint checks/U03 src/frontend/review` | 0 | clean |
| `git diff --check` | 0 | clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint` (Forge CLI via npx, Node 24, on `p3/u03`, run by Shailesh as app admin) | 0 | No issues found |

The U03 check also passes on Node 22.23.5. Browser: preinstalled Chromium 158 build aliased for Playwright 1.66 because the Playwright download host was unreachable in this environment. Re-run locally with `npx playwright install chromium`.

## Browser steps covered (expected = actual for all)

1. `/review?scenario=review`: rows A, B, D. A is *Ready for approval* with its public excerpt, source old/new text and version metadata, and the action slot. B is *Excluded*, reason "warned against", no action slot. D shows a Confluence page v1 copy. The Excluded filter shows 1 of 3. All write counters (`Client.start/scan/decide/approve/close`, `Writer.publicReply`, `Sender.approve`, `Store.commit/claim`) stay at 0, and `Client.get` stays at 0.
2. Harness A/B/E/I/H: H sorts first. A shows the action slot and no withheld indicator. B has no slot. E shows e1 (old text) and e2 (replacement, 2026-12-20 02:00 UTC) plus suppression. I shows only the withheld indicator and zero excerpts. H shows the Urgent badge and message. The fake-call snapshot after all selections equals the baseline.
3. Keyboard: Enter selects a focused row; Tab reaches the next row with `:focus-visible`; Space selects; Enter activates a filter.
4. Hostile excerpt `<img … onerror>` `<b>` renders as literal text; no `img` or `b` element; no script execution.
5. 390×844 viewport: the evidence panel stacks below the queue within the viewport width.
6. Empty scenario: guidance, zero rows.
7. Every test: 0 console errors or warnings, 0 page errors, 0 external requests, `PRIVATE-CANARY` absent from DOM, page HTML and console.

## Evidence (synthetic fixtures only)

`evidence/U03/preview-review.png`, `harness-H.png`, `harness-E.png`, `narrow-E.png`, `verification.txt`. Playwright traces are in `test-results/` (ignored by Git) and were shared separately.

## Reproduce

```sh
npm ci && npx playwright install chromium
npx playwright test checks/U03/flow.spec.js --project=chromium --trace=on
npm run preview:fixtures   # then open http://127.0.0.1:4173/review and /checks/U03/harness.html
```

## Handoff, limitations and requests

- **Integration (P05/U04):** on `/journey` the Actions feature appears both in its own panel and inside the review detail for actionable findings, because the review renders the injected `slots.actions`. If U04 loads data on mount, P05 may prefer one placement.
- **Mock vs native:** the preview mock ignores `appearance`, `isSelected`, `space` and `shouldWrap`, so lozenges, section messages and the selected-row state look plain in the preview. A text *Selected* badge covers selection there. Verify native styling in Jira during R01.
- **Permalinks** are not rendered as links because the preview mock has no `Link` component; ask P1 whether to add `Link` to the mock.
- **forge lint note:** running it created a personal Forge development environment named `test` for Shailesh's account (CLI prompt on first use). No deploy or install was made.
- **Not done by the worker:** native UI check in Jira (needs a deploy by the authorized operator, after P05 wires the feature into the Jira page) and a hand-driven replay on port 4173 (replaced by the automated Playwright replay above). E, I and H were replayed on `/checks/U03/harness.html` because the preview `/review` route has no scenario containing them; A and B were replayed on `/review` itself.
- No contract change requested.
