# คู่มือระบบจัดการโครงการ

> เส้นทางฐานข้อมูล: ชื่อ collection เดิมที่ใช้ในคู่มือนี้ต้องเทียบกับ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md) สำหรับ grouped-v1 / epoch 2 ก่อนใช้งานจริง สถานะ production อ้างอิง [บันทึก cutover](../migrations/production-migration-report-2026-12-11.md)

The `project-live-staff` page uses the site's existing Google session. The API verifies the Firebase ID token with revocation checks and reloads the Auth account on every request. Source review on 2026-12-11: this service handles year 2568; the designated head account is selected by `HEAD_EMAIL`. Active members of the shared system-admin registry can act as administrators. The original `ADMIN_EMAIL` fallback applies only before that registry is initialized. V2 additionally accepts secretary/assistant UIDs registered in `config.users`, subject to dataset-bound grants. Source support does not prove the deployed schema or any account's current access. See [authentication source](../../functions/project-live/auth.mjs).

The administrator can edit all available monetary inputs and statuses, inspect history, download backups, suspend/re-enable the treasurer and restore a verified live backup. Formula-derived amounts stay calculated. Project edits retain the actual administrator UID and display name. Access and restore operations are recorded separately in `system/audit/projectEvents`.

### Import new projects from Excel or CSV

The V2 project page includes a separate **นำเข้าโครงการใหม่** card for year 2568, available to the treasurer and administrators. Access management and restore remain administrator-only. It accepts `.xlsx` or UTF-8 `.csv`, up to 8 MiB and 100 nonblank project rows per import. Select the worksheet, check the preview, enter a reason, then confirm. This creates new projects only; it never updates an existing project.

Use B–O in the workbook's original order, including blank separator G. A full sheet beginning at A or an export beginning at B is supported. Include column-letter headers B–O or the corresponding project headers; the downloadable CSV template uses Thai field names. Dates accept Excel serial dates, ISO dates, or day/month/four-digit-year (Buddhist years are converted). Budget values accept decimal baht and properly grouped thousands separators. Keep project codes as text to preserve leading zeros. D must contain a supported HTTP(S) document link; Excel hyperlinks use their stored target without fetching it. XLSX formula cells use cached values, with a notice to verify them; the reader does not calculate formulas or refresh external sources.

The file is parsed locally. Only the selected B–O data is sent to the API for validation. Errors identify the source row and column. Duplicate codes within the file or existing dataset, invalid dates, statuses and amounts block the whole import. `/import-save` rechecks active treasurer or administrator access, active dataset, normalized preview hash and unique code reservations inside one Firestore transaction. It writes projects, code reservations, per-project `record-import` audit entries, overview and count together. Subsequent uploads or concurrent imports cannot overwrite an existing code. Transfer, loan and closure inputs remain blank; new projects have no assigned assistant until explicitly assigned. The existing backup format includes imported records and audit events.

Local demo: `http://127.0.0.1:4175/?records=2&role=admin`. Demo imports exist only in server memory. Verification: `record-import.test.mjs`, `tools/tests/test-project-import-file.mjs`, `test-project-import-store.mjs` (isolated project emulator), and `test-project-import-ui.mjs` (preview browser).

## Runtime versions

`functions/project-live/service.mjs` selects v1 (`projectDatasets`) or v2 (`projectRecordDatasets`) from `recordSchemaVersion`. V2 stores individual projects, requests, followups and audit records; routes include `record-preview`, `record-save`, `record-approve`, `record-reject` and `followup-add`. Use the matching backup format (`SGCU-record-backup` version 2 for v2), not a v1 fixture. The project management API is separate from the CSV-based public Project Status page.

## Data and authorization

`projects/2568/settings/runtime` points to the active dataset and a private source object. The service checks the shared system-admin registry through `readSystemAdminAccess`; after that registry is initialized, its active grant controls administrator authorization. The legacy project-admin document is only a fallback before initialization. Dataset-bound member grants live in `projects/2568/members/{uid}`. See [system-admin access source](../../functions/system-admin-access.js) and [project service](../../functions/project-live/service.mjs). Client Firestore access remains denied. Never put these documents, source files, credentials or backups in static assets.

