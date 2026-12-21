# P01 operator replay

Person 1 operates the existing recallOps registration. Work from a pinned P01 SHA on Node 24. The release manifest and native entries in the checkout contain the standard shell. The generator assembles a different, disposable development directory outside the checkout. The probe resolver rejects calls outside the configured development environment and cloud site. Run release packaging from a clean Git checkout.

## Prepare and review the scope

```sh
node tools/probes/prepare.mjs
# Include only capabilities Person 1 intends to exercise.
node tools/probes/prepare.mjs --wiki --storage --delivery
```

In the printed directory, use the printed npm command and run `ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder forge lint`. The generated project uses `@forge/api@8.6.1` for user-context REST and trusted app context. It requires `@forge/kvs@2.1.5` only for storage or delivery. Both pins belong to the generated workspace. P03 owns any production dependency request.

| Profile | Scope | Calls and purpose |
|---|---|---|
| Default | `read:servicedesk-request` | JSM request and paged comment GET to verify access, status and visibility |
| Default | `read:jira-work` | Project agent and browse permission check, enhanced JQL restricted to A/B/J |
| `--wiki` | `read:page:confluence` | Retrieve the S historical and current page bodies plus D. Manifest declares required Jira and optional Confluence. |
| `--storage` or `--delivery` | `storage:app` | Forge KVS create and get scoped to the installation |
| `--delivery` | `write:servicedesk-request` | Create one public test reply per approved disposable twin. A participant GET under the read scope checks for an empty participant list. |

