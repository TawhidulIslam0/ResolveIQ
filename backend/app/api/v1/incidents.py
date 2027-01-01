from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_auth_context, get_tenant_db, require_min_role
from app.models.auth import OrgRole
from app.models.incident import Incident, IncidentStatus
from app.schemas.incident import (
    IncidentAssignment,
    IncidentAnalysis,
    IncidentCreate,
    IncidentRead,
    IncidentStatusUpdate,
    IncidentUpdate,
)
from app.services.outbox import enqueue_event
from app.services.ai import analyze_incident

router = APIRouter(prefix="/incidents", tags=["incidents"])


async def _load_incident(
    db: AsyncSession,
    incident_id: UUID,
    organization_id: UUID,
) -> Incident:
    incident = (
        await db.execute(
            select(Incident).where(
                Incident.id == incident_id,
                Incident.organization_id == organization_id,
            )
        )
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident


def _update_resolved_at(incident: Incident, new_status: IncidentStatus) -> None:
    incident.status = new_status
    if new_status == IncidentStatus.RESOLVED:
        incident.resolved_at = datetime.now(timezone.utc)
    elif new_status != IncidentStatus.CLOSED:
        incident.resolved_at = None


@router.post(
    "",
    response_model=IncidentRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_min_role(OrgRole.INCIDENT_MANAGER))],
)
async def create_incident(
    payload: IncidentCreate,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Incident:
    incident = Incident(
        organization_id=auth.organization_id,
        title=payload.title,
        description=payload.description,
        severity=payload.severity,
        priority=payload.priority,
        service_name=payload.service_name,
        source=payload.source,
        metadata_json=payload.metadata,
    )
    db.add(incident)
    await db.flush()
    await enqueue_event(
        db,
        organization_id=auth.organization_id,
        event_type="incident.created",
        aggregate_type="incident",
        aggregate_id=incident.id,
        payload={
            "incident_number": incident.incident_number,
            "title": incident.title,
            "severity": incident.severity.value,
            "status": incident.status.value,
        },
    )
    await db.commit()
    await db.refresh(incident)
    return incident


@router.get("", response_model=list[IncidentRead])
async def list_incidents(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> list[Incident]:
    result = await db.execute(
        select(Incident)
        .where(Incident.organization_id == auth.organization_id)
        .order_by(Incident.created_at.desc(), Incident.id)
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all())


@router.get("/{incident_id}", response_model=IncidentRead)
async def get_incident(
    incident_id: UUID,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Incident:
    return await _load_incident(db, incident_id, auth.organization_id)


@router.patch(
    "/{incident_id}",
    response_model=IncidentRead,
    dependencies=[Depends(require_min_role(OrgRole.INCIDENT_MANAGER))],
)
async def update_incident(
    incident_id: UUID,
    payload: IncidentUpdate,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Incident:
    incident = await _load_incident(db, incident_id, auth.organization_id)
    changes = payload.model_dump(exclude_unset=True)
    new_status = changes.pop("status", None)
    metadata = changes.pop("metadata", None)
    for field, value in changes.items():
        setattr(incident, field, value)
    if metadata is not None:
        incident.metadata_json = metadata
    if new_status is not None:
        _update_resolved_at(incident, new_status)
    await enqueue_event(
        db,
        organization_id=auth.organization_id,
        event_type="incident.updated",
        aggregate_type="incident",
        aggregate_id=incident.id,
        payload={"changes": {key: value.value if hasattr(value, "value") else value for key, value in payload.model_dump(exclude_unset=True).items()}},
    )
    await db.commit()
    await db.refresh(incident)
    return incident


@router.patch(
    "/{incident_id}/status",
    response_model=IncidentRead,
    dependencies=[Depends(require_min_role(OrgRole.INCIDENT_MANAGER))],
)
async def change_incident_status(
    incident_id: UUID,
    payload: IncidentStatusUpdate,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Incident:
    incident = await _load_incident(db, incident_id, auth.organization_id)
    _update_resolved_at(incident, payload.status)
    await enqueue_event(
        db,
        organization_id=auth.organization_id,
        event_type="incident.status_changed",
        aggregate_type="incident",
        aggregate_id=incident.id,
        payload={"status": payload.status.value},
    )
    await db.commit()
    await db.refresh(incident)
    return incident


@router.put(
    "/{incident_id}/assign",
    response_model=IncidentRead,
    dependencies=[Depends(require_min_role(OrgRole.INCIDENT_MANAGER))],
)
async def assign_incident(
    incident_id: UUID,
    payload: IncidentAssignment,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Incident:
    incident = await _load_incident(db, incident_id, auth.organization_id)
    incident.assigned_team = payload.assigned_team
    incident.assigned_to = payload.assigned_to
    await enqueue_event(
        db,
        organization_id=auth.organization_id,
        event_type="incident.assigned",
        aggregate_type="incident",
        aggregate_id=incident.id,
        payload=payload.model_dump(),
    )
    await db.commit()
    await db.refresh(incident)
    return incident


@router.post(
    "/{incident_id}/resolve",
    response_model=IncidentRead,
    dependencies=[Depends(require_min_role(OrgRole.INCIDENT_MANAGER))],
)
async def resolve_incident(
    incident_id: UUID,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> Incident:
    incident = await _load_incident(db, incident_id, auth.organization_id)
    _update_resolved_at(incident, IncidentStatus.RESOLVED)
    await enqueue_event(
        db,
        organization_id=auth.organization_id,
        event_type="incident.resolved",
        aggregate_type="incident",
        aggregate_id=incident.id,
        payload={"resolved_at": datetime.now(timezone.utc).isoformat()},
    )
    await db.commit()
    await db.refresh(incident)
    return incident


@router.post(
    "/{incident_id}/analysis",
    response_model=IncidentAnalysis,
    dependencies=[Depends(require_min_role(OrgRole.INCIDENT_MANAGER))],
)
async def analyze_incident_endpoint(
    incident_id: UUID,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> dict:
    incident = await _load_incident(db, incident_id, auth.organization_id)
    return await analyze_incident(
        incident.title,
        incident.description,
        incident.severity.value,
    )


@router.delete(
    "/{incident_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_min_role(OrgRole.ADMIN))],
)
async def delete_incident(
    incident_id: UUID,
    db: AsyncSession = Depends(get_tenant_db),
    auth: AuthContext = Depends(get_auth_context),
) -> None:
    incident = await _load_incident(db, incident_id, auth.organization_id)
    await enqueue_event(
        db,
        organization_id=auth.organization_id,
        event_type="incident.deleted",
        aggregate_type="incident",
        aggregate_id=incident.id,
        payload={"incident_number": incident.incident_number},
    )
    await db.delete(incident)
    await db.commit()
