from datetime import datetime
from uuid import UUID
from pydantic import AliasChoices, BaseModel, ConfigDict, Field, model_validator
from app.models.incident import IncidentStatus, Severity

class IncidentCreate(BaseModel):
    title: str = Field(min_length=4, max_length=255)
    description: str = ""
    severity: Severity = Severity.SEV3
    priority: int = Field(default=3, ge=1, le=5)
    service_name: str = "Unassigned"
    source: str = "manual"
    metadata: dict = Field(default_factory=dict)


class IncidentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=4, max_length=255)
    description: str | None = None
    status: IncidentStatus | None = None
    severity: Severity | None = None
    priority: int | None = Field(default=None, ge=1, le=5)
    assigned_team: str | None = None
    assigned_to: str | None = None
    metadata: dict | None = None

    @model_validator(mode="after")
    def reject_null_non_nullable_fields(self) -> "IncidentUpdate":
        required_fields = ("title", "description", "status", "severity", "priority", "metadata")
        for field in required_fields:
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class IncidentStatusUpdate(BaseModel):
    status: IncidentStatus


class IncidentAssignment(BaseModel):
    assigned_team: str | None = Field(default=None, max_length=120)
    assigned_to: str | None = Field(default=None, max_length=255)


class IncidentAnalysis(BaseModel):
    provider: str
    mode: str
    category: str
    summary: str
    possible_causes: list[str]
    investigation_steps: list[str]
    recommended_severity: Severity
    warning: str | None = None


class IncidentRead(BaseModel):
    id: UUID
    incident_number: int
    title: str
    description: str
    status: IncidentStatus
    severity: Severity
    priority: int
    service_name: str
    source: str
    assigned_team: str | None
    assigned_to: str | None
    metadata: dict = Field(validation_alias=AliasChoices("metadata_json", "metadata"))
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)
