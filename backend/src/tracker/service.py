"""Job tracking rules; status mutations and their history share one transaction."""

import sqlite3
from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

from .db import Database
from .models import STATUSES, ApplicationInput, CompanyInput, valid_date

SELECT_APPLICATION = """SELECT a.*,c.name AS company_name FROM applications a
JOIN companies c ON c.id=a.company_id"""


class MissingResource(ValueError):
    pass


class InvalidReference(ValueError):
    pass


class Conflict(ValueError):
    pass


def now() -> str:
    return datetime.now(UTC).isoformat()


class Tracker:
    def __init__(self, database: Database):
        self.database = database

    def companies(self) -> list[dict]:
        with self.database.connect() as conn:
            return [
                dict(row)
                for row in conn.execute(
                    "SELECT id,name,created_at FROM companies ORDER BY name_key,id"
                )
            ]

    def create_company(self, data: CompanyInput) -> dict:
        with self.database.connect(write=True) as conn:
            if conn.execute(
                "SELECT 1 FROM companies WHERE name_key=?", (data.name.casefold(),)
            ).fetchone():
                raise Conflict("A company with this name already exists")
            item = {"id": str(uuid4()), "name": data.name, "created_at": now()}
            conn.execute(
                "INSERT INTO companies VALUES (?,?,?,?)",
                (
                    item["id"],
                    item["name"],
                    data.name.casefold(),
                    item["created_at"],
                ),
            )
            return item

    @staticmethod
    def _company(conn: sqlite3.Connection, identifier: str) -> None:
        if (
            conn.execute(
                "SELECT id FROM companies WHERE id=?", (identifier,)
            ).fetchone()
            is None
        ):
            raise InvalidReference("Company does not exist")

    @staticmethod
    def _application(conn: sqlite3.Connection, identifier: str) -> dict:
        row = conn.execute(
            SELECT_APPLICATION + " WHERE a.id=?", (identifier,)
        ).fetchone()
        if row is None:
            raise MissingResource("Application does not exist")
        return dict(row)

    @staticmethod
    def _event(
        conn: sqlite3.Connection,
        identifier: str,
        previous: str | None,
        status: str,
        timestamp: str,
    ) -> None:
        conn.execute(
            """INSERT INTO status_history
                     (application_id,from_status,to_status,changed_at)
                     VALUES (?,?,?,?)""",
            (identifier, previous, status, timestamp),
        )

    def applications(
        self, q: str = "", status: str | None = None, company_id: str | None = None
    ) -> list[dict]:
        with self.database.connect() as conn:
            if company_id is not None:
                self._company(conn, company_id)
            rows = [
                dict(row)
                for row in conn.execute(
                    SELECT_APPLICATION + " ORDER BY a.created_at DESC,a.id ASC"
                )
            ]
        search = q.strip().casefold()
        return [
            row
            for row in rows
            if (status is None or row["status"] == status)
            and (company_id is None or row["company_id"] == company_id)
            and (
                not search
                or search
                in " ".join(
                    [row["company_name"], row["position"], row["notes"]]
                ).casefold()
            )
        ]

    def application(self, identifier: str) -> dict:
        with self.database.connect() as conn:
            return self._application(conn, identifier)

    def save_application(
        self, data: ApplicationInput, identifier: str | None = None
    ) -> dict:
        with self.database.connect(write=True) as conn:
            self._company(conn, data.company_id)
            timestamp = now()
            if identifier is None:
                identifier = str(uuid4())
                conn.execute(
                    "INSERT INTO applications VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (
                        identifier,
                        data.company_id,
                        data.position,
                        data.source_url,
                        data.application_date,
                        data.follow_up_date,
                        data.notes,
                        data.status,
                        timestamp,
                        timestamp,
                    ),
                )
                self._event(conn, identifier, None, data.status, timestamp)
            else:
                previous = self._application(conn, identifier)
                conn.execute(
                    """UPDATE applications SET company_id=?,position=?,source_url=?,
                             application_date=?,follow_up_date=?,notes=?,status=?,updated_at=?
                             WHERE id=?""",
                    (
                        data.company_id,
                        data.position,
                        data.source_url,
                        data.application_date,
                        data.follow_up_date,
                        data.notes,
                        data.status,
                        timestamp,
                        identifier,
                    ),
                )
                if previous["status"] != data.status:
                    self._event(
                        conn, identifier, previous["status"], data.status, timestamp
                    )
            return self._application(conn, identifier)

    def change_status(self, identifier: str, status: str) -> dict:
        with self.database.connect(write=True) as conn:
            previous = self._application(conn, identifier)
            if previous["status"] == status:
                return previous
            timestamp = now()
            conn.execute(
                "UPDATE applications SET status=?,updated_at=? WHERE id=?",
                (status, timestamp, identifier),
            )
            self._event(conn, identifier, previous["status"], status, timestamp)
            return self._application(conn, identifier)

    def delete_application(self, identifier: str) -> None:
        with self.database.connect(write=True) as conn:
            if (
                conn.execute(
                    "DELETE FROM applications WHERE id=?", (identifier,)
                ).rowcount
                != 1
            ):
                raise MissingResource("Application does not exist")

    def history(self, identifier: str) -> list[dict]:
        with self.database.connect() as conn:
            self._application(conn, identifier)
            return [
                dict(row)
                for row in conn.execute(
                    "SELECT id,from_status,to_status,changed_at FROM status_history "
                    "WHERE application_id=? ORDER BY id ASC",
                    (identifier,),
                )
            ]

    def summary(
        self,
        q: str,
        status: str | None,
        company_id: str | None,
        as_of: str | None,
        days: int,
    ) -> dict:
        as_of = (
            valid_date(as_of)
            if as_of is not None
            else datetime.now(UTC).date().isoformat()
        )
        try:
            until = (date.fromisoformat(as_of) + timedelta(days=days)).isoformat()
        except OverflowError as exc:
            raise ValueError(
                "Follow-up window exceeds supported calendar dates"
            ) from exc
        rows = self.applications(q, status, company_id)
        counts = {status: 0 for status in STATUSES}
        for row in rows:
            counts[row["status"]] += 1
        upcoming = [
            row
            for row in rows
            if row["follow_up_date"] is not None
            and as_of <= row["follow_up_date"] < until
            and row["status"] not in {"rejected", "withdrawn"}
        ]
        upcoming.sort(key=lambda row: (row["follow_up_date"], row["id"]))
        return {
            "total_applications": len(rows),
            "status_counts": counts,
            "as_of": as_of,
            "until": until,
            "upcoming": upcoming,
        }

    def seed(self) -> None:
        """Create one deterministic fictional dataset, once, atomically."""
        with self.database.connect(write=True) as conn:
            if conn.execute("SELECT 1 FROM metadata WHERE key='seeded'").fetchone():
                return
            if (
                conn.execute("SELECT 1 FROM applications LIMIT 1").fetchone()
                or conn.execute("SELECT 1 FROM companies LIMIT 1").fetchone()
            ):
                raise ValueError("Seed requires an empty tracker")
            companies = [
                ("northstar", "Northstar Studio"),
                ("clearwater", "Clearwater Labs"),
                ("orbit", "Orbit Works"),
                ("verdant", "Verdant Systems"),
            ]
            timestamp = "2026-12-01T12:00:00+00:00"
            conn.executemany(
                "INSERT INTO companies VALUES (?,?,?,?)",
                [
                    (identifier, name, name.casefold(), timestamp)
                    for identifier, name in companies
                ],
            )
            fixtures = [
                (
                    "01",
                    "northstar",
                    "Frontend Engineer",
                    "interview",
                    "2026-11-20",
                    "2026-12-04",
                    "Prepare a synthetic component architecture walkthrough.",
                ),
                (
                    "02",
                    "clearwater",
                    "Full Stack Developer",
                    "applied",
                    "2026-11-28",
                    "2026-12-08",
                    "Fictional opportunity focused on accessible software.",
                ),
                (
                    "03",
                    "orbit",
                    "Product Engineer",
                    "saved",
                    None,
                    None,
                    "Review the fictional role requirements.",
                ),
                (
                    "04",
                    "verdant",
                    "Backend Engineer",
                    "offer",
                    "2026-11-15",
                    "2026-12-10",
                    "Compare fictional role responsibilities.",
                ),
                (
                    "05",
                    "northstar",
                    "UI Engineer",
                    "applied",
                    "2026-11-30",
                    "2026-12-15",
                    "Follow up in the local demonstration only.",
                ),
                (
                    "06",
                    "orbit",
                    "Platform Engineer",
                    "rejected",
                    "2026-11-10",
                    None,
                    "Fictional closed opportunity.",
                ),
                (
                    "07",
                    "clearwater",
                    "Developer Experience Engineer",
                    "withdrawn",
                    "2026-11-12",
                    None,
                    "Fictional withdrawal; no message sent.",
                ),
            ]
            for (
                identifier,
                company_id,
                position,
                status,
                application_date,
                follow_up_date,
                notes,
            ) in fixtures:
                conn.execute(
                    "INSERT INTO applications VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (
                        identifier,
                        company_id,
                        position,
                        f"https://{company_id}.example/jobs/{identifier}",
                        application_date,
                        follow_up_date,
                        notes,
                        status,
                        timestamp,
                        timestamp,
                    ),
                )
                self._event(conn, identifier, None, status, timestamp)
            conn.execute("INSERT INTO metadata VALUES ('seeded','1')")
