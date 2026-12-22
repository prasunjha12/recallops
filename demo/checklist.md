# Rehearsal checklist and evidence map

Use the judge guide as a standalone handout. This checklist is for the team. The proof codes also identify each shot in the script. The Devpost story opens with an illustrative scenario. All product claims below need the indicated live test before release.

## Local rehearsal

With Node 24 and the locked packages installed, run `npm run preview:fixtures` and open the paths below on the local preview server. No account or test site is needed.

1. Open `/setup?scenario=empty`. Enter S and withdrawn version 1. Select **Compare versions**. Check both sentences in the guide and product 4.2.
2. Enter DEMO, keys DEMO-1 and DEMO-2, UTC dates 2026-12-01 through 2026-12-20 exclusive, space ID space and copy ID D. Check the target list and select **Start recall** once. Expect coverage pending, one start, zero scans and zero replies.
3. Choose **New setup**, **Restore latest** and **View dashboard**. Confirm the same recall was restored. **Switch Scenario to Review.** This loads a separate seeded recall. The current preview has no connected scan control.
4. Choose **Resume**. Select A, B and D. Check the public recommendation, excluded warning and unresolved copy. The writer counter must stay at zero. The actions slot is a placeholder on this base.
5. Open `/setup?scenario=manual`. Enter both sentences and product 4.2, the same project, keys and dates. Start once. Expect reviewer attestation with zero wiki reads. Select **Reset** and stop the server before Playwright.
6. Run `node --test checks/U06/check.test.mjs` for the separate in-memory rehearsal of approval, rescans and closure. It uses no live endpoints. Do not present scenario changes as a continuous recording.

## Proof checklist

| Code | Judge guide step | Claim or decision | Evidence available | Required release test |
| --- | --- | --- | --- | --- |
| ACCESS | 1,2 | Native Jira global page, UI Kit and Forge resolver boundary | Manifest and greeting only. P01 verified agent reads in development | P05 open integrated app as agent. R01 verify external sharing. R02 install from the link on a clean site and check versions. |
| SOURCE | 3 | Compare S v1 and v2 for 4.2. Seed distinct A, B, D, J and twins | U06 setup screenshots and B02 synthetic page reader | P05 read both published versions and D or use manual attestation. Confirm the twin workflow outcomes separately. |
| SCOPE | 4 | Selected keys, one space and UTC range. Review only 10 requests and 5 copies at most | U02 validation, F01 scope guards and U06 pending receipt | P05 check the native scope preview against actual keys, verify limits and complete the scan. |
| REVIEW | 4 | Public advice on closed A is distinct from warning B. No internal note body appears. Include later corrections | U06 review screenshots and F03 A/B/E/I fixtures. B03 exercises provenance and chronology | P05 compare JSM visibility and timestamps with the queue, include late correction E on a separate control and withhold unknown authors from delivery. |
| DENIAL | 4 | Restricted profile cannot see the recall | P01 development request denials only | P05 and R02 attempt to restore the same recall as a restricted actor. Withhold details and actions. |
| COPY | 4 | A copied page has a separate owner and outstanding state | U06 D screenshot and synthetic assignment | P05 assign D and restore the same pending owner after reload. |
| DELIVERY | 5 | One exact correction to one reviewed audience. Warning B stays unchanged | U06 fake writer and JSM-style count checks only | P05 and R02 match public ID, author, text and status after automation. Prove stale rejection or label manual handling and zero app posts. |
| RESCAN | 5 | Two rescans preserve the +1 and 0 deltas | U06 synthetic replay, independent history reads after each scan | P05 and R02 reload, rescan twice and recount in JSM after each pass. Check durable history. |
| VERIFY | 6 | Early closure fails. A later document version must actually replace the obsolete instruction | U06 synthetic replay and B02 mixed-advice tests | P05 and R02 reject unresolved D, verify a clean later page and keep both references. |
| CLOSE | 6 | Only a fully resolved recall can close | U06 fake closure and read-only restore | P05 and R02 close after complete coverage and reject a fresh mutation after restore. |
| RECOVERY | 7 | Manual modes, gaps and unknown outcomes stay explicit | U06 manual screenshot and F03 blocked, partial and uncertain scenarios | P05 record selected modes, check no automatic resend and leave unresolved gaps open. R02 repeat the supported path. |
| CLEANUP | 8 | Remove disposable access and avoid exposing private destinations | U06 offline link checks and synthetic captures | R02 confirm cleanup and redaction. R03 verify the public video signed out, confirm the install link and retain the submission receipt. |

Do not publish a claim based solely on this table. The operator must record the observed result for the candidate version. If the installed mode changes, update the script and repeat the independent test.
