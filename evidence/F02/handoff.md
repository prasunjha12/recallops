# F02 checkpoint for Codex Local

Person 1 · C2 · [Issue #2](https://github.com/prasunjha12/recallops/issues/2) · **Incomplete** · v1 fixtures only

Continue on `p1/f02` from this checkpoint. Run `git log -1 --format=%H -- evidence/F02/handoff.md` to identify it. The approved parent is `c6f89062d4ca6ea2b51408c5995f7c92695459aa`. Keep F03 independent and leave main untouched. The original 75-minute timebox runs from dispatch, approximately 23:52 IST Dec 21 to 01:07 IST Dec 22, 2026.

## Completed

Read issue #2 and its lockfile comment, repository instructions, shared brief, Person 1 plan, ownership and all v1 contracts. Verified F01 first. Reconstructed the signed GitHub merge from its exact parent objects and checked the resulting commit and tree against GitHub. No changes to contracts, app identity, runtime, global page, UI Kit or resolver.

- `package.json` and `package-lock.json` align Bridge 7.5.1-next.6 and Forge React 12.6.2-next.1 with the existing starter. Regenerated npm lock v3 using cached packages. Two scoped overrides keep legacy React 16 peer requests on the root React 18 version. Added Webpack, TypeScript, React DOM, types and Playwright Core as development dependencies. ESLint covers JS and JSX under src. The initial test runner discovers checks/*/*.test.mjs only.
- `.env.example` contains the eleven blank local operator fields. `.gitignore` excludes browser reports and test output.
- `evidence/F02/handoff.md` is a checkpoint. The final report remains outstanding.

## Verification and blockers

Node 24.24.0, npm 11.21.3. F01 passed before and after lock reconciliation. The explicit replay with `--test-isolation=none` and `npm run test:all` each showed the same 9 tests and 351 assertions, zero failures. Only F01 exists. Working checkout installation added 544 packages using the npm cache. All resolved URLs use the npm registry and all 544 entries include SHA-512 integrity. Dependency listing, ESLint and whitespace checks passed.

Shell DNS blocked direct GitHub, npm and Atlassian access. The GitHub connector worked. `npx playwright install chromium` failed resolving the registry. Local TCP listen returned EPERM. Installed Chromium and a separate offscreen browser probe failed at startup on restricted socket operations. No preview, screenshots or browser console evidence. Forge CLI 16.2.0 could not secure its read-only credential store. A retry using the existing account through the supported environment failed to fetch. Use a signed-in local CLI, never share credentials. No Atlassian writes, deployment or app installation.

## Continue

1. Re-read the issue and comments, AGENTS.md, CONTRIBUTING.md, README.md, docs/{shared-repo,person-1,ownership}.md and contracts/*. Use forge-app-builder. Preserve the registered manifest and existing resolver. Verify the single ID against the operator record. Confirm local Node 24 and rerun F01.
2. Revisit the cached development choices on a connected machine. Pin the full Playwright CLI/test runner for the requested npx command. Support upcoming Vitest JS tests alongside Node mjs checks. Implement the missing scripts, strict JS/JSDoc typecheck, isolated production build and guard against importing fixtures, examples, probes or preview controls. Extend lint coverage to new code.
3. Serve the local preview at 127.0.0.1:4173 with mock UI Kit boundaries. Use contracts/ui.mjs and contracts/README.md for six routes, ten scenarios, all 19 counters, reset behavior, named feature slots and ViewProps. Use only local stubs under tools/base until tools/fakes/index.mjs provides createFakes. Do not consume the parallel branch or implement F03.
4. Add checks/F02/check.test.mjs and browser tests that manage their own server. From a fresh clone run the full issue command list plus F01, npm run lint, git diff --check and path checks. Capture real screenshots, sanitized console output, versions, build ID and assertion totals. Write evidence/F02/report.md. Never claim fixture tests verify native Jira.
5. Keep all edits in issue #2 scope. Include only contributing agent trailers after a blank line. Push p1/f02 and open a PR against main referencing #2 when ready. Do not merge.
