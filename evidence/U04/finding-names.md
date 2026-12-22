# U03 and U04 follow-up · Readable finding names

**PASS** on fixtures · base `main` 2ef0846a1ed0e6cd6e3986e25be06d5522e49827 · branch `p3/readable-findings` · Refs #16, #17

**Problem:** P04 generates finding IDs. The review and actions screens showed that ID first, so live rows and titles would start with a long random value. The fixtures use A, B and D as IDs, which hid it.

**Fix:** show the request key, such as `DEMO-1`, or `Page <id>` for a Confluence copy. IDs are still used for selection, commands and test IDs, so behavior is unchanged.

**Proof:** one new browser test per screen uses generated IDs. Both fail on the merged code and pass here. The U03 and U04 checks pass (27 tests), and all browser checks pass together with U05 (53 tests, local merge, not committed). Commands are in `finding-names-verification.txt`. The screenshots were regenerated.
