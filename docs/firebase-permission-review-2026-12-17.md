# Firebase permission review — 17 December 2026

The staff application submission failure was reproduced locally using the rules
read from the production Firestore release (ruleset
`aa170643-df17-4e3f-96de-7c352f6b5d86`, updated 16 December 2026).
The emulator returned `PERMISSION_DENIED` with “maximum of 1000 expressions”.
Production was inspected read-only; the reported account's temporary access was
approved and active, and runtime writes were not paused (grouped-v1, epoch 2).
Private access details and the fetched rules are kept under `.local/`.

Both staff and organization representative application creation called
`signedIn()`, then called it again through `userUid()` and `userEmail()`.
For temporary external-email access, each call resolves the migration-aware
identity/grant policy. This exceeded the rule evaluation budget on the reproduced
staff submission, including its atomic audit event.

The fix keeps the initial `signedIn()` check and compares the applicant UID and
email directly with the authenticated token. Own-application reads check
ownership before evaluating the staff hierarchy. The domain/temporary grant
policy, required pending status, academic-year validation, and staff privileges
are unchanged.

Regression command: `npm run test:applications:rules`. It tests grouped temporary
accounts, grouped university accounts, and legacy temporary accounts; staff
creation with an atomic audit event; representative creation; own-document reads;
forged UID/email, approval status, invalid year, and expired-grant rejection.

Additional checks: `npm run check`, grouped temporary-account atomic audit rules,
`test-borrow-temporary-rules.mjs`, `test-auth-access-runtime.mjs`, and
`npm run build:release`. Emulator checks use synthetic identities and a demo
project, not production writes. This is targeted coverage, not a certification of
every Firebase workflow.

Production rules hotfix deployed on explicit user authorization at
2026-12-17 12:43 Bangkok time (05:43 UTC). Only the staff and representative
application create/read clauses changed, in their grouped and legacy matches.
Each changed block was checked against the verified release candidate; all other
live rules were retained to avoid including earlier unshipped audit changes.
The exact deployment artifact passed application, borrow-temporary, and
access-runtime emulator tests before deployment.

Published ruleset: `a372e3e2-d8bb-4eed-be43-9b1b5c38054c`.
Verified production source SHA-256:
`fd20e1105350c6254f4fa4b1fb178319ee402920721b03774f9cae396d87b73f`.
Runtime field values remained unchanged (grouped-v1 / epoch 2). No data, indexes,
Functions or website release was deployed. Evidence and the previous rules are
in `.local/firebase-permission-review/production-hotfix/`. The first runtime
comparison was sensitive to JSON key ordering; a subsequent deep-value comparison
confirmed unchanged values. User-session submission remains to be retried by the
requester; no synthetic application was written to production.

## Follow-up: staff room-status updates

The user's subsequent room-status error was reproduced using the deployed rules
for both university-email staff and temporary external-email staff. A status
update plus its audit event exceeded the 1,000-expression rule budget. This was
a separate rule path from the application hotfix.

`isStaff()` now reads the profile once and reuses its data for retention and role
checks. The temporary access helper resolves its path once. Audit authorization
selects either `signedIn()` for member events or `isStaff()` for staff events,
avoiding a redundant outer authentication check. Existing authorization conditions
are retained. The production audit schema was preserved rather than deploying the
unrelated, newer linked-audit policy. The source migration generator also retains
the profile optimization so a later release will not undo it.

The exact deployment artifact passed staff approval/rejection and admin cases,
plus atomic rejection of nonstaff, forged actors, inactive/missing/expired profiles,
and revoked/expired grants. Application, borrowing and access-renewal regressions
also passed. `npm run check`, release build and the full-source grouped atomic
audit suite passed.

Deployed at 2026-12-17 12:48:50 Bangkok time, ruleset
`7ed127dd-bb8f-43e5-a1c4-7667427e3ce7`. Read-back SHA-256:
`e01d2cc16d7ea6c0c3934fb9de4fa2b1779f3a212cbda09885eb540374289588`.
Runtime values were verified unchanged. No production business records or account
privileges were modified. Private evidence and prior rules are in
`.local/firebase-permission-review/booking-hotfix/`. Actual user-session retry is
still needed to confirm the user's specific booking succeeds.

The future linked-audit source also needed to avoid a second `signedIn()` inside
`isBookingStaff()`: both callers require a new immutable audit event in the same
commit, and that event checks the account's access. This source-only adjustment
was not added to the production hotfix, which retains the older audit policy.
The final full-source staff regression passes for both email types, including
revoked/expired grants; the grouped atomic-audit suite and `npm run check` pass.

## Shared permission evaluation repair

A new matrix reproduced 12 unexpected denials in 208 initial cases against the
previous production rules. Affected authorized flows included borrowing catalog
and stock writes, borrowing status changes with audit, and annual representative
review. The failure was reproduced with synthetic accounts, not inferred from an
individual user's profile.

`tools/migrations/optimize-permission-rules.mjs` now runs as part of generated
cutover/release rules. It resolves runtime, layout markers, staff profiles and
annual permissions once per helper; checks ownership before expensive account
access checks; avoids checking the same annual grant twice when the year is
unchanged; and uses token values directly in paths that already authenticated the
actor. Year changes still require both grants. Missing/invalid layouts, runtime
freeze, cohort freeze, retention and temporary-grant expiry retain their policy.
Production uses this same optimizer against the captured live rules, preserving
the existing audit schema and other unrelated policies. All 18 generated helper
blocks were compared with the verified release candidate before deployment.

Validation:

- 272 role/workflow cases per layout (544 total), covering university and external
  staff, head, admin, member, expired/revoked grants, inactive profiles and staff
  from another academic year. All expected allows succeeded and all expected
  denials were rejected. This does not assert a performance budget for rejected
  requests or certify every possible document shape.
- News, documents, room catalog, holidays, organizations, cache, email grants,
  positions, settings, borrowing catalog/stock/status, budget meetings/polls,
  budget settings/requests and representative reviews.
- Global/cohort freeze and invalid layouts; missing-runtime marker fallback;
  100-record atomic audited imports; cross-year authorization; external-account
  ballot/participation writes and rejection of another actor.
- Application, room staff approval/rejection, borrowing temporary access and
  renewal regressions against the exact production overlay.
- `npm run test:permissions:rules` against the newly generated source rules,
  including the newer atomic audit/scheduler tests; `npm run check` and
  `npm run build:release`.

The reusable suite is wired into the local workflow definitions for static CI and
Pages publishing. The workflow changes take effect on GitHub after this change is pushed;
the rules deployment is independent. The production overlay
and prior release are saved in `.local/firebase-permission-review/shared-permissions/`.
No accounts were given additional roles and no business data was migrated.

Shared fix deployed at 2026-12-17 13:02:31 Bangkok time, ruleset
`04c3cb84-48db-4ddf-a0c6-6a3d78b10cc6`. Production read-back matched the tested
SHA-256 `772722d5a68f493ea0f89b1a14816a3604d2555cd92dc7e4062f41ce7030a730`.
The runtime document remained unchanged (grouped-v1, epoch 2). No indexes,
Functions, Hosting or website files were deployed as part of this rules release.