The approved original 407-project candidate is immutable and integrity checked. Its snapshot SHA-256 is `fefaef67f6001f35acb2f56adebbabcb27824ba852d93c8580760447a4f3a869`. Current balances remain in the existing live dataset; deployment does not import, reset or overwrite them. Trial checkpoints are not accepted as live backups.

Restore first saves and reads back a safety backup, restores into a new inactive dataset, then atomically switches the active pointer and grant. It rejects concurrent financial changes after the safety backup, preserves suspended access and retains the previous dataset. Old project versions cannot be committed after restore. A failed restore can leave an inactive dataset for investigation; it never silently becomes active.

## Cloud deployment

Node.js 22 is required. For the current grouped production layout, build and verify the [migration release](../migrations/production-release-guide.md), then deploy through its reviewed deployment overlay. Do not deploy `projectLiveApi` or `projectLiveBackup` directly from the repository baseline; the root predeploy guard blocks that path.

Both functions use Singapore (`asia-southeast1`), minimum instances 0, maximum 1. The Bangkok location was rejected by the project Cloud Functions API; the private storage bucket remains in Bangkok. Deployment image cleanup retains 30 days of build artifacts; it does not delete project data or backups. Usage, storage and scheduler charges follow the project's billing plan.

The dedicated bucket `sgcu-project-private-departmentwebsite-5aec1` uses uniform bucket access and enforced public access prevention. It is separate from the Firebase client Storage bucket. The source and backup objects are create-only. The deployed service account needs access to this bucket, Firestore and Firebase Auth.

`projectLiveBackup` runs at midnight and noon Bangkok time. A successful upload is downloaded and validated before writing `projects/2568/backupStatus/latest`. Failed jobs retain failure status and retry. The first cloud backup was verified on 2026-11-14 at 06:46:28 UTC: 407 projects, zero financial audit events, checksum `2ea689657c13b9587b89fd1a7d9f16679facc2ed9716eea35fef0f048a6a4770`. It is an off-device copy in the same cloud project, not an independently administered disaster-recovery account.

The frontend API URL is configured in `web/js/core/app.config.js`. Publish the website only after deploying and checking the API. Public assets exclude server code and Emulator exports; the service worker excludes authenticated and `/api/` requests.

## Project detail navigation

Selecting a project opens a full detail page inside the staff workspace, with horizontal section navigation below the project heading and full-width details. Summary cards reuse the Project Status card styling, and the horizontal pill tabs follow Project Overview. Section editing opens in a centered native dialog on desktop and a bottom sheet on mobile, with an internally scrolling form and viewport-aware height; closing it keeps the draft available until the user saves or leaves the detail page. The read-only page stays full width. The back button restores the current list filters and scroll position; browser Back/Forward and unsaved-edit confirmation are supported.

A direct link uses `?project=<id>&projectCode=<code>#project-live-staff`, with optional `projectTab=01|03|04|05`. The entry code and authenticated API permissions still apply. The code narrows the search; the exact authorized project ID determines the match, with a paginated fallback if the code has changed. Saving or approving a record keeps its detail open even when it no longer matches the list filter.

For local verification, start `npm run preview:projects`, then run `node tools/tests/test-project-detail-page.mjs`. This uses the preview's in-memory sample data and covers both record versions, routing, filters, drafts, saves, approval, missing records, access denial, and mobile layout.

## Verification

```sh
npm run check
npm run build
npm --prefix functions test
GCLOUD_PROJECT=demo-project-pilot FIRESTORE_EMULATOR_HOST=127.0.0.1:8187 node tools/tests/test-project-live-web.mjs /absolute/private/approved-candidate-directory --browser
```

The integration test creates isolated Emulator documents and deletes only its own fixtures. Browser testing uses a shared-auth stub and blocks external network access; it does not replace real Google-login acceptance testing. Verify the applicable authorized roles on the published site without making test balance changes.

## Rollback

