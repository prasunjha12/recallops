# How recallOps runs

The installed app runs in Jira. The local preview uses synthetic services and independent in-memory state.

## Runtime paths

```text
Jira global page
  └─ Native UI Kit entry → Forge bridge → Forge resolvers → authorized Jira and Confluence reads
                                      └─ Forge KVS for recall history and delivery claims

Local browser on 127.0.0.1
  └─ Vite → React preview shell → named feature or placeholder
               ├─ Mock UI Kit and disabled bridge
               └─ Injected v1 Client → synthetic services → in-memory state
```

The [manifest](../manifest.yml) selects the [native UI](../src/frontend/index.jsx) and [handler](../src/index.js). The native entry also wires a read-only [discovery resolver](../src/resolvers/discover.js) and [delivery preview](../src/resolvers/delivery.js). Both use trusted installation and actor context. These bridge extensions leave the v1 client unchanged.

The [preview](../tools/base/preview.jsx) passes a synthetic context and scenario to [createFakes](../tools/fakes/index.mjs). Each instance has independent state, clock, counters and reply reservations. The temporary stub is used only if the shared module is absent. [Vite aliases](../vite.config.mjs) replace UI Kit and the bridge in the preview. The browser tests verify this local boundary. Native rendering needs a separate Jira check.

The [production build](../tools/base/production.mjs) uses esbuild on the native entries, checks resolved local imports and scans output for preview markers. Forge packages remain external. Vite refuses a production preview build. A successful local compile provides no evidence of a deployed version.

## Recall lifecycle

The [v1 inventory](../contracts/README.md) defines the interfaces shared by the fixture and native adapters.

1. **UI and authorization.** U01–U05 consume the injected client. P02 validates payloads and derives identity and installation from trusted context. It checks creator, project permissions and target access before returning data or acting.
2. **Source and scan.** P04 coordinates the recall lifecycle. B01 and B02 read Jira Service Management history and Confluence versions. B03 classifies public recommendations, warnings and later corrections. Unread targets leave coverage incomplete. Internal bodies must be discarded before classification or storage.
3. **Review and delivery.** P03 persists revisions and reserves sends by installation, withdrawal and request. B04 rechecks the draft, history and permissions after human approval of the exact message and recipient. A lost acknowledgment requires reconciliation before any further action.
4. **Verification.** A posted reply leaves stale copies open. Closure requires complete coverage and resolved findings. B06 independently checks outcomes. P05 binds the real services and demonstrates the workflow.

## Scope and recovery

Setup searches Jira by project and interval and can list possible copies in a Confluence space. The search excludes the source page. The reviewer selects up to ten requests and five copies. Manual guidance supports Jira only. Discovery returns candidates, while scanning classifies evidence.

[History](../src/frontend/history/scan.mjs) sends sequential scan commands with the same run ID and the latest saved revision and cursor. Leaving History stops further calls. An in-flight step may finish. Reload history before resuming.

The standard profile uses manual delivery. On configured installations, the server binds a five-minute preview to the reviewer, exact draft, request, reporter and recall revision. Approval triggers fresh checks and a durable claim before posting. An uncertain result requires reconciliation. Never automatically retry it.

See [modes](modes.md), [status](status.md) and [local replay](development.md).