[JSM requests and comments](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/) · [Jira permissions](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-permissions/) · [Jira search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/) · [Confluence pages](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/) · [Forge compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/) · [Forge KVS](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/) · [KVS set status](https://developer.atlassian.com/platform/forge/rest/v2/api-group-forge-kvs/) · [trusted context](https://developer.atlassian.com/platform/forge/app-context-security/)

## Approve and configure the development site

Confirm the exact Forge development environment by name and ID, Jira Cloud site by hostname and cloud ID, disposable project, app contributor, site admin and test actors. Coordinate the environment with Person 1 before replacing any running development build. Use a Jira user with a JSM agent seat as the agent and a licensed Jira user with no access to the synthetic requests as the restricted user. The restricted user must have enough Jira/app access to open the global page and exercise the denial. Confirm A and B share the project's agent role. Keep the Jira and Confluence records synthetic and disposable.

In a private file outside Git, prepare the following shape for the encrypted `RECALLOPS_P01_CONFIG` Forge variable. Replace every example value. For the initial agent-only replay, omit `restricted` until Person 1 confirms that account. Keep `wiki` and the `delivery` entries absent until the corresponding target and operation are approved. A/B/J are the read scenarios. Twin keys refer to distinct records. Both approval entries are optional and independent.

```json
{
  "cloudId": "synthetic-cloud-id",
  "environmentId": "synthetic-development-id",
  "agent": "synthetic-agent-account",
  "restricted": "synthetic-restricted-account",
  "project": "DEMO",
  "targets": {
    "A": "DEMO-1", "B": "DEMO-2", "J": "DEMO-3",
    "closedTwin": "DEMO-4", "openTwin": "DEMO-5"
  },
  "wiki": { "source": "10", "copy": "11", "space": "12", "oldVersion": 1 },
  "delivery": {
    "closedTwin": {
      "reporter": "synthetic-recipient-account",
      "message": "P01 synthetic test only. Keep automatic sync enabled and run Sync Check.",
      "recipientsReviewed": true,
      "expiresAt": "2026-12-22T20:00:00Z"
    }
  }
}
```

With distinct approvals, Person 1 can add an `openTwin` entry of the same shape. Use a short window ending at an explicit UTC time. Before setting `recipientsReviewed`, check the exact reporter, notification recipients, sharing organizations, watchers and automation. Use only a sole synthetic reporter and an empty request participant list. Freeze changes to the disposable requests during each trial. If the entire notification audience cannot be verified, skip the POST.

The following commands are for Person 1 after approval. Set `P01_ENV`, `P01_SITE` and `P01_CONFIG_FILE` privately to the confirmed targets. Use a development environment and exit if lint fails. The encrypted variable changes runtime configuration for that environment. Deployment creates a version and can replace the build used by existing development installations. Installation or upgrade grants the listed scopes and needs site admin control. For the wiki profile, connecting Confluence also changes product compatibility and requires the appropriate admin permission and consent. Inspect compatibility in the console before using that profile.

```sh
export ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder
forge lint
forge variables set --environment "$P01_ENV" --encrypt --read-secret-value RECALLOPS_P01_CONFIG < "$P01_CONFIG_FILE"
forge deploy --environment "$P01_ENV"
forge install --environment "$P01_ENV" --site "$P01_SITE" --product Jira
```

Use the corresponding approved install or upgrade action if the site already has this development version. For the wiki profile, connect Confluence in the same tenant as the required Jira installation using **Connected apps** after the Jira install and confirm the granted scopes. Evaluate the optional connection separately from the Jira gate. Re-deploy after changing a Forge runtime variable. [Variables](https://developer.atlassian.com/platform/forge/cli-reference/variables-set/) · [Deploy](https://developer.atlassian.com/platform/forge/cli-reference/deploy/) · [Install](https://developer.atlassian.com/platform/forge/cli-reference/install/) · [Compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/)

## Capture the live evidence

1. Open **Jira → Apps → recallOps** as the agent and click **Run access and read checks**. A must be closed with public self-authored advice and an internal note, B must show the self-authored warning, and J must be open. Use fresh rows with more than two comments on A so the limit of two requires at least two pages. Check a known later comment is included by comparing total public and internal counts with JSM. Only the current verified agent account counts as self-authorship. A public comment by another account remains unverified. Compare the JQL result with the expected aliases. That probe is limited to the three known keys.
2. Open a separate profile as the restricted user and repeat. Expect 403 or 404 on each request GET. For comment GET, JSM may return 403, 404, or an empty final response for an inaccessible thread. Confirm that each of the same records had comments in the agent baseline. A 401 is an authentication failure. A successful request GET or a restricted comment page containing any items fails the access check. If the page never loads for the restricted actor, capture that separately and leave the REST denial unverified. Stop before writes if the gate is unsafe or ambiguous.
3. On the wiki-enabled installation, confirm S's historical result matches the old published version, current S has the replacement without the obsolete line, and latest D is accessible with the expected obsolete line. The probe expects short plain synthetic paragraphs in the storage body. Open the pages privately to corroborate the version numbers. Missing linkage or unreadable content leaves `page` unselected.
4. With the storage action authorized, click **Run 20 storage attempts** once. Expect 20 attempts, one successful create, 19 confirmed conflicts and a retained value equal to the winner. This keeps one synthetic marker in development KVS. An API error, throttling, multiple successes or missing winner makes the test inconclusive. Keep the marker until Person 1 authorizes cleanup. Send P03 the SDK version and sanitized result. Concurrent View updates and persistent production claims are P03's tests.
5. Approve the exact fixed message and private destination for each twin separately. Record the initial JSM public count and actual workflow status for the target and B. On the corresponding **Review** screen, confirm the visible text and JSM recipients, then click **Approve this reply** once. Expect a new public comment whose returned ID, body and author agree with the subsequent complete history read. Independently compare JSM ID, visibility, count and workflow status immediately and after the site's automation completes. Capture a pending or delayed transition as unresolved. B must remain unchanged. If the closed twin is blocked or reopens, preserve that result and use the separately approved open twin to consider `open-only`. Treat a disconnect, uncertain result or failed history read as requiring manual reconciliation. The probe keeps the reservation even after POST failure and a repeated click cannot trigger another send. Use a fresh approved twin for a separate trial.
6. Record alias, role, version, UTC timestamp, status before and after, public count before and after, an alias for the public ID plus whether the IDs matched, response status and any automation delay. Crop/redact site URLs, request and account IDs, private bodies, browser profile and other tenant data before saving screenshots. Capture development SDK and scope versions separately from the local fixture build ID.

Reserve real workflow sends using the v1 installation + stable withdrawal + request key identity. The disposable probe uses a separate one-shot key for each synthetic issue. Production delivery needs the frozen Store contract, stale-tab checks and reconciliation after a lost acknowledgment. No probe write validates P03 or B04.

## Check clean sharing separately

The development overlay is only for the synthetic site. In the Developer Console, inspect the existing app's ownership and contributor access, production version, distribution status, sharing controls, installed products and whether a license or Marketplace submission blocks an install link. A production release requires the owner's separate authorization, a clean candidate SHA and an account with production deployment rights. Changing to **Sharing** generates/enables an external installation route and requires app-management authorization. An external site admin then verifies that exact version on a clean site. Evidence of eligibility, link availability and a completed independent install are separate. [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/) · [Manage Forge apps](https://developer.atlassian.com/platform/forge/manage-your-apps/)
