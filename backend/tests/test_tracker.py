import sqlite3
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from fastapi.testclient import TestClient

from tracker import create_app
from tracker.models import ApplicationInput

from .conftest import HEADERS, ORIGIN


def create(client, application, **changes):
    response = client.post("/api/applications", json={**application, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def test_health_schema_docs_and_empty_state(client):
    assert client.get("/api/health").json() == {
        "status": "ok",
        "application": "project100-tracker",
        "schema_version": 1,
    }
    assert client.get("/api/companies").json() == []
    assert client.get("/api/applications").json() == []
    summary = client.get("/api/summary?as_of=2026-12-02").json()
    assert summary["total_applications"] == 0
    assert summary["upcoming"] == []
    assert sum(summary["status_counts"].values()) == 0
    assert "/api/applications" in client.get("/openapi.json").json()["paths"]
    assert "OpenAPI JSON" in client.get("/docs").text


def test_company_normalization_uniqueness_and_order(client):
    for name in ["  Alpha   Studio ", "Straße", "beta"]:
        assert client.post("/api/companies", json={"name": name}).status_code == 201
    assert (
        client.post("/api/companies", json={"name": "alpha studio"}).status_code == 409
    )
    assert client.post("/api/companies", json={"name": "STRASSE"}).status_code == 409
    assert [row["name"] for row in client.get("/api/companies").json()] == [
        "Alpha Studio",
        "beta",
        "Straße",
    ]


@pytest.mark.parametrize("name", ["", "   ", "x" * 121, None, 12, True])
def test_invalid_company_names(client, name):
    assert client.post("/api/companies", json={"name": name}).status_code == 422
    assert client.get("/api/companies").json() == []


def test_crud_history_and_restart(client, application, db_path):
    item = create(client, application)
    identifier = item["id"]
    assert item["company_name"] == "Fictional Studio"
    assert client.get("/api/applications/" + identifier).json() == item
    initial = client.get(f"/api/applications/{identifier}/history").json()
    assert [(row["from_status"], row["to_status"]) for row in initial] == [
        (None, "saved")
    ]
    response = client.patch(
        f"/api/applications/{identifier}/status", json={"status": "applied"}
    )
    assert response.status_code == 200
    applied = response.json()
    assert applied["status"] == "applied"
    assert applied["created_at"] == item["created_at"]
    assert (
        client.patch(
            f"/api/applications/{identifier}/status", json={"status": "applied"}
        ).json()
        == applied
    )
    assert len(client.get(f"/api/applications/{identifier}/history").json()) == 2
    with TestClient(create_app(db_path), base_url=ORIGIN, headers=HEADERS) as reopened:
        assert reopened.get(f"/api/applications/{identifier}").json() == applied
        edited = reopened.put(
            f"/api/applications/{identifier}",
            json={**application, "notes": "Edited notes", "status": "applied"},
        )
        assert edited.status_code == 200
        assert edited.json()["notes"] == "Edited notes"
        assert len(reopened.get(f"/api/applications/{identifier}/history").json()) == 2
        assert (
            reopened.put(
                f"/api/applications/{identifier}",
                json={**application, "status": "interview"},
            ).status_code
            == 200
        )
        history = reopened.get(f"/api/applications/{identifier}/history").json()
        assert [row["to_status"] for row in history] == [
            "saved",
            "applied",
            "interview",
        ]
        assert [row["id"] for row in history] == sorted(row["id"] for row in history)
        assert reopened.delete(f"/api/applications/{identifier}").status_code == 204
    assert client.get("/api/applications").json() == []
    assert client.get(f"/api/applications/{identifier}/history").status_code == 404


@pytest.mark.parametrize(
    "method,path,payload",
    [
        ("get", "/api/applications/missing", None),
        ("get", "/api/applications/missing/history", None),
        ("delete", "/api/applications/missing", None),
        ("patch", "/api/applications/missing/status", {"status": "applied"}),
    ],
)
def test_missing_application(client, method, path, payload):
    args = {"json": payload} if payload is not None else {}
    assert getattr(client, method)(path, **args).status_code == 404


def test_unknown_update(client, application):
    assert client.put("/api/applications/missing", json=application).status_code == 404


@pytest.mark.parametrize(
    "status", ["applied", "interview", "offer", "rejected", "withdrawn", "saved"]
)
def test_all_supported_status_corrections(client, application, status):
    item = create(client, application)
    assert (
        client.patch(
            f"/api/applications/{item['id']}/status", json={"status": status}
        ).status_code
        == 200
    )
    history = client.get(f"/api/applications/{item['id']}/history").json()
    assert len(history) == (1 if status == "saved" else 2)


@pytest.mark.parametrize(
    "field,value",
    [
        ("position", ""),
        ("position", "  "),
        ("position", "x" * 161),
        ("position", 2),
        ("company_id", "missing"),
        ("company_id", True),
        ("notes", "x" * 4001),
        ("notes", False),
        ("status", "hired"),
        ("status", 1),
        ("application_date", "2026-02-29"),
        ("application_date", "20261201"),
        ("application_date", "2026-1-01"),
        ("application_date", True),
        ("follow_up_date", "2026-12-32"),
        ("follow_up_date", "2026-11-30"),
        ("unknown", "value"),
    ],
)
def test_invalid_application_fields(client, application, field, value):
    assert (
        client.post("/api/applications", json={**application, field: value}).status_code
        == 422
    )
    assert client.get("/api/applications").json() == []


@pytest.mark.parametrize(
    "url",
    [
        "",
        "javascript:alert(1)",
        "data:text/html,test",
        "file:///etc/passwd",
        "ftp://example.org",
        "https://",
        "example.org",
        "https://user@example.org",
        "https://user:pass@example.org",
        "https://example.org:99999",
        "https://example.org:0",
        "https://example.org:bad",
        "https://example.org/space here",
        "https://example.org/\npath",
        "https:\\example.org",
        "https://example.org/" + "x" * 2048,
        "https://example.org/" + "é" * 1000,
        True,
        12,
    ],
)
def test_invalid_urls_never_saved(client, application, url):
    assert (
        client.post(
            "/api/applications", json={**application, "source_url": url}
        ).status_code
        == 422
    )
    assert client.get("/api/applications").json() == []


@pytest.mark.parametrize(
    "url",
    [None, "https://example.org/job?id=1#details", "http://careers.example:8080/role"],
)
def test_valid_optional_urls_and_dates(client, application, url):
    row = create(
        client, application, source_url=url, application_date=None, follow_up_date=None
    )
    assert row["source_url"] == url
    assert row["application_date"] is None
    assert client.get("/api/summary?as_of=2026-12-02").json()["upcoming"] == []


def test_filter_consistency_literal_search_and_followup_boundaries(client, application):
    first = create(
        client,
        application,
        position="Alpha Engineer",
        status="applied",
        follow_up_date="2026-12-02",
    )
    second = create(
        client,
        application,
        position="Beta Engineer",
        status="interview",
        follow_up_date="2026-12-15",
    )
    create(client, application, position="Later Role", follow_up_date="2026-12-16")
    create(client, application, position="Earlier Role", follow_up_date="2026-12-01")
    create(client, application, status="rejected", follow_up_date="2026-12-05")
    create(client, application, status="withdrawn", follow_up_date="2026-12-05")
    create(client, application, follow_up_date=None)
    summary = client.get("/api/summary?as_of=2026-12-02&days=14").json()
    assert [row["id"] for row in summary["upcoming"]] == [first["id"], second["id"]]
    assert summary["until"] == "2026-12-16"
    assert summary["total_applications"] == 7
    for filters in [
        {"q": "ALPHA"},
        {"status": "applied"},
        {"q": "fictional studio"},
        {"q": "opportunity"},
        {"company_id": application["company_id"], "status": "interview"},
        {"q": "' OR 1=1 --"},
    ]:
        rows = client.get("/api/applications", params=filters).json()
        totals = client.get(
            "/api/summary", params={**filters, "as_of": "2026-12-02"}
        ).json()
        assert totals["total_applications"] == len(rows)
        assert sum(totals["status_counts"].values()) == len(rows)
        assert all(
            totals["status_counts"][status]
            == sum(row["status"] == status for row in rows)
            for status in totals["status_counts"]
        )
    assert client.get("/api/applications", params={"q": "' OR 1=1 --"}).json() == []


@pytest.mark.parametrize(
    "params",
    [
        {"as_of": "bad"},
        {"as_of": "9999-12-31"},
        {"days": 0},
        {"days": 91},
        {"days": "true"},
        {"q": "x" * 201},
        {"status": "bad"},
        {"company_id": "unknown"},
    ],
)
def test_invalid_summary_parameters(client, params):
    assert client.get("/api/summary", params=params).status_code == 422


def test_invalid_status_request_and_unknown_company_filter(client, application):
    item = create(client, application)
    assert (
        client.patch(
            f"/api/applications/{item['id']}/status", json={"status": "hired"}
        ).status_code
        == 422
    )
    assert client.get("/api/applications?company_id=unknown").status_code == 422
    assert client.get("/api/summary").status_code == 200


def test_history_failure_rolls_back_create_and_status_update(client, application, app):
    item = create(client, application)
    with app.state.tracker.database.connect(write=True) as conn:
        conn.execute(
            "CREATE TRIGGER stop_history BEFORE INSERT ON status_history "
            "BEGIN SELECT RAISE(ABORT,'injected failure'); END"
        )
    with pytest.raises(sqlite3.IntegrityError):
        app.state.tracker.change_status(item["id"], "applied")
    assert client.get(f"/api/applications/{item['id']}").json() == item
    with pytest.raises(sqlite3.IntegrityError):
        app.state.tracker.save_application(
            ApplicationInput(**{**application, "status": "offer"}), item["id"]
        )
    assert client.get(f"/api/applications/{item['id']}").json() == item
    with pytest.raises(sqlite3.IntegrityError):
        app.state.tracker.save_application(ApplicationInput(**application))
    assert client.get("/api/applications").json() == [item]
    assert len(client.get(f"/api/applications/{item['id']}/history").json()) == 1


def test_simultaneous_identical_status_changes_create_one_event(
    client, application, app
):
    item = create(client, application)
    ready = Barrier(2)

    def change(_):
        with TestClient(app, base_url=ORIGIN, headers=HEADERS) as connection:
            ready.wait(timeout=5)
            return connection.patch(
                f"/api/applications/{item['id']}/status", json={"status": "applied"}
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert list(executor.map(change, range(2))) == [200, 200]
    history = client.get(f"/api/applications/{item['id']}/history").json()
    assert [(row["from_status"], row["to_status"]) for row in history] == [
        (None, "saved"),
        ("saved", "applied"),
    ]


def test_invalid_relationship_and_deletion_cascade(client, application, app):
    item = create(client, application)
    assert (
        client.put(
            f"/api/applications/{item['id']}",
            json={**application, "company_id": "missing"},
        ).status_code
        == 422
    )
    with (
        pytest.raises(sqlite3.IntegrityError),
        app.state.tracker.database.connect(write=True) as conn,
    ):
        conn.execute(
            "UPDATE applications SET company_id='missing' WHERE id=?", (item["id"],)
        )
    assert client.get(f"/api/applications/{item['id']}").json() == item
    assert client.delete(f"/api/applications/{item['id']}").status_code == 204
    with app.state.tracker.database.connect() as conn:
        assert conn.execute("SELECT COUNT(*) FROM status_history").fetchone()[0] == 0


def test_seed_idempotence_and_no_overwrite(client, app):
    app.state.tracker.seed()
    rows = client.get("/api/applications").json()
    assert len(rows) == 7
    assert len(client.get("/api/companies").json()) == 4
    assert client.delete("/api/applications/01").status_code == 204
    app.state.tracker.seed()
    assert len(client.get("/api/applications").json()) == 6


def test_seed_refuses_existing_data(client, application, app):
    with pytest.raises(ValueError, match="empty"):
        app.state.tracker.seed()
    create(client, application)
    with pytest.raises(ValueError, match="empty"):
        app.state.tracker.seed()
    assert len(client.get("/api/applications").json()) == 1


def test_seed_rolls_back_all_records_when_history_fails(client, app):
    with app.state.tracker.database.connect(write=True) as conn:
        conn.execute(
            "CREATE TRIGGER stop_history BEFORE INSERT ON status_history "
            "BEGIN SELECT RAISE(ABORT,'injected failure'); END"
        )
    with pytest.raises(sqlite3.IntegrityError):
        app.state.tracker.seed()
    assert client.get("/api/applications").json() == []
    assert client.get("/api/companies").json() == []
    with app.state.tracker.database.connect() as conn:
        assert (
            conn.execute("SELECT 1 FROM metadata WHERE key='seeded'").fetchone() is None
        )
