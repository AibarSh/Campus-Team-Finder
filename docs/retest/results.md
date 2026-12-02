# Retest results: instructor feedback fixes

- **Date:** 2026-12-02
- **Tested build:** local dev build of branch `fix/instructor-feedback` (base `bd7e55b`), PostgreSQL 16, Mailpit test mailbox, Chrome
- **Not tested:** the deployed demo build. Repeat these cases there after deploy.
- **Automated:** backend 100/100 tests, frontend lint and build clean

| Case | Expected | Actual | Result |
|---|---|---|---|
| Open Edit profile from a completed profile | Editing title, section navigation, saved values | Title, 5 section tabs, saved values, no step counter | Pass |
| Edit one section and save | Change shows on Profile and survives reload | Study year changed, other values kept | Pass |
| Cancel | Unsaved changes discarded | Old bio still shown after reload | Pass |
| Reset request, registered and unregistered email | Same confirmation; mail only to the account | Identical text; 1 message vs 0 | Pass |
| Valid reset link | New password set, return to sign in | Success screen, then login page | Pass |
| Sign in after reset | New password works, old rejected | Old: 401. New: dashboard | Pass |
| Used link | Rejected, new link offered | Clear message and "Request a new link" | Pass |
| Expired link | Rejected, password unchanged | Same message; submit returned 400, password unchanged | Pass |
| Application accepted, then invitation | Role 1/2 | 1/2 | Pass |
| Invitation accepted, then application | Role 1/2 | 1/2 | Pass |
| Both accepted at the same time | Role 1/2 | 1/2 | Pass |
| Second student accepted; decision repeated | 2/2, two different students, count stable | 2/2, 2 students, stayed 2 | Pass |
| First-time setup, all 5 steps | Lands on dashboard, values on Profile | All entered values shown | Pass |
| Edit two sections in one save | Both persist after reload | Removed skill and cleared link stayed removed | Pass |

Accounts: one team lead and two students. The expired link was generated with a past expiry rather than by waiting 30 minutes.
The one-spot cases were driven through the API; the 2/2 state was also checked on the Manage Team page.
A student filling two different roles is covered by `server/tests/routes/applicationsOneSpot.test.js`.

Screenshots are in `screenshots/`.
