# Job Application Tracker API

Python 3.12, FastAPI, and owned SQLite persistence for fictional companies and job applications.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -e . -r requirements-dev.txt
.venv/bin/python -m tracker --db .data/tracker.sqlite3 --port 8032 --seed --frontend ../frontend/dist
```

Open http://127.0.0.1:8032. The local generated API reference is `/docs`, with
OpenAPI JSON at `/openapi.json`. Mutations require an allowed `Origin` and
`X-Requested-With: Project100`. No CORS or external job-board integration exists.
See the repository README and docs for architecture, tests and learning material.
