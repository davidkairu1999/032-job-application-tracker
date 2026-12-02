# Architecture

The production React build and FastAPI API share a loopback origin. The browser uses a typed API client with runtime response validation. SQLite is the authoritative persistence layer; no browser-local simulation substitutes for server records. Each repository owns its runtime and database without cross-project imports.

```mermaid
flowchart LR
  UI[React dashboard and dialogs] --> Client[Typed client and Zod validation]
  Client --> API[FastAPI and Pydantic contracts]
  API --> Service[Application and history operations]
  Service --> DB[Owned versioned SQLite database]
```

## Layers and storage

`backend/src/tracker/models.py` defines request/response contracts. `db.py` owns database identity, schema, path inspection and connections. `service.py` implements company/application operations, shared filtering, status history and follow-up calculations. `app.py` supplies the explicit application factory, routes and HTTP boundary. `__main__.py` configures the loopback server.

The frontend client parses unknown response bodies before use. React components coordinate filters, forms, selected application details, status changes and retry states. Notes are rendered as text. Validated source links open independently with appropriate relationship attributes.

| Table | Columns and constraints |
| --- | --- |
| `metadata` | Primary-key `key`, non-null `value`; ownership and seed markers |
| `companies` | Primary-key `id`, `name`, unique normalized `name_key`, UTC `created_at` |
| `applications` | Primary-key `id`, company foreign key `company_id`, `position`, nullable `source_url`/`application_date`/`follow_up_date`, `notes`, constrained `status`, UTC `created_at`/`updated_at` |
| `status_history` | Integer primary-key `id`, cascading application foreign key `application_id`, nullable `from_status`, required `to_status`, UTC `changed_at`; identical from/to states rejected |

Foreign keys enforce relationships. Company names are normalized for whitespace and Unicode case folding before uniqueness checks. Application IDs remain stable across edits. History uses ascending event IDs within each application to preserve insertion order even when timestamps tie. Company, follow-up-date and application-history relationships are indexed. Connections enable foreign keys, use parameterized values, close reliably and roll back failures.

The database carries an application ID, schema version and ownership metadata. Startup inspects existing files without adopting a foreign database. Symbolic links, unsafe hardlinks/sidecars, malformed schemas and replaced database files are rejected. These checks target the documented local single-operator environment; they are not a defense against a hostile account controlling the filesystem.

## Status lifecycle and atomic history

Supported states are `saved`, `applied`, `interview`, `offer`, `rejected` and `withdrawn`. Any distinct supported transition is allowed so fictional records can be corrected or reopened. Unknown status values are rejected.

Creation records an initial history event from `null` to the selected status. A status change reads the current state, updates the application and appends its history event inside one `BEGIN IMMEDIATE` transaction. If appending history fails, the state update rolls back. Two competing requests for the same target status serialize and produce one transition event. Repeating the current status through `PATCH` changes neither history nor the application's `updated_at` timestamp. A full `PUT` updates editable values and `updated_at`, appending history only when the status actually changes.

Deleting an application removes its dependent history through the documented database relationship. The UI requires explicit confirmation. This is an application event history, not an immutable external audit service.

## Filters and dates

Search applies case-insensitive matching to company name, position and notes. Company/status/search predicates are shared between the application list, pipeline totals and follow-up summary. Every supported status is represented in counts, including zero values. Selecting a status narrows both the list and counts; the chart does not claim to summarize a different unfiltered population.

Application and follow-up dates are nullable `YYYY-MM-DD` values validated against the calendar. A follow-up cannot precede a known application date. Upcoming follow-ups use an explicit reference date `as_of` and a bounded `days` interval, with `until = as_of + days`. Inclusion is `as_of <= follow_up_date < until`; missing dates and rejected/withdrawn applications are excluded. A 14-day window is the default, with a maximum of 90 days. The frontend starts from the deterministic demonstration date 2026-12-02. This does not implement the reserved overdue/completion challenge.

## HTTP contracts

| Method and route | Purpose |
| --- | --- |
| `GET /api/health` | Application/schema health |
| `GET /api/companies` | Company catalog |
| `POST /api/companies` | Create a uniquely named company |
| `GET /api/applications` | List using optional `q`, `status` and `company_id` filters |
| `GET /api/applications/{id}` | Retrieve one application |
| `POST /api/applications` | Create an application and its initial history event |
| `PUT /api/applications/{id}` | Replace editable application values |
| `DELETE /api/applications/{id}` | Delete an application and dependent history |
| `PATCH /api/applications/{id}/status` | Apply a supported status, repeat-safe |
| `GET /api/applications/{id}/history` | Return chronologically ordered status events |
| `GET /api/summary` | Filtered totals, six status counts and upcoming follow-ups |

The generated `/openapi.json` describes the exact schemas. `/docs` is a local reference that does not require external scripts. Mutations require an allowed loopback Origin and `X-Requested-With: Project100`, and body-bearing mutations use JSON. The browser supplies Origin automatically. Exact Host validation rejects rebinding destinations; unrestricted CORS is not enabled.

## URL and data boundaries

Optional source URLs are at most 2,048 characters before and after URL normalization and must be HTTP/HTTPS URLs without embedded usernames/passwords. Invalid schemes, malformed authorities, whitespace and backslashes are rejected. Checking the normalized length prevents a short Unicode path from expanding beyond the database limit during percent encoding. The backend stores URLs but does not fetch them; no job-board scraper or outbound application workflow exists. Position titles are bounded to 160 characters and notes to 4,000. The client validates returned URLs before assigning link destinations.

This educational service has no authenticated identities, real messages or public deployment. Companies and opportunities are synthetic. SQLite serializes mutations; independent clients can still replace editable application fields using last-writer-wins semantics. Queries suit a small local dataset, with no claim of production scale, security certification or complete accessibility conformance.
