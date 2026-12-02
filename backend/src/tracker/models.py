"""Validated contracts for fictional companies and job applications."""

import re
from datetime import date
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import (
    AnyHttpUrl,
    BaseModel,
    ConfigDict,
    Field,
    TypeAdapter,
    field_validator,
    model_validator,
)

Status = Literal["saved", "applied", "interview", "offer", "rejected", "withdrawn"]
STATUSES = ("saved", "applied", "interview", "offer", "rejected", "withdrawn")
Identifier = Annotated[str, Field(strict=True, min_length=1, max_length=64)]
URL = TypeAdapter(AnyHttpUrl)


def valid_date(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Use a calendar date in YYYY-MM-DD format")
    date.fromisoformat(value)
    return value


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CompanyInput(Contract):
    name: Annotated[str, Field(strict=True, min_length=1, max_length=120)]

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("Company name cannot be blank")
        return value


class Company(CompanyInput):
    id: str
    created_at: str


class ApplicationInput(Contract):
    company_id: Identifier
    position: Annotated[str, Field(strict=True, min_length=1, max_length=160)]
    source_url: Annotated[str | None, Field(strict=True, max_length=2048)] = None
    application_date: str | None = None
    follow_up_date: str | None = None
    notes: Annotated[str, Field(strict=True, max_length=4000)] = ""
    status: Status = "saved"

    @field_validator("position")
    @classmethod
    def trim_position(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Position cannot be blank")
        return value

    @field_validator("source_url")
    @classmethod
    def safe_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if "\\" in value or any(ch.isspace() or ord(ch) < 32 for ch in value):
            raise ValueError("Source URL cannot contain whitespace or backslashes")
        parsed = urlsplit(value)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("Source URL must be an absolute HTTP or HTTPS URL")
        if parsed.username is not None or parsed.password is not None:
            raise ValueError("Source URL cannot contain credentials")
        if parsed.port is not None and not 1 <= parsed.port <= 65535:
            raise ValueError("Source URL port must be valid")
        normalized = str(URL.validate_python(value))
        if len(normalized) > 2048:
            raise ValueError("Normalized source URL exceeds 2048 characters")
        return normalized

    @field_validator("application_date", "follow_up_date")
    @classmethod
    def calendar_date(cls, value: str | None) -> str | None:
        return valid_date(value) if value is not None else None

    @model_validator(mode="after")
    def date_order(self):
        if (
            self.application_date
            and self.follow_up_date
            and self.follow_up_date < self.application_date
        ):
            raise ValueError("Follow-up date cannot precede application date")
        return self


class Application(ApplicationInput):
    id: str
    company_name: str
    created_at: str
    updated_at: str


class StatusInput(Contract):
    status: Status


class HistoryEvent(Contract):
    id: int
    from_status: Status | None
    to_status: Status
    changed_at: str


class PipelineCounts(Contract):
    saved: int
    applied: int
    interview: int
    offer: int
    rejected: int
    withdrawn: int


class Summary(Contract):
    total_applications: int
    status_counts: PipelineCounts
    as_of: str
    until: str
    upcoming: list[Application]


class Health(Contract):
    status: Literal["ok"]
    application: Literal["project100-tracker"]
    schema_version: Literal[1]
