# R01 · Works on a site nobody configured

**Fixture PASS · Live setup and scan PASS** · 22 December 2026 IST · [Issue #21](https://github.com/prasunjha12/recallops/issues/21)

Base `046bdedc5af5061471ff031d334c889da28ce8f0`, branch `shared/r01-default-mode`. This covers one part of R01. The production deploy, sharing link and install check remain.

## Why

The backend accepted one installation, named in an operator variable. On any other site, a judge's included, every call returned BLOCKED. Replaying the merged backend for another installation confirmed it.

## What changed

| Before | Now |
|---|---|
| A site without operator settings was blocked | It gets a standard profile: page source, self authorship, manual delivery. Operator settings still apply to their own installation. Unreadable or incomplete settings still block. |
| The affected product version came only from operator settings | In the standard profile the reviewer enters it before starting. Starting without it is refused. |
| "Enter manually" was offered with Confluence, but the server refused it | Attested guidance also works on a site that supports pages |
| "Space ID (optional)" was needed whenever a copy was added | The server looks up the first copy's space as the current user. Every copy must still be readable and in that one space. |
| Fast typing could lose characters | Inputs keep their own text |
| Page IDs and dates typed by hand | Page links are accepted. Dates start with the last 30 days. |

**Review fixes.** A stated product version is now cleared when the source page or withdrawn version changes. Before, 4.2 entered for one page stayed in place for the next. The standard profile also no longer sets the operator's confirmation flags. It is a separate shape that allows only page source, self authorship and manual delivery, carries no reviewed reply, and refuses the Sender. Both fixes came after the live replay below and are covered by tests only.

## What stayed the same

- The app cannot post in the standard profile. Approval echoes for other delivery modes are rejected as stale.
- Agent proof, project, page, space, owner and installation checks are unchanged.
- One installation's settings and reviewed reply never reach another.
- No change to contracts, manifest, scopes, dependencies or the app ID.

## Checks

`checks/R01/check.test.mjs` runs the full recall through the real handler on an unconfigured installation, plus manual entry, denied access, forged text, a wrong space and app delivery modes. `checks/R01/flow.spec.mjs` types quickly into inputs that apply values late, as Forge does. With the old controlled inputs it fails: "3014657" becomes "014657".

Two P05 tests expected an unconfigured site to be blocked. They now expect the standard profile and still require unusable settings to be blocked.

## Live replay without operator settings

The contributor removed the operator variable and deployed commit `e73cf27` to their own `test` environment on the demo site. Forge lint found no issues. No new scopes. Claude Code operated the owner's browser.

| Step | Observed |
|---|---|
| Open the app | Loaded normally. The recall closed earlier was still there. |
| Fill in setup by fast scripted typing, with two page links and no space ID | Every character kept. Dates prefilled. |
| Compare | Page ID read from the link. Both texts shown, then a field for the affected version. |
| Start and scan | Space found from the copy. Coverage complete in 3 steps of 7.3 to 10.8 seconds. The open request with the advice was ready for approval, the warning excluded, the copy in need of review. |
| Enter manually | Recall started with Jira only. It was refused before this change. |
| Public replies | Unchanged on all three requests |

This run stopped before approval. The full journey through correction, verification and closing passed earlier on the same site with operator settings, in [PR 49](https://github.com/prasunjha12/recallops/pull/49), and passes here on synthetic transports. This is still a contributor's site, so R02 must confirm a real clean install.

Before the replay, the app showed only grey placeholders on one network. Another vendor's Forge app on the site did the same, and both the check of the Forge content host and the app worked after switching to a phone hotspot.

## Limits

- Only messages written by the person running the recall count as agent advice. Others stay under review.
- A page comparison has no paraphrase list in the standard profile, so reworded advice may need a person to find it.
- The user needs a Jira Service Management agent seat. Page source needs Confluence connected to the app on the same site.
