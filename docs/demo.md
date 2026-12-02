# Local demonstration

This application uses a real local API and SQLite database. All companies, positions, notes and dates are fictional. No public full-stack demonstration is claimed.

**Implemented; local demonstration verified.** The [immutable public application source](https://github.com/davidkairu1999/032-job-application-tracker/tree/8d22543137e30a895a391aff7777e4bd6268f9c5) has a [matching successful full-stack workflow](https://github.com/davidkairu1999/032-job-application-tracker/actions/runs/46946016521). See [release checkpoint](release.md). At this application-release checkpoint, portfolio and master index integration were pending; subsequent synchronization is tracked separately in the consolidated batch report.

## Start

Follow the [README installation](../README.md#install-and-run), then run from the repository root:

```sh
backend/.venv/bin/python -m tracker --db .data/tracker.sqlite --frontend frontend/dist --port 8032 --seed
```

Open `http://127.0.0.1:8032`. Reusing the same database preserves edits. The seed runs once and does not restore deleted records. Use a new filename without `--seed` to inspect an empty workspace.

A fresh seeded workspace contains four fictional companies and seven applications: one saved, two applied, one interview, one offer, one rejected and one withdrawn. The default reference date 2026-12-02 and 14-day window include four upcoming follow-ups. Screenshot state below also includes the extra fictional company created during the browser workflow.

## Reproducible walkthrough

1. Inspect the six pipeline statuses and application table. Combine company, status and text filters and compare matching totals.
2. Create a fictional company and application with a position, plain-text notes, valid optional source URL and calendar dates.
3. Open its detail view and change its status. Reload and confirm the persisted state and history event.
4. Request that same status again. The record stays in that status without a duplicate history event.
5. Inspect follow-ups using the synthetic reference date and bounded window. The start is included; the end is excluded. Rejected/withdrawn records and missing follow-up dates are omitted.
6. Edit the application, then open deletion confirmation. Cancel once and verify the record remains; confirm deletion when ready.
7. Restart the server with the same database file to inspect persistence. No applications, reminders or messages are sent.

The seven passing browser tests exercise the actual frontend/API/database workflow, including repeated-state history, reload persistence, date/filter boundaries and recovery. A separate fresh installed-wheel check verifies application and history persistence across a real process restart.

## Screenshots

These images were captured on 2026-12-02 from the functioning production frontend connected to its real local backend. All three were visually inspected after the seven-test browser suite passed. They show seven seeded applications and five fictional companies because the workflow persisted one additional company and deleted its test application.

| Viewport width | Actual full-page screenshot |
| --- | --- |
| 375px | [Mobile, 375 × 3130](screenshots/tracker-375.png) |
| 768px | [Tablet, 768 × 2476](screenshots/tracker-768.png) |
| 1440px | [Desktop, 1440 × 1651](screenshots/tracker-1440.png) |

![Actual Waypoint dashboard at a 1440px viewport, showing the filtered application pipeline, fictional application table and upcoming follow-ups connected to the local API and database.](screenshots/tracker-1440.png)

At each width, keyboard checks passed with no document overflow and zero axe violations in the configured checks. The mobile application table intentionally scrolls within its own region. These results do not establish complete accessibility conformance.

## Boundaries

Source URLs are stored and displayed without backend fetching. Notes are rendered as text. The app has no authentication and is intended for local synthetic use. Follow-up completion and overdue filtering are reserved for the independent learner challenge and are unimplemented.
