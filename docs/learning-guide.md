# Learning guide

Personal study is pending. Implementation and passing tests do not complete the learner's documentation review, code walkthrough or independent exercise.

## Source-reading order

1. `backend/src/tracker/models.py`: distinguish nullable dates, strict status values, source URLs and ordinary text.
2. `backend/src/tracker/db.py`: explain ownership markers, foreign keys, uniqueness and the connection lifecycle.
3. `backend/src/tracker/service.py`: follow application creation, a status change, a repeated status request and history insertion.
4. `backend/src/tracker/app.py`: trace request validation, allowed origins, error responses and OpenAPI generation.
5. `frontend/src/api.ts`: explain why TypeScript annotations alone do not validate network responses.
6. Frontend forms and detail components: trace a persisted change, failure recovery and deletion confirmation.
7. Backend concurrency/rollback tests and `frontend/e2e`: separate in-process service coverage from real browser/API/database behavior.

## Predict before running

- Start in `applied`; request `interview` twice. Predict the final state, number of additional history events and updated timestamp behavior.
- Make the history insert fail after the status update. Predict what a second connection should observe after rollback.
- Put follow-ups exactly at `as_of`, one day before it and exactly at `until`. Predict which appear.
- Compare a null follow-up with an excluded terminal-status follow-up. Explain why neither appears, despite different causes.
- Filter by company and a search term. Predict whether the pipeline sum still equals the visible matching population.
- Try a `javascript:` source URL, a credential-bearing URL and a valid fictional HTTPS link. Explain each validation layer.

## Debugging exercises

Follow a failed status mutation through browser state, HTTP response, service transaction and persisted history. Verify that retrying a same-state request cannot create a duplicate event. Inspect the database after an injected failure instead of relying only on UI text.

Temporarily stop the local API while editing a fictional application. Identify which draft values remain and how retry restores the interface. Compare the list, counts and follow-up results under combined filters. Explain how a date-window boundary differs from a user-visible inclusive calendar label.

## Interview prompts

- Why must reading the current state and inserting its history event share one transaction?
- How can two identical simultaneous requests both succeed without creating duplicate history?
- What does a creation event with `from_status = null` communicate?
- What is the difference between a validated stored URL and a server that fetches that URL?
- Why normalize company names before uniqueness checks, and what trade-off does that introduce?
- Why should a filtered chart disclose its denominator and match the table's population?
- What would authentication, ownership and retention requirements change in a real job-search service?

## Reserved independent challenge — unimplemented

Add **follow-up completion and overdue follow-up filtering with persistent event history**. Define completion and rescheduling semantics, make repeated completion requests safe, choose an explicit clock/reference date, and preserve existing status history. Add backend endpoints, frontend controls and focused persistence/rollback tests. No real reminder, email or message delivery is part of this exercise.

Do not mark this challenge complete until the learner independently implements and explains the change. Keep documentation review, personal walkthrough and independent-change flags pending until actually verified.