Disable `projectLive.enabled` and republish to hide the main-site entry. Revoke system-administrator access through the current system-admin management flow; changing the legacy project-admin document alone does not revoke an active grant in the initialized shared registry. Do not delete datasets or reset grants to roll back a frontend release. Existing local tooling fixed to `year2568-initial` must be pointed at the active dataset after a cloud restore. Preserve verified backups and the immutable source.

## Release workflow

User preference (2026-11-14): keep the project menu in staff navigation only, on both desktop and mobile. Develop on a feature branch, test the actual affected user flow and run the applicable checks before merging into `main`. A push to `main` publishes the website; production must not be the first place a change is tested.

## Database grouping status

Production uses grouped-v1 / epoch 2 according to the [11 December 2026 cutover record](../migrations/production-migration-report-2026-12-11.md). The legacy-default adapter remains in the baseline source; resolve production paths through the reviewed release and [current data model](../data/data-sources-and-schema.md). The [project migration rehearsal](../migrations/database-projects-rehearsal.md) records the earlier marker/freeze contract, v1/v2 parity tests, runtime backup checks and operational limits.

Project record field D accepts legacy single document URLs and a typed list of document links (project, date change, purchase change, other). Each link has an optional title and an HTTP(S) URL; the API validates up to 20 links. Lists use a JSON string in the existing field so record permissions, approval requests, audit changes, and backups use the same flow. Release the API and editor together when enabling this format.

Followup copy text uses the supplied AP/AV wording. AP requires AZ = รอส่งเอกสารปิดโครง; AV requires AQ and AZ = ส่งให้ชมรมกลับเพื่อแก้ไข or ชมรมรับเอกสารแก้ไข. Both require a known AW <= 14 (including overdue projects). Legacy AL/AR TRUE and recorded closure/revision followups select the corresponding repeat message independently. Assistant account IDs resolve to display names, and copying preserves paragraph breaks. Missing dates or ineligible statuses show no copyable message.

## Work queue and budget overview

The staff list includes a role-specific work chart and an approved-budget chart. Chart totals cover every authorized project matching the filters, not just the current page. Selecting a work category filters projects before pagination; one project can contribute multiple work items. Assistants only see tasks assigned to their account. Review stages are explicit per role, and followup tasks verify the due-day/status conditions as well as API eligibility so older generic AP/AV messages do not create false tasks.

Run `node tools/tests/test-project-work-items.mjs` for classification checks and `node tools/tests/test-project-work-queue.mjs` against `npm run preview:projects` for role-specific counts, drilldown, pagination, and responsive checks. Preview organization and budget samples are isolated from production. The entry-code bypass is preview-only.

A Pages push publishes frontend assets only. The editor follows the server-provided field types: an older API retains the single-URL document input until the updated API is deployed. New multiple-link validation and followup wording require the matching backend release.

## Upgrading the record editor without changing existing balances

`prepareRecordUpgrade` validates a current V1 backup and complete per-project metadata, preserves its audit events in order, and produces a validated V2 backup. It rejects missing metadata, outstanding legacy requests, changed historical accounts and any monetary difference. Imported records retain `financeBasis` so blank amounts, loan eligibility and original percentage precision use the existing financial rules; an explicit edit replaces the relevant imported basis. Unassigned reviewers retain their original display name without inventing account ownership.

`activateRecordUpgrade` switches only to an inactive, verified dataset. Its transaction checks the current configuration, original dataset revision, candidate checksum and overview before preserving existing member grants and switching the active pointer. Concurrent legacy edits require a fresh backup and preparation. Keep the original dataset and verified backup; do not reset data to the preview fixture.

Validate an upgrade in isolated project emulators with `tools/tests/test-project-record-upgrade.mjs BACKUP METADATA REGISTRY`. `tools/tests/test-project-production-shape.mjs CANDIDATE_BACKUP` checks that all four tabs use the preview editor across desktop/mobile and light/dark themes; its API is local and read-only. Private inputs and release evidence belong outside published assets.

Production activation evidence for 16 December 2026 is recorded in [the V2 rollout report](../migrations/project-record-v2-rollout-2026-12-16.md).
