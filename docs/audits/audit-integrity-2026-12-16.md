# Audit integrity changes — 16 December 2026

Business mutations and their audit events now share a commit for room bookings,
room/holiday management, borrowing requests (including stock adjustments), budget
request/round changes, project-code allocation, content edits/imports, staff
applications and permissions, temporary access, and organization catalog changes.
Existing dedicated server audit collections remain intact. General activity events
for budget requests/rounds and staff-year operations are now emitted on the server;
the corresponding duplicate browser events have been removed.

## Identity and consistency

- Browser transactions capture the signed-in UID once. Firestore validates the
  event UID/email against the authenticated token, and applies existing domain
  permissions to the business record. Names are display snapshots; the UI also
  shows the account identifier.
- Room approval stores `approvedBy`, `approvedAt`, `approvalMethod`,
  `statusChangedBy`, and `statusChangedAt` on the booking. Human actors cannot
  substitute another UID or rewrite an existing approval without a new approval
  transition. Booking rules require a new immutable, linked event in the same
  commit; clients cannot independently manufacture booking history.
- Scheduled personnel approval records `system:meeting-auto-approval`, source
  `scheduler`, the reason, and the before/after status in the same transaction.
- Room edits compare the loaded `updatedAt` with the current transaction snapshot.
  Repeated transaction attempts share an event ID. An ambiguous network response
  retains that operation ID for retry within the page session. This does not claim
  durable exactly-once form submission across browser restarts.
- Booking deletion uses a stable event ID and supports replay after a lost
  response. Deleted booking IDs must not be reused for a new entity. Other
  entities use per-operation IDs so temporary access records can be recreated
  and deleted again without colliding with historical events.
- Bulk catalog imports commit in chunks of at most 100 records, each with its own
  event. Earlier chunks remain committed if a later chunk fails. Other per-item
  imports similarly preserve history for each completed item.

## Data and visibility

Audit snapshots use field allowlists. Contact profiles, phone numbers, account
numbers and arbitrary full request documents are not copied. Browser transactions
also record changed field names so omitted values do not conceal which fields
changed. Existing logs are not rewritten or deleted.

Exact entity-ID search is applied in the Firestore query before pagination. Free
text search is explicitly labeled as filtering the current page. Changing filters
invalidates in-flight responses; clearing filters starts a fresh query. New indexes
cover `(entityId, timestamp desc)` in both legacy and grouped layouts.

The legacy `write` API remains for compatibility and visibly reports failure; it
is not an atomic mutation API. Current business callers use `mutate`, `mutateMany`,
`prepare(...).append(transaction, ...)`, or the authoritative server transaction.
Additional future mutation paths must use one of those rather than write data and
then call `write`.

## Validation and release

Run `npm run check`, `npm --prefix functions test`, `npm run test:audit:rules`, and
`npm run test:audit:grouped`. The latter generates the full migration-aware rules
before testing. Emulator tests cover rejection/rollback for missing or forged
booking events, ordinary staff approval, requester cancellation, approval-identity
protection, immutable logs, audited deletion, and concurrent scheduled approval.
Client tests cover stale edits, concurrent operations, redaction, failure rollback,
network-response loss/retry, bulk rollback, and finding history beyond page 1.
The existing staff-year and budget-year/round transaction integration suites also
exercise the changed server writers.

This change is not a production deployment or a backfill. Release the server
writers, indexes, browser assets, and rules through the repository's reviewed
release process. Server writers should be available before browser assets that
stop emitting duplicate server-backed events. Wait for indexes to become ready.
The booking rules intentionally reject older browser code that attempts unaudited
writes; users of an old page must reload. Deploying those rules before the new
browser code would temporarily block booking submissions/approvals.

The historical Ingorn booking has no recorded approver. These changes do not infer
or manufacture that identity. The scheduler gap and rule evaluation-limit issue
found during this work do not establish the cause of that historical missing log.
