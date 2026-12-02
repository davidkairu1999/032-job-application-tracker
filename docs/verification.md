# Verification record

Record date: **2026-12-02**. **PASS — local verification and the published application release.** Public ownership, published source and matching successful remote CI were verified for the application commit below. Tests use synthetic records and isolated databases. At this application-release checkpoint, portfolio and master index synchronization were pending; subsequent integration is tracked separately in the consolidated batch report.

## Required local checks

| Check | Result |
| --- | --- |
| Backend Ruff lint and formatting | Passed; 14 Python files checked |
| pytest | 110 tests passed in 2.58 seconds |
| Backend statement coverage | 400/419 statements, 95.47% |
| Backend branch coverage | 94/100 branches, 94.00% |
| Combined backend coverage | 95.18% |
| Python dependency consistency | `pip check` passed |
| Fully pinned Python dependency audit | All 52 runtime/development/build pins audited; zero known vulnerabilities |
| Source distribution and wheel build | Passed with `python -m build --no-isolation` |
| Clean installed-wheel HTTP/restart verification | Passed in a fresh isolated environment |
| `npm ci`, ESLint and strict TypeScript | Passed; 207 packages installed, 208 audited |
| Vitest/React Testing Library | 31 tests passed in three files |
| Frontend statement coverage | 239/250, 95.60% |
| Frontend branch coverage | 139/154, 90.25% |
| Frontend function coverage | 88/95, 92.63% |
| Frontend line coverage | 162/164, 98.78% |
| Production build and npm audit | Passed; zero reported vulnerabilities |
| Real full-stack Playwright suite | Seven tests passed in 8.2 seconds |
| Responsive/keyboard/axe checks at 375/768/1440px | No document overflow; zero configured axe violations; keyboard checks passed |
| Actual screenshot capture and visual review | All three viewport captures completed and visually inspected |

The [README](../README.md#verify) provides the complete verification commands. Backend checks ran with Python 3.12.14; the frontend used Node 24.22.3. Backend coverage includes the `tracker` package and its CLI module. Its 19 CLI statements and six branches were not executed in the unit suite; all other modules reached 100% within the measured scope. The separate installed-package check exercises the CLI but does not alter unit coverage. Frontend V8 coverage includes source components/client/helpers, excluding the entry point, test setup and environment declaration. Raw totals are in `frontend/coverage/coverage-summary.json`. Coverage describes executed code and does not guarantee correctness.

## Verified backend scope

Backend tests cover normalized company uniqueness, application relationships, valid/invalid URL and date inputs, every supported lifecycle state, initial history, same-state no-ops, atomic rollback, synchronized competing requests, shared filters, follow-up boundaries and persistent reopening. An injected history failure verifies rollback for create, full update, status change and seeding. Two synchronized HTTP requests for the same status verify that both succeed with exactly one transition event. Database/HTTP checks include foreign WAL database preservation, unsafe paths, ownership/version/schema rejection, Host/Origin validation and request content type.

Independent source review found that Unicode URL normalization could expand a valid-length input beyond SQLite's column limit. The backend now validates length after normalization as well as before it; a regression test confirms HTTP 422 and no stored application for the oversized normalized URL. Review also checked shared filter semantics, half-open dates, history ordering, same-state timestamps, URL schemes/credentials and loopback boundaries.

## Browser verification scope

All seven browser tests passed against the production frontend, actual FastAPI backend and a disposable SQLite database. They cover company/application creation, editing and reload persistence; validated URLs/dates; persisted status/history and a repeated same-state request that retains two events; confirmed deletion; filtered pipeline/table consistency; half-open follow-ups with terminal-status exclusion; and request failure/recovery. Three tests target responsive layout, keyboard interactions and axe checks at 375, 768 and 1440px. The narrow-screen table scrolls inside its region without overflowing the document.

Successful workflows use the real API and database. Intentional request failures are used only to exercise recovery. Component tests use controlled API responses for runtime validation, drafts, dialogs and retry paths; they are not presented as database integration tests. Source review also corrected a status notice that previously inferred server history from stale client state; the interface now displays a neutral confirmation and refreshes authoritative history.

The actual full-page screenshots are `docs/screenshots/tracker-375.png` (375 × 3130), `tracker-768.png` (768 × 2476), and `tracker-1440.png` (1440 × 1651). All three were visually inspected. They show the seven seeded applications and five fictional companies: the browser workflow created an additional company and removed its test application, while the company persisted. This is the actual captured state, not a pristine-seed claim. See [demonstration](demo.md#screenshots).

Vite reported JavaScript 329.36 kB / 99.13 kB gzip and CSS 18.31 kB / 4.94 kB gzip for the verified production build. These are build artifact sizes, not live network measurements.

## Installed-package verification

The installed-wheel verification passed using a fresh project-local environment. Python `-I` confirmed the imported package came from that environment's `site-packages`, outside the source directory, and `pip check` passed. The actual loopback HTTP workflow created a company and application, changed saved to applied, repeated applied without an additional event, restarted the server against the same SQLite file, verified the application/history and follow-up summary, updated notes and status through `PUT`, then deleted the application and confirmed an empty list/summary. Only owned processes and temporary resources were cleaned up.

Built artifacts are `backend/dist/project100_job_tracker-1.0.0.tar.gz` and `backend/dist/project100_job_tracker-1.0.0-py3-none-any.whl`. Backend raw results are in `backend/coverage.json` and `backend/audit.json`; generated coverage/package outputs are local artifacts. See the workflow artifact paths in [CI](../.github/workflows/ci.yml) for remote evidence once a run succeeds.

## Evidence and limits

Generated coverage, audit, browser and package outputs support the recorded results. Screenshots must depict the functioning production frontend connected to the local backend. Source review and automated checks are not security certification or complete accessibility conformance. Audit results concern known advisories available when run.

## Publication checkpoint

| Evidence | State |
| --- | --- |
| Public repository and ownership | [davidkairu1999/032-job-application-tracker](https://github.com/davidkairu1999/032-job-application-tracker), authorized ownership and public visibility verified |
| Verified application commit | [`8d22543137e30a895a391aff7777e4bd6268f9c5`](https://github.com/davidkairu1999/032-job-application-tracker/commit/8d22543137e30a895a391aff7777e4bd6268f9c5) |
| Matching successful GitHub Actions run | [Full-stack verification — run 46946016521](https://github.com/davidkairu1999/032-job-application-tracker/actions/runs/46946016521), `workflow_dispatch` at the verified application commit |
| Portfolio and master index integration | At this application-release checkpoint: pending; tracked separately in the consolidated batch report |

The successful matching run's logs confirm 110 backend tests, 31 frontend tests, seven browser tests, dependency audits, package builds and installed-wheel checks. All 53 published file blobs matched local source and screenshots, and the working tree was clean and synchronized at the application checkpoint. See [release checkpoint](release.md) for the distinction between that immutable application revision and the later documentation-only checkpoint.

Personal documentation review, walkthrough and independent practice remain pending.
