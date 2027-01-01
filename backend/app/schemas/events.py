from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class EventEnvelope(BaseModel):
    event_id: UUID
    event_type: str = Field(min_length=1, max_length=120)
    schema_version: int = Field(ge=1)
    occurred_at: datetime
    organization_id: UUID
    aggregate_type: str = Field(min_length=1, max_length=80)
    aggregate_id: UUID
    correlation_id: str | None = None
    payload: dict[str, Any]
    model_config = ConfigDict(extra="forbid")
