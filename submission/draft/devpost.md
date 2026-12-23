# recallOps

**One withdrawn workaround. Which customers need a correction?**

**Draft for Apps for Business Teams** · English · No bonus entry

## Inspiration

A support engineer fixes an outdated article at noon. At one o'clock a customer reopens an old conversation and follows yesterday's workaround. Another agent has already copied it into a team runbook. Changing the article fixed the source. Who checks where else the advice went?

## What it does

recallOps gives a support lead a way to review a withdrawal in Jira. In our synthetic example, version 4.2 should keep automatic sync enabled. One closed request recommends disabling it. Another says “Do not disable automatic sync.” Both mention the same setting. Only the first needs a correction.

The reviewer compares versions, discovers candidate records or enters IDs, then reviews the selection. History advances through the scan while open. The reviewer inspects the public evidence before deciding which replies need corrections. A copied page has its own owner and stays outstanding while the customer conversation is handled. A later correction matters even if it was posted after the original review window.

## How we built it

We built recallOps on Atlassian Forge with a native Jira global page, React and UI Kit. The Forge bridge connects the interface to JavaScript resolvers. Separate readers handle Jira Service Management conversations and Confluence versions. Deterministic rules use authorship, visibility, wording and message order to explain why a record needs review. Ambiguous cases go to a person.

## Challenges

A warning can quote the exact workaround we withdrew. We look at who wrote the message, whether it was public and what came later. If a reviewer loses their connection after sending a correction, another attempt could reach the same customer twice. The agent can check the public thread before acting again.

## What we tested

In our synthetic rehearsal, one approved correction increased the target's public reply count by one. The warning received zero replies. Two rescans left both counts unchanged. Closing early failed. The reviewer could close only after verifying a newer version of the copied page with the replacement and without the old instruction.

## What we learned

A support lead needs to answer two different questions. Did the correction appear in the public thread? Is the old advice still available elsewhere? A public comment ID helps answer the first. A fresh read of the copied page helps answer the second. Neither establishes customer receipt.

## Limits and next steps

Each recall covers selections of up to 10 requests and 5 copied pages in one project and one space. Unknown authorship and incomplete reads need follow-up. We want to test larger selections and additional page formats before expanding coverage.

---

## Release editor checklist

For the organizer-only AI disclosure, we used OpenAI Codex and Anthropic’s Claude Code for development, Codex for review and synthetic tests, ChatGPT for planning, documentation and scripting, and Claude Code for demo video production. The app uses deterministic classification and human approval.

Keep this section out of the published description. Use the [Codegeist rules](https://codegeist2026.devpost.com/rules) and [Forge sharing guide](https://developer.atlassian.com/platform/forge/distribute-your-apps/) for the final check.

| Field | Required evidence before submission |
| --- | --- |
| Category | Apps for Business Teams. No bonus claims. |
| Installation | R01 supplies the external Forge installation link and version. R02 verifies the same link from a clean site as a noncontributor admin. |
| Testing instructions | Supply the complete English judge guide with the seed recipe and actual source, author and delivery modes. Verify the judge can use it without repository access. |
| Video | R03 supplies a public YouTube watch link. Open it signed out and verify rights, English narration and the installed build. |
| Claims | Keep only outcomes reproduced in P05 and R02. Describe any manual operation explicitly. Remove unsupported paths and replace rehearsal counts with the recorded observations. |
| Publication | Only the authorized representative submits. Reopen the saved entry, check both links and retain a sanitized submission receipt. |

The repository README contains the installation and demo links. The installation redirect opened the correct app. Verify a fresh installation and signed-out video playback separately. The standard profile records approval and requires an agent to post in Jira.
