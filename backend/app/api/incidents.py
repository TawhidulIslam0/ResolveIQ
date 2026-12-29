from datetime import datetime, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import get_db
from app.models.incident import Incident, IncidentStatus
from app.schemas.incident import IncidentCreate, IncidentRead, IncidentUpdate
from app.services.ai import analyze_incident

router = APIRouter(prefix="/incidents", tags=["incidents"])

@router.get("", response_model=list[IncidentRead])
async def list_incidents(status: IncidentStatus | None = None, limit: int = Query(50, ge=1, le=200), db: AsyncSession = Depends(get_db)):
    query = select(Incident).order_by(desc(Incident.created_at)).limit(limit)
    if status:
        query = query.where(Incident.status == status)
    result = await db.execute(query)
    return result.scalars().all()

@router.post("", response_model=IncidentRead, status_code=201)
async def create_incident(payload: IncidentCreate, db: AsyncSession = Depends(get_db)):
    incident = Incident(title=payload.title, description=payload.description, severity=payload.severity,
        priority=payload.priority, service_name=payload.service_name, source=payload.source,
        metadata_json=payload.metadata)
    db.add(incident)
    await db.commit()
    await db.refresh(incident)
    return incident

@router.get("/{incident_id}", response_model=IncidentRead)
async def get_incident(incident_id: UUID, db: AsyncSession = Depends(get_db)):
    incident = await db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(404, "Incident not found")
    return incident

@router.patch("/{incident_id}", response_model=IncidentRead)
async def update_incident(incident_id: UUID, payload: IncidentUpdate, db: AsyncSession = Depends(get_db)):
    incident = await db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(404, "Incident not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(incident, key, value)
    if incident.status == IncidentStatus.RESOLVED and incident.resolved_at is None:
        incident.resolved_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(incident)
    return incident

@router.post("/{incident_id}/analyze")
async def analyze(incident_id: UUID, db: AsyncSession = Depends(get_db)):
    incident = await db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(404, "Incident not found")
    return await analyze_incident(incident.title, incident.description, incident.severity.value)
