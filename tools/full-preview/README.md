# Full-site local preview

> Source review 2026-12-11: this fixture preview copies baseline rules and enables local HTTP handlers, including retention. It does not reproduce the grouped production release or prove that those handlers are deployed. Use the [release guide](../../docs/migrations/production-release-guide.md) for production scope.

Run `npm run preview:full`, then open http://127.0.0.1:4298/#account-work.

The preview serves the current built website, including all 29 page views, production navigation and role guards. The top bar selects a demo account or page; selecting a page switches between normal and staff mode as needed. Local demo accounts skip the terms/privacy prompt using preview-origin browser storage; the original documents remain available through the account link. Production consent checks are unchanged.

Local services are isolated under `demo-sgcu-full`: Auth 9120, Firestore 8320, Functions 5020, website 4298. These ports must be free. Preparation copies the current rules and HTTP function modules into `.local/full-site-preview`; no scheduled jobs run. A restart seeds fresh fictional accounts and records. Nothing is deployed.

Accounts: system admin, treasurers for 2568 and 2569, staff nearing expiry, expired staff, a general account with organization representative rights, and anonymous browsing. The general account can exercise the budget request form. Staff renewal uses the actual HTTP endpoint and Firestore transactions. All accounts and credentials are local fixtures; the bar signs in through Auth Emulator.

Project management uses the existing in-memory project fixture, not a production Storage source. Other features use the local database; pages without sample records show their normal empty state. External notification delivery, production files, Google OAuth, and real backups are not part of this preview. Public font/library downloads are permitted; client database traffic is restricted to local emulators by CSP.

`node tools/full-preview/test.mjs` checks navigation to all 29 pages, demo login/profile readiness, staff renewal across two accounts, and mobile overflow. Run it against a fresh preview since it renews the demo member's position. This is a navigation/integration smoke test, not exhaustive coverage of every form on every page.
