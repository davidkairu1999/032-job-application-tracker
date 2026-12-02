"""Connection ownership, schema validation, and transactional SQLite access."""

import os
import sqlite3
import stat
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

APPLICATION_ID = 0x50313032
SCHEMA_VERSION = 1
OWNER = "project100-job-tracker"
SCHEMA = [
    "CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    """CREATE TABLE companies (
        id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
        name_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL)""",
    """CREATE TABLE applications (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL REFERENCES companies(id),
        position TEXT NOT NULL CHECK(length(trim(position)) BETWEEN 1 AND 160),
        source_url TEXT CHECK(source_url IS NULL OR length(source_url)<=2048),
        application_date TEXT, follow_up_date TEXT,
        notes TEXT NOT NULL CHECK(length(notes)<=4000),
        status TEXT NOT NULL CHECK(status IN
            ('saved','applied','interview','offer','rejected','withdrawn')),
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        CHECK(application_date IS NULL OR follow_up_date IS NULL
            OR follow_up_date>=application_date))""",
    "CREATE INDEX applications_company ON applications(company_id)",
    "CREATE INDEX applications_follow_up ON applications(follow_up_date,id)",
    """CREATE TABLE status_history (
        id INTEGER PRIMARY KEY,
        application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
        from_status TEXT CHECK(from_status IS NULL OR from_status IN
            ('saved','applied','interview','offer','rejected','withdrawn')),
        to_status TEXT NOT NULL CHECK(to_status IN
            ('saved','applied','interview','offer','rejected','withdrawn')),
        changed_at TEXT NOT NULL,
        CHECK(from_status IS NULL OR from_status<>to_status))""",
    "CREATE INDEX history_application ON status_history(application_id,id)",
]


class DatabaseError(ValueError):
    """An unsafe path, foreign database, or unsupported schema was rejected."""


def safe_path(path: Path) -> Path:
    path = path.absolute()
    if path.suffix not in {".db", ".sqlite", ".sqlite3"}:
        raise DatabaseError("Database path must end in .db, .sqlite, or .sqlite3")
    for part in [path, *path.parents]:
        if part.is_symlink():
            raise DatabaseError("Database path cannot contain symbolic links")
    if path.exists():
        info = path.stat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise DatabaseError("Database must be a regular file with one link")
    for ending in ["-wal", "-shm", "-journal"]:
        sidecar = path.with_name(path.name + ending)
        if sidecar.is_symlink() or (
            sidecar.exists() and (not sidecar.is_file() or sidecar.stat().st_nlink != 1)
        ):
            raise DatabaseError("Unsafe database sidecar rejected")
    return path


class Database:
    def __init__(self, path: Path):
        self.path = safe_path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if self.path.exists():
            self._validate_existing()
        else:
            for ending in ["-wal", "-shm", "-journal"]:
                if self.path.with_name(self.path.name + ending).exists():
                    raise DatabaseError("Orphaned database sidecar rejected")
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
            with self._connection() as conn:
                conn.execute("BEGIN IMMEDIATE")
                for statement in SCHEMA:
                    conn.execute(statement)
                conn.execute(f"PRAGMA application_id={APPLICATION_ID}")
                conn.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
                conn.execute("INSERT INTO metadata VALUES (?, ?)", ("owner", OWNER))
                conn.commit()
        info = self.path.stat()
        self.identity = (info.st_dev, info.st_ino)

    def _validate_existing(self) -> None:
        try:
            with closing(
                sqlite3.connect(self.path.as_uri() + "?mode=ro&immutable=1", uri=True)
            ) as conn:
                app_id = conn.execute("PRAGMA application_id").fetchone()[0]
                version = conn.execute("PRAGMA user_version").fetchone()[0]
                if app_id != APPLICATION_ID or version != SCHEMA_VERSION:
                    raise DatabaseError("Existing database is unrelated or unsupported")
                owner = conn.execute(
                    "SELECT value FROM metadata WHERE key=?", ("owner",)
                ).fetchone()
                if owner != (OWNER,):
                    raise DatabaseError("Database ownership marker does not match")
                expected = {"metadata", "companies", "applications", "status_history"}
                actual = {
                    row[0]
                    for row in conn.execute(
                        "SELECT name FROM sqlite_master WHERE type='table'"
                    )
                }
                if actual != expected:
                    raise DatabaseError(
                        "Database schema does not match the application"
                    )
                conn.execute(
                    "SELECT id,name,name_key,created_at FROM companies LIMIT 0"
                )
                conn.execute(
                    "SELECT id,company_id,position,source_url,application_date,"
                    "follow_up_date,notes,status,created_at,updated_at "
                    "FROM applications LIMIT 0"
                )
                conn.execute(
                    "SELECT id,application_id,from_status,to_status,changed_at "
                    "FROM status_history LIMIT 0"
                )
        except sqlite3.DatabaseError as exc:
            raise DatabaseError("Existing file is not a valid owned database") from exc

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(
            self.path.as_uri() + "?mode=rw", uri=True, timeout=10, isolation_level=None
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def connect(self, *, write: bool = False) -> Iterator[sqlite3.Connection]:
        safe_path(self.path)
        info = self.path.stat()
        if (info.st_dev, info.st_ino) != self.identity:
            raise DatabaseError("Database file was replaced; restart after inspection")
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            try:
                yield conn
                conn.commit()
            except BaseException:
                conn.rollback()
                raise
