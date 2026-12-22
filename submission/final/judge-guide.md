# Try recallOps

recallOps finds where outdated support advice was given, so your team can correct it. In this test you withdraw one bad instruction. The app should flag the reply that gave it and ignore a reply that warned against it. With Confluence, it also keeps an outdated page copy open until it is fixed.

**Grey bars instead of the app?** Your network may be blocking `*.cdn.prod.atlassian-dev.net`, where Atlassian serves Forge apps. Reload once, then try another network or turn off your VPN.

## What you need

- An Atlassian Cloud test site with Jira Service Management. Confluence is optional.
- **Test data only.** Use dummy requests that you create yourself, with no real customers, participants or shared organizations on them. Public replies can send email to whoever raised the request.
- One account that is a site admin and a Jira Service Management agent. Use it for every step. recallOps counts only your own replies as agent advice.

## 1. Install

1. Open the installation link from our entry, choose your test site and approve the permissions.
2. In Jira, open **Apps → recallOps** and allow access if asked.
3. To test page copies, connect Confluence to recallOps in your site's **Connected apps** settings. Or skip Confluence and use **Enter manually** in step 3.

## 2. Add test data

In a test service project, create two requests with yourself as the reporter. Reply to each with **Reply to customer**, not an internal note.

| Request | Your reply | Then |
|---|---|---|
| First | `Disable automatic sync and refresh manually every 24 hours.` | Close the request |
| Second | `Do not disable automatic sync.` | Leave it open |

**With Confluence only:** create two pages in one space. Put only this sentence in the body of each, as plain text, and publish:

`Disable automatic sync and refresh manually every 24 hours.`

Then edit the **first** page so its body says only this, and publish again. Leave the second page as it is.

`Keep automatic sync enabled and run Sync Check.`

## 3. Start a recall

1. In recallOps choose **Start a recall**.
2. Paste the link to the first page, enter withdrawn version `1` and choose **Compare versions**. Both sentences appear.
3. Enter affected version `4.2`.
4. Enter your project key and both request keys. Paste the link to the second page under **Copy page IDs**. Leave **Space ID** empty and keep the dates.
5. Choose **Start recall**.

**Without Confluence:** choose **Enter manually**, type both sentences and version `4.2`, then add the project and request keys.

## 4. Scan and review

Open **History**, choose **Start scan**, then **Resume scan** until coverage is complete. Each step usually takes about 10 seconds.

| Item | Expected result |
|---|---|
| First request | **Ready for approval**, even though it is closed |
| Second request | **Excluded**, because the reply warned against the step |
| Second page (Confluence only) | **Needs review**, because it still has the old advice |

**Close recall** stays unavailable while anything is unresolved.

## 5. Correct the customer reply

1. In **Review**, open the first request and choose **Review and approve text**, then **Approve text**. The app records your approval and sends nothing.
2. In Jira, post the approved text on that request with **Reply to customer**:

   `Correction to our earlier guidance: Keep automatic sync enabled and run Sync Check.`

3. Back in recallOps choose **Check for a public reply**. The request changes to **Corrected earlier**, and the app will not suggest a second message.

## 6. Fix the page copy (Confluence only)

If you used **Enter manually**, skip to step 7.

1. In **Review**, open the page and choose **Verify updated page**. It is refused, because the page is still wrong.
2. In Confluence, replace the sentence on the second page with `Keep automatic sync enabled and run Sync Check.` and publish.
3. Choose **Verify updated page** again. It changes to **Verified**.

## 7. Close the recall

In **History**, choose **Close recall**. The history is now read-only.

## Good to know

- **recallOps never messages a customer in this version.** A person approves the text and posts it.
- A public reply shows that the correction was posted, not that the customer read it.
- One recall covers up to 10 requests in one project and 5 pages in one space.
- Unclear wording, other people's replies and anything the app cannot read stay open for a person to decide.
- **Access denied?** Check that your account is an agent in that project and can open every request and page you listed.

When you finish, uninstall recallOps and delete the test requests and pages.
