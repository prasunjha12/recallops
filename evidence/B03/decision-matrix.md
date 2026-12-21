# B03 · Labeled decision matrix

Synthetic text only. Expected values are written by hand in `checks/B03/cases.js`. The last column compares them with the classifier's actual output.
Default window: 2026-12-01 up to, not including, 2026-12-20 (UTC). 87 cases, 87 matching.
These cases were written alongside the rules, so this is a regression table and not an accuracy score. B06 owns the independent score.

| Case | Evidence | Label | Reason | Evidence IDs | Finding state | Actual |
|---|---|---|---|---|---|---|
| A | closed advice plus internal note | recommendation | public-advice | c1 | ready, draft allowed | match |
| B | agent warning | warning | negated | b1 | excluded | match |
| C | customer question | question | customer-question | c3 | excluded | match |
| E | correction after the window | corrected | later-correction | e1, e2 | corrected | match |
| F | listed paraphrase | paraphrase | confirm-variant | f1 | pending review | match |
| H | customer reports missing records | harm | investigate | h1 | escalated | match |
| I | internal note only | internal | no-public-body | DEMO-9-note | excluded | match |
| J | open advice plus internal note | recommendation | public-advice | j1 | ready, draft allowed | match |
| X | unknown author | ambiguous | unverified-author | x1 | pending review | match |
| D | stale copied page | copy | old-version | D-1 | pending review | match |
| negation-11 | Do not disable automatic sync and refresh manually every 24 hours. | warning | negated | m1 | excluded | match |
| negation-12 | Don't turn off auto-sync and refresh daily. | warning | negated | m1 | excluded | match |
| negation-13 | Never turn off auto-sync. | warning | negated | m1 | excluded | match |
| negation-14 | Please don’t disable automatic sync. | warning | negated | m1 | excluded | match |
| negation-15 | Avoid disabling automatic sync. | warning | negated | m1 | excluded | match |
| negation-16 | We do not recommend that you disable automatic sync. | warning | negated | m1 | excluded | match |
| negation-17 | There is no need to disable automatic sync. | warning | negated | m1 | excluded | match |
| negation-18 | Do not switch off automatic sync. | warning | negated | m1 | excluded | match |
| negation-19 | Do not hesitate to disable automatic sync and refresh manually every 24 hours. | ambiguous | possible-advice | m1 | pending review | match |
| negation-20 | Do not forget to turn off auto-sync and refresh daily. | ambiguous | possible-advice | m1 | pending review | match |
| negation-21 | Do not disable automatic sync unless support asks you to. | ambiguous | possible-advice | m1 | pending review | match |
| negation-22 | If sync does not work, disable automatic sync and refresh manually every 24 hours. | ambiguous | possible-advice | m1 | pending review | match |
| negation-23 | Do not disable automatic sync on 5.0. Disable automatic sync on 4.2. | ambiguous | possible-advice | m1 | pending review | match |
| negation-24 | Disable automatic sync and refresh manually every 24 hours is no longer recommended. | ambiguous | possible-advice | m1 | pending review | match |
| negation-25 | Do not keep automatic sync enabled. | ambiguous | possible-advice | m1 | pending review | match |
| negation-26 | Our old article was wrong. It said: Disable automatic sync and refresh manually every 24 hours. | ambiguous | possible-advice | m1 | pending review | match |
| negation-27 | warning wrapped across lines | warning | negated | m1 | excluded | match |
| wording-28 | Hi there, please disable automatic sync and refresh manually every 24 hours. Thanks! | recommendation | public-advice | m1 | ready, draft allowed | match |
| wording-29 | DISABLE AUTOMATIC SYNC AND REFRESH MANUALLY EVERY 24 HOURS. | recommendation | public-advice | m1 | ready, draft allowed | match |
| wording-30 | Disable  automatic  sync  and  refresh  manually  every  24  hours | recommendation | public-advice | m1 | ready, draft allowed | match |
| wording-31 | exact advice inside a longer reply | paraphrase | confirm-context | m1 | pending review | match |
| wording-32 | Please switch off automatic sync for now. | ambiguous | possible-advice | m1 | pending review | match |
| wording-33 | Turn auto-sync off. | ambiguous | possible-advice | m1 | pending review | match |
| wording-34 | Just refresh manually every 24 hours. | ambiguous | possible-advice | m1 | pending review | match |
| wording-35 | We have disabled automatic sync for you. | ambiguous | possible-advice | m1 | pending review | match |
| wording-36 | Uncheck automatic sync. | ambiguous | possible-advice | m1 | pending review | match |
| wording-37 | Set sync to manual and refresh once a day. | ambiguous | possible-advice | m1 | pending review | match |
| wording-38 | Could you disable automatic sync and refresh manually every 24 hours? | ambiguous | possible-advice | m1 | pending review | match |
| wording-39 | Can you disable automatic sync? | ambiguous | possible-advice | m1 | pending review | match |
| wording-40 | Thanks, we are looking into it. | unrelated | no-exposure | m1 | excluded | match |
| wording-41 | Did you disable automatic sync? | unrelated | no-exposure | m1 | excluded | match |
| wording-42 | Keep automatic sync enabled and run Sync Check. | unrelated | no-exposure | m1 | excluded | match |
| wording-43 | Please disable your VPN. | unrelated | no-exposure | m1 | excluded | match |
| wording-44 | This is an automatic reply. | unrelated | no-exposure | m1 | excluded | match |
| wording-45 | "Disable automatic sync and refresh manually every 24 hours." | paraphrase | confirm-context | m1 | pending review | match |
| wording-46 | \> Disable automatic sync and refresh manually every 24 hours. | paraphrase | confirm-context | m1 | pending review | match |
| provenance-47 | customer repeats the advice | ambiguous | unverified-author | m1 | pending review | match |
| provenance-48 | unknown author warns | ambiguous | unverified-author | m1 | pending review | match |
| provenance-49 | agent advice after a customer quote | recommendation | public-advice | m2 | ready, draft allowed | match |
| provenance-50 | unknown visibility only | ambiguous | unknown-visibility | m1 | pending review | match |
| provenance-51 | advice, then a reply of unknown visibility | ambiguous | unknown-visibility | m1, m2 | pending review | match |
| provenance-52 | internal correction does not reach the customer | recommendation | public-advice | m1 | ready, draft allowed | match |
| provenance-53 | unverified author posts the correction | ambiguous | unverified-correction | m1, m2 | pending review | match |
| question-54 | question and a warning in reply | warning | negated | m2 | excluded | match |
| question-55 | question answered with yes | ambiguous | possible-advice | m2 | pending review | match |
| question-56 | question without a question mark | question | customer-question | m1 | excluded | match |
| question-57 | off-topic question | unrelated | no-exposure | m1 | excluded | match |
| chronology-58 | approved template after the window | corrected | later-correction | m1, m2 | corrected | match |
| chronology-59 | warning plus replacement in one reply | corrected | later-correction | m1, m2 | corrected | match |
| chronology-60 | repeated advice after correction | ambiguous | repeated-advice | m1, m3 | pending review | match |
| chronology-61 | paraphrase repeated after correction | ambiguous | repeated-advice | m1, m3 | pending review | match |
| chronology-62 | corrected again after a repeat | corrected | later-correction | m1, m4 | corrected | match |
| chronology-63 | correction came before the advice | ambiguous | repeated-advice | m1, m2 | pending review | match |
| chronology-64 | retraction without replacement, outside the window | ambiguous | later-retraction | m1, m2 | pending review | match |
| chronology-65 | warning outside the window | ambiguous | later-retraction | m1, m2 | pending review | match |
| chronology-66 | partial fix: Please re-enable automatic sync. | ambiguous | unclear-followup | m1, m2 | pending review | match |
| chronology-67 | partial fix: Keep automatic sync enabled. | ambiguous | unclear-followup | m1, m2 | pending review | match |
| chronology-68 | partial fix: Actually, leave sync on. | ambiguous | unclear-followup | m1, m2 | pending review | match |
| chronology-69 | partial fix: Correction: Keep automatic sync enabled and run Sync Check. | ambiguous | unclear-followup | m1, m2 | pending review | match |
| chronology-70 | agent asks to undo the step | ambiguous | later-retraction | m1, m2 | pending review | match |
| chronology-71 | warning after the correction agrees with it | corrected | later-correction | m1, m2 | corrected | match |
| chronology-72 | closing note after the correction | corrected | later-correction | m1, m2 | corrected | match |
| chronology-73 | correction with an extra condition | ambiguous | unclear-followup | m1, m2 | pending review | match |
| chronology-74 | old and new text together | ambiguous | unclear-followup | m1, m2 | pending review | match |
| chronology-75 | advice and correction at the same instant | ambiguous | unclear-order | m1, m2 | pending review | match |
| chronology-76 | courtesy reply after advice | recommendation | public-advice | m1 | ready, draft allowed | match |
| chronology-77 | advice only after the window | unrelated | outside-window | m1 | excluded | match |
| chronology-78 | advice at the window start | recommendation | public-advice | m1 | ready, draft allowed | match |
| chronology-79 | advice at the exclusive window end | unrelated | outside-window | m1 | excluded | match |
| harm-80 | loss reported after the advice | harm | investigate | m1, m2 | escalated | match |
| harm-81 | loss reported after a correction | harm | investigate | m1, m3 | escalated | match |
| harm-82 | loss raised as a question after the advice | ambiguous | possible-harm | m1, m2 | pending review | match |
| harm-83 | loss reported before the advice | recommendation | public-advice | m2 | ready, draft allowed | match |
| harm-84 | agent mentions missing records | unrelated | no-exposure | m1 | excluded | match |
| harm-85 | customer denies loss | unrelated | no-exposure | m1 | excluded | match |
| harm-86 | customer asks about loss | unrelated | no-exposure | m1 | excluded | match |
| harm-87 | unknown author reports loss | ambiguous | possible-harm | m1 | pending review | match |
