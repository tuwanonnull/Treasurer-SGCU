# Local budget project-code test

> Source review 2026-12-11: `copy-production.mjs` still reads the legacy root paths listed in `shared.mjs`; refreshing it after grouped cutover does not capture current grouped requests. Existing snapshots are fixtures, not proof of current production state. Review/adapt the copier before using it for a new production snapshot; see the [current data model](../../../docs/data/data-sources-and-schema.md).

This workspace uses a minimized production snapshot in a separate Firebase demo project, `demo-budget-codes`. It loads the production budget staff feature script and actual Firebase client SDK against local Auth and Firestore emulators. Production data is never written by these tools.

## Start

Prerequisites: the repository's Node dependencies, Firebase CLI, Java, and Playwright Chromium.

```sh
# Only when deliberately refreshing the production snapshot:
npm run budget-codes:copy

# Download the pinned frontend libraries once:
npm run budget-codes:prepare

# Build, start the emulators, seed a fresh copy and start the test page:
npm run budget-codes:local
```

Open <http://127.0.0.1:4193/#budget-approval-staff>. The test academic year is fixed to the latest year in the copied Project Status data. Starting the local environment does not read production. It resets only `demo-budget-codes`, initially to the 12-new-request scenario.

Auth uses port 9193; Firestore uses 8193; the CLI hub uses 4493 and logging uses 4593. The page signs into a local test staff account automatically. Account A and B use session storage so their identities remain separate even in two tabs of one browser. The page is bound to loopback, uses locally stored libraries, and its Content Security Policy permits connections only to itself and these two emulators.

## Preview before assigning codes

Click “รันรหัสโครงการ” to load a read-only preview of the proposed codes. The summary shows the academic year, all-round scope, additions, retained codes and skipped requests. Existing requests are in a collapsed details section. Cancel or press Escape while focused in the preview to leave without writes.

Confirming reloads the complete server data, Project Status codes and counters. If anything relevant changed, the page shows the refreshed proposal and asks for confirmation again. Each transaction also checks that the next code still matches the confirmed proposal; if another actor changes it during the run, remaining work stops and can be previewed again with the resume button.

## Scenarios

Use the toolbar reset buttons. Reset affects every open test tab; refresh other tabs afterward, and do not reset while a code run is in progress.

- **Original copy:** all original requests, existing codes, dates, amounts, statuses, round settings and organization mapping. Running codes should leave already assigned codes unchanged.
- **12 new requests:** original copy plus 12 clearly labeled copies without codes. Open account B, preview from both accounts, then confirm to check uniqueness and idempotency. If a refreshed preview has no pending additions, cancel to close it.
- **Over 1,000 requests:** original copy plus 1,005 synthetic copies. 1,002 already have unique test codes; the other three have old timestamps so they fall outside the latest 1,000 displayed rows. Running must still assign those three.
- **Source failure:** select the checkbox, then run in the 12-new-request scenario. Loading the local Project Status sheet returns a simulated error; no code should be written.
- **Partial failure:** enter `3` in the stop-after field and run. Three transactions commit against the emulator, then the harness injects an error before the next transaction. Clear the field and use “ทำต่อรายการที่เหลือ”; the first three codes must stay unchanged.

The injected faults exist only in this test harness, not in production code. The 1,000-record and partial-failure cases test complete reads and recovery without requiring a slow run of 1,000 fresh assignments.

## Automated browser checks

With the server running:

```sh
npm run test:budget-codes:local
```

This resets local data between scenarios, opens isolated browser contexts for the concurrent accounts, checks the actual emulator records, blocks all nonlocal browser requests and resets back to the 12-new-request scenario when finished. Results are saved under `.local/budget-code-test/test-results.json`.

## Snapshot handling

The export script uses only authenticated GET requests to three allowlisted production collections with field masks. It does not copy user profiles, applicant identities, email addresses, phone numbers, free-text request descriptions or project contact sheets. Published Project Status sheets are reduced to codes and organization names. Original document IDs, project names, financial values and code-generation fields remain for realistic tests.

Snapshots, downloaded libraries, generated emulator configuration, screenshots and logs live in the Git-ignored `.local/budget-code-test/` directory. The original timestamped snapshot is kept in addition to `snapshot.json`; test scenarios never modify either file. Copying production again is an explicit separate command. The snapshot is read from several sources sequentially, not an atomic cross-service backup.

Stop with Ctrl+C. Re-running the start command restores the selected default test scenario. Do not use the normal port 4181 preview for isolated code-write testing; this environment is on port 4193.
