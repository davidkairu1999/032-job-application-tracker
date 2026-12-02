# Project 032 report — Job Application Tracker

Report date: **2026-12-02**. Curriculum: Level 4 — Full-Stack Engineering. Product label: **Waypoint**.

## Delivery status

**PARTIAL — all local verification passed; source publication and matching remote CI pending.** Do not mark the project Implemented until its source release is verified. Personal learning remains pending; the project is not Completed.

| Release evidence | State |
| --- | --- |
| Intended source destination | `davidkairu1999/032-job-application-tracker`; publication pending |
| Verified application commit | Pending |
| Matching successful workflow | Pending |
| Portfolio/index synchronization | Pending; tracked separately in the consolidated batch report |
| Documentation review / personal walkthrough / independent change | Pending |

## Application scope and architecture

The application combines a React/strict TypeScript frontend, a typed runtime-validated API client, FastAPI/Pydantic HTTP contracts and owned/versioned SQLite persistence. Companies and application records include positions, optional validated source URLs, optional dates and plain-text notes. Search, company/status filters, a six-state pipeline, upcoming follow-ups, status history and confirmed deletion form the core workflow.

The backend separates models, database lifecycle, business operations and routes through an explicit application factory. Parameterized SQL, foreign keys, normalized company uniqueness and explicit transactions enforce relationships and state/history consistency. Status changes and history append atomically; repeated same-state requests produce no event. Follow-ups use an explicit half-open date window. The production frontend and backend share one loopback origin with Host/Origin and mutation-header checks.

See [architecture](architecture.md) for the exact lifecycle policy, date semantics, schema responsibilities and endpoint contracts. The implementation contains no application sending, email, reminders, scraping or personal application data.

## Verification evidence

| Area | Actual result |
| --- | --- |
| Backend tests and coverage | 110 passed; 400/419 statements (95.47%), 94/100 branches (94.00%), combined 95.18% |
| Backend lint/format/consistency/audit | Ruff lint/format and `pip check` passed; all 52 pins audited without known vulnerabilities |
| Packaging and fresh installed verification | No-isolation source/wheel builds passed; fresh isolated package verified through actual HTTP CRUD, repeat-safe status history and process-restart persistence |
| Frontend tests and coverage | 31 tests across three files passed; statements 239/250 (95.60%), branches 139/154 (90.25%), functions 88/95 (92.63%), lines 162/164 (98.78%) |
| Frontend install/lint/type/build/audit | `npm ci`, ESLint, strict TypeScript and production build passed; npm audit reported zero vulnerabilities |
| Real full-stack browser workflows | Seven tests passed in 8.2 seconds against the actual backend and SQLite database |
| Responsive/accessibility/screenshots | No document overflow, zero configured axe violations and keyboard checks passed at 375/768/1440px; actual screenshots captured and visually reviewed |
| Source publication and matching CI | Pending |

The [verification record](verification.md) reports measured coverage scope, audit findings and installed-package operations. Backend tests include synchronized competing status requests, injected history-write failures, URL/date negatives, boundary filters and foreign database/path preservation. CLI code is included in the coverage denominator but exercised separately from the unit suite. Frontend component tests use controlled responses; the browser suite proves successful API/database interactions separately. Publication remains pending.

## Documentation and demonstration

[README](../README.md) covers installation/startup and verification commands. [Architecture](architecture.md) documents decisions and contracts. [Learning guide](learning-guide.md) provides reading order, prediction/debugging exercises and interview prompts. [Demonstration](demo.md) provides the local workflow and actual [375px](screenshots/tracker-375.png), [768px](screenshots/tracker-768.png) and [1440px](screenshots/tracker-1440.png) screenshots. The captures show seven seeded applications plus an additional persisted test company, for five fictional companies. No public full-stack demo is claimed.

## Decisions and limitations

- All distinct supported status transitions are permitted for corrections and reopening; the allowed values remain constrained.
- Company name uniqueness uses normalized whitespace and Unicode case folding.
- Follow-up dates are planning data, not scheduled messages; terminal rejected/withdrawn applications are excluded from upcoming results.
- HTTP/HTTPS source links are validated and stored without server retrieval. Notes remain plain text.
- Local synthetic data only, no authentication and no public backend. Origin checks are not user authorization.
- SQLite serializes writes; editable-field updates use last-writer-wins behavior and the dataset is scoped to local use.
- Automated tests/audits support only their recorded scope and do not certify production security or full accessibility.

## Pending learning and résumé evidence

Personal documentation review, code walkthrough and independent practice remain pending. The reserved challenge is to **add follow-up completion and overdue filtering with persistent event history**. It remains unimplemented.

Draft résumé evidence, subject to personal review and source release verification:

> Built a React/TypeScript and FastAPI job tracker with SQLite persistence, atomic status history and consistent follow-up filtering; verified 110 backend tests, 31 frontend tests, seven real full-stack browser tests and installed-package restart persistence.

This describes verified implementation work. It does not claim that the learner independently authored every change, completed the reserved challenge or achieved personal mastery.
