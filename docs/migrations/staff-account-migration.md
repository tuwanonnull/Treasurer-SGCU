# Staff accounts by UID

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

## Model and rollout status

`staffAccounts/{firebaseUid}` is the account-centered view. Each account has:

- `positions/{stableId}`: one assignment per source application (or legacy position code), with its own academic year, code, access-page snapshot, source application ID and assignment state.
- `applications/{originalApplicationId}`: original application data, including requested versus approved position, academic year, status, reviewer and timestamps.

The stable assignment ID is a hash of the source application ID, falling back to the original code only when no source application exists. Editing a linked position does not change its identity. Positions from separate applications/years are never merged by title.

This rollout is **additive, with legacy authority retained**. `staffProfiles` and `staffApplications` remain intact, and the existing `staffYears` service continues to authorize and atomically update them. Existing clients, annual service grants, other applications and the live website therefore retain their current behavior. The new account document explicitly records `compatibilityMode: legacy-authority`. It is not yet the sole source of authorization or a new mutation API.

## Identity and data preservation

Migration resolves each email against Firebase Authentication and requires every nonempty application UID to match the resolved account. Conflicting email/UID, year/code, duplicate position keys or missing stable IDs stop migration. Missing academic years are kept as null; they are not guessed from the current year. Recognized old position codes can supply their encoded year.

Only actual assignments from the profile populate the position collection. An old approved application never recreates an absent grant. Removed assignments are retained as `assignmentState: removed`; deleted source applications are retained as `deletedFromLegacy: true` after synchronization. Historical deletions that occurred before the first snapshot cannot be reconstructed by this migration.

Raw legacy documents and Firestore timestamps are backed up in private `.local/staff-account-migration/<timestamp>/` reports, outside Git. Existing account children are also backed up on subsequent runs. No legacy source document is modified by this migration.

## Synchronization and deployment boundary

Firestore in this project's `asia-southeast3` location rejected Eventarc trigger deployment. Synchronization therefore uses two supported paths:

- `staffYears` synchronizes up to three affected accounts after its successful authorized transaction. Larger batches and transient sync failures are covered by the sweep; they do not invalidate a committed mutation.
- Scheduled `syncStaffAccounts` runs every five minutes. It compares document update-time fingerprints for source profiles/requests and only synchronizes changed accounts. The previous fingerprint map identifies deletions as well. Repeated runs read current source data transactionally and cannot replay an old grant.

Permanent identity/data problems go to `staffAccountMigrationIssues` for review. The source collections are never written by synchronization. New applications created directly by clients can take up to one scheduled interval to appear in the account view; the existing application UI continues to read its live source collection immediately.

New Firestore rules allow account owners and the existing staff readership to read the account view; all client writes are denied. The view grants no additional permissions. The legacy year-scoped mutation checks remain authoritative.

The user explicitly approved publication on 2026-12-09. Account read rules and the scheduled synchronization backend were deployed, and the staff review view is connected to production UI and the existing year-authorized mutation services. Legacy year-scoped mutation authorization remains authoritative; this is not a UID-only write cutover.

## Commands

Read-only preflight with private backup:

```sh
node tools/staff-accounts/migrate.mjs --project=departmentwebsite-5aec1
```

Additive copy and per-account source/content verification:

```sh
node tools/staff-accounts/migrate.mjs --project=departmentwebsite-5aec1 --apply
```

Read-only content verification against current source:

```sh
node tools/staff-accounts/migrate.mjs --project=departmentwebsite-5aec1 --verify
```

Apply refuses to start if preflight finds issues or unmatched applications. Each account is transactional; a later failure can leave earlier accounts copied. The operation can be rerun without duplicate position/request records. A changed source during verification requires a new sync/verification; never bypass mismatches.

## Validation

- Pure model tests cover multiple years, stable identity across edits, UID/year collisions, revoked grants and legacy shape conversion.
- Isolated Firestore emulator covers dry-run, repeated synchronization, removal/deletion history, stale-event delivery, identity conflict and owner/outsider/client-write rules.
- Full-site preview groups current staff by account, lists all position years/codes, and exposes a position selector before a per-assignment action. Pending requests remain separate actionable requests.
- Production UI grouping now prefers applicant UID and includes academic year in the assignment picker. Existing email fallback is retained for old records without UID.

## Rollback

Before new readers are enabled, disable the scheduled sync job and the post-commit account-view synchronization to stop account-view updates. Legacy collections continue serving the existing application unchanged. Keep the new collections and backups for inspection; do not delete source records or restore authorization from an old snapshot. A future conversion to UID-only writes is a separate cutover requiring changes to all legacy consumers.
