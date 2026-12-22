# U03 follow-up · Production build and action slot

**PASS** on fixtures · base `main` 280361f87f23ce1d47ade19026e998f9ba943996 · branch `p3/u03-build-fix` · Refs #16. Found while building U04.

| Problem | Fix |
|---|---|
| The review screen could not compile for Forge. It imported the shared test IDs, which include the preview selector, and the production guard rejects that marker. The shared build did not show it, because no screen is wired in until P05 | Use two local IDs. A new test compiles the screen and compares them with v1 |
| The actions slot was called as a function, so a real actions screen would run its hooks inside the review detail. This did not crash in testing, but React advises against it | Render the slot as a component. The harness slot now uses a hook |

The new build test fails on the merged code and passes with the fix. U03 and U04 browser checks also pass together (25 tests, local merge, not committed). Commands and results are in `build-fix-verification.txt`. No visible change.
