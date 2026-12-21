# RecallOps

The [Jira global page](README.md) uses JavaScript and Forge UI Kit. UI code lives in `src/frontend` and server-side handlers in `src/resolvers`.

Validate permissions in resolvers. Never commit credentials or log customer data. Customer-facing corrections require human approval of the message and recipients.

## Validation

```sh
npm run lint
forge lint
git diff --check
```
