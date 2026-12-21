# B03 · Classify recommendations and exclusions

| Field | Value |
|---|---|
| ID / owner | B03 · Person 2 (L1, run by Claude Code for Shailesh) |
| Result | **PASS** on synthetic fixtures |
| Base | `main` 47272ad4dff43d922fb760d82c3149a74c93aaf6 |
| Branch | `p2/b03` |
| Result SHA | cb149232d452f97a2203c2013b2a8ba2d21b33fd (code and checks; later commits only update evidence) |
| PR | https://github.com/prasunjha12/recallops/pull/36 |
| Mode / fixtures | Fixtures only · v1. No tenant, model calls, live reads, writes, installs or deploys |

## Files changed (all in the exclusive scope)

- `src/intelligence/index.js`: `classify`, the v1 `Matcher.classify` export. Provenance, visibility, window and chronology rules
- `src/intelligence/language.js`: deterministic English rules for one message
- `checks/B03/check.test.js`, `checks/B03/cases.js`: named check and labeled cases
- `evidence/B03/`: this report, [decision-matrix.md](decision-matrix.md), `verification.txt`

No contract, dependency, manifest or wiring change. Nothing imports the module until P05 composes it.

## Rules

**Draft gate.** Only `recommendation` prepares a draft. It needs all of these:
- a public comment by a verified agent inside [from,to)
- the exact withdrawn text, ignoring case, punctuation and courtesies such as "please"
- nothing later that corrects, retracts, repeats or clouds it, and no later customer report of loss

**Order of decisions with agent advice in the window:** customer-reported loss, then later correction, then anything that reopens doubt, then the advice itself. The window limits exposure only. All later comments are read.

**Without agent advice:** reported loss, possible advice, unverified author, unreadable comment, warning, customer question, unrelated.

| Label | Reason codes |
|---|---|
| recommendation | public-advice |
| paraphrase | confirm-variant, confirm-context |
| corrected | later-correction |
| warning / question / internal | negated / customer-question / no-public-body |
| harm | investigate |
| copy | old-version |
| unrelated | no-exposure, outside-window |
| ambiguous | possible-advice, unverified-author, unverified-correction, repeated-advice, later-retraction, unclear-followup, unclear-order, possible-harm, unknown-visibility, missing-text |

Errors: `INVALID` for bad input, foreign evidence, or old and new text that read the same. `PARTIAL` for no evidence or conflicting copies of one record.

## Commands and results (Node 24.24.0, repo root)

| Command | Exit | Result |
|---|---|---|
| `npx vitest run checks/B03/check.test.js` | 0 | 103 tests, **1304 assertions** |
| `npm run typecheck` | 0 | clean |
| `npm run test:all` | 0 | F01 351, F02 177, F03 537, B03 1304 assertions |
| `npm run build` | 0 | compiled, build ID unchanged from B01 |
| `npm run test:ui` | 0 | 3 passed, 119 assertions |
| `npm run lint`, `eslint src/intelligence checks/B03`, `git diff --check` | 0 | clean |
| `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder npx -y @forge/cli lint` | 0 | No issues found. Run by Shailesh (app admin) on macOS after instructions to switch to `p2/b03`. The pasted output does not show the branch |

## Acceptance (expected = actual)

- **A/B/C/E/F/H/I:** recommendation, warning, question, corrected, paraphrase, harm, internal. J, X and D also match.
- **Unknown author:** ambiguous. **Negated paraphrase:** warning.
- **Repeated advice after correction:** ambiguous, `repeated-advice`.
- **Retraction outside the window:** with the approved replacement, corrected. Without it, ambiguous.
- **Draft gate:** all 3528 ordered message pairs were checked against a separate, simpler statement of the rule. No ineligible message became a recommendation.
- **Reference parity:** same label, reason and IDs as the accepted F03 matcher on all 10 fixture targets.

**Negative controls (run, then reverted).** Each broken rule failed the check: ignoring negation 17 tests, trusting any author 7, stopping at the window end 9, ignoring later harm 4, drafting from embedded text 6.

**B01 integration (local, not committed).** Output from B01's `Reader.thread` (PR #35) over a fake transport gave the expected label for all nine request aliases.

## Decisions for the reviewer

1. **A retraction without the replacement stays under review.** The customer was told to stop but not what to do instead.
2. **Harm outranks an available draft.** If a customer reports loss after the advice, the case is escalated and no draft is prepared. The label records a report, never a cause.
3. **Unlisted wording is `ambiguous`, so it cannot be confirmed into a draft.** Add the wording to `variants` and start a new recall if it should be eligible. Exact text inside a longer reply is `paraphrase`, which a reviewer can confirm.
4. **A stale page is a copy whatever its save date.** The reference applies the window to pages. An old page still shows the advice today, so excluding it would hide it.

## Limitations and handoff

- **English only.** Other languages match on the exact text alone.
- **Known gap:** vague complaints such as "everything is broken now" are not treated as harm.
- The cases were written alongside the rules. This is not an accuracy measurement. B06 should score unseen examples, and C5 should replay this check as the independent reviewer.
- **P04:** a customer reply after a posted correction can change the label, for example to harm. Keep the posted state and send history when merging.
- **U03:** the review screen shows new reason codes as "Reason code: …" until friendly text is added.
- No contract change requested.

## Reproduce

```sh
npm ci
npx vitest run checks/B03/check.test.js
```
