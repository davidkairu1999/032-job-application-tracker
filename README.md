# Waypoint — Job Application Tracker

Project 032 of Project 100, Level 4 — Full-Stack Engineering. A local React/TypeScript and FastAPI application for managing fictional job opportunities, application status history and follow-up dates in SQLite.

Local verification passed: 110 backend tests, 31 frontend tests and seven real full-stack browser tests. The application source is published with matching successful CI; see the [release checkpoint](docs/release.md). Personal documentation review, walkthrough and independent practice remain pending.

## Install and run

Requirements: Python 3.12 and Node 24.22.3, as recorded in `.nvmrc`. Install dependencies in the project environments; no global installation changes are needed.

```sh
python3.12 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements-dev.txt
backend/.venv/bin/python -m pip install --no-build-isolation -e backend
cd frontend
npm ci
npm run build
cd ..
backend/.venv/bin/python -m tracker --db .data/tracker.sqlite --frontend frontend/dist --port 8032 --seed
```

Open `http://127.0.0.1:8032`. This serves the production frontend and real API from one loopback origin. The seed creates fictional companies and applications once; reusing the database preserves subsequent changes. Omit `--seed` with a new filename for an empty workspace. Existing unrelated databases and unsafe paths are rejected.

For frontend development, keep the backend on port 8032 and run `npm run dev` inside `frontend`. Vite listens at `http://127.0.0.1:5032` and proxies `/api` to the backend. Port 8032 must be free before running the isolated browser suite.

## Application scope

- Create companies and application records with position, optional HTTP/HTTPS source URL, dates and plain-text notes.
- Edit applications, search company/position/notes, and filter by company or status.
- View a pipeline with all six supported statuses: saved, applied, interview, offer, rejected and withdrawn.
- Change status with atomically persisted history; repeating the current status creates no duplicate event.
- Inspect upcoming follow-ups in a documented date window and confirm application deletion explicitly.
- Use loading, empty, validation, failure and retry states through the real API.

Dates are calendar dates. Application and follow-up dates may be absent; when both exist, the follow-up cannot precede the application date. The follow-up dashboard uses `[as_of, until)` and excludes rejected/withdrawn applications. Its default synthetic reference date is 2026-12-02 with a 14-day window. Pipeline counts use the same search, company and status filters as the application list.

The application sends no applications, messages, emails or reminders. It does not scrape job boards or inspect personal application records. Use fictional data only. There is no authentication, and the API must remain local; Host/Origin checks are not user authorization.

## Verify

```sh
cd backend
.venv/bin/ruff check --config pyproject.toml . ../scripts
.venv/bin/ruff format --config pyproject.toml --check . ../scripts
.venv/bin/pytest --cov=tracker --cov-branch --cov-report=term-missing --cov-report=json
.venv/bin/python -m pip check
.venv/bin/pip-audit --disable-pip --no-deps -r requirements-dev.txt
.venv/bin/python -m build --no-isolation
cd ..
backend/.venv/bin/python scripts/verify_wheel.py
cd frontend
npm ci
npm run lint
npm run typecheck
npm test
npm run build
PLAYWRIGHT_BROWSERS_PATH=../.qa/browsers npx playwright install chromium
npm run test:e2e
npm audit
```

`npm test` includes V8 coverage. The browser suite starts an isolated backend and temporary SQLite database, drives the production build and captures actual screenshots. CI installs Chromium with its required system dependencies. Package verification installs the wheel into a fresh environment and tests the installed application over real HTTP.

See [architecture](docs/architecture.md), [verification](docs/verification.md), [demonstration](docs/demo.md), [learning guide](docs/learning-guide.md) and [project report](docs/project-report.md). Generated API documentation is available locally at `/docs` and `/openapi.json`.

The independent challenge is to add follow-up completion and overdue filtering with persistent event history. It remains unimplemented. Documentation review, personal code walkthrough and independent practice must be completed by the learner before the project can be marked Completed.
