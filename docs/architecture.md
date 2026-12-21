# How recallOps runs

Two entry paths share a repository. Only the local preview currently runs recall scenarios.

## Implemented at foundation acceptance

```text
Jira global page
  └─ Native UI Kit entry → Forge bridge → getText resolver → greeting

Local browser on 127.0.0.1
  └─ Vite → React preview shell → named feature or placeholder
               ├─ Mock UI Kit and disabled bridge
               └─ Injected v1 Client → synthetic services → in-memory state
```

The [manifest](../manifest.yml) selects the [native UI](../src/frontend/index.jsx) and [handler](../src/index.js). The [starter resolver](../src/resolvers/index.js) still logs its request. Keep customer data out of this path and remove that logging before handling real requests.

The [preview](../tools/base/preview.jsx) passes a synthetic context and scenario to [createFakes](../tools/fakes/index.mjs). Each instance has independent state, clock, counters and reply reservations. The temporary stub is used only if the shared module is absent. [Vite aliases](../vite.config.mjs) replace UI Kit and the bridge in the preview. The browser tests verify this local boundary. Native rendering needs a separate Jira check.

The [production build](../tools/base/production.mjs) uses esbuild on the native entries, checks resolved local imports and scans output for preview markers. Forge packages remain external. Vite refuses a production preview build. A successful local compile provides no evidence of a deployed version.

## Planned integration

The [v1 inventory](../contracts/README.md) defines the interfaces used by fakes today and by the planned production adapters.

1. **UI and authorization.** U01–U05 consume the injected client. P02 validates payloads and derives identity and installation from trusted context. It checks creator, project permissions and target access before returning data or acting.
2. **Source and scan.** P04 coordinates the recall lifecycle. B01 and B02 read Jira Service Management history and Confluence versions. B03 classifies public recommendations, warnings and later corrections. Unread targets leave coverage incomplete. Internal bodies must be discarded before classification or storage.
3. **Review and delivery.** P03 persists revisions and reserves sends by installation, withdrawal and request. B04 rechecks the draft, history and permissions after human approval of the exact message and recipient. A lost acknowledgment requires reconciliation before any further action.
4. **Verification.** A posted reply leaves stale copies open. Closure requires complete coverage and resolved findings. B06 independently checks outcomes. P05 binds the real services and demonstrates the workflow.

P01 determines which live modes are supported. Until those decisions are recorded, use fixtures only. See [status](status.md) for the release gates and [development](development.md) for local replay.
