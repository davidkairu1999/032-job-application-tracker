import pytest
from fastapi.testclient import TestClient

from tracker import create_app

ORIGIN = "http://127.0.0.1:8032"
HEADERS = {"Origin": ORIGIN, "X-Requested-With": "Project100"}


@pytest.fixture
def db_path(tmp_path):
    return tmp_path / "tracker.sqlite3"


@pytest.fixture
def app(db_path):
    return create_app(db_path)


@pytest.fixture
def client(app):
    with TestClient(app, base_url=ORIGIN, headers=HEADERS) as connection:
        yield connection


@pytest.fixture
def application(client):
    company = client.post("/api/companies", json={"name": "Fictional Studio"}).json()
    return {
        "company_id": company["id"],
        "position": "Frontend Engineer",
        "source_url": "https://studio.example/jobs/one",
        "application_date": "2026-12-01",
        "follow_up_date": "2026-12-04",
        "notes": "Fictional opportunity",
        "status": "saved",
    }
