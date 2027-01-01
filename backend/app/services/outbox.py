from __future__ import annotations

import asyncio
import logging
import random
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone
from typing import Any

from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from aiokafka.structs import OffsetAndMetadata
from pydantic import ValidationError
from sqlalchemy import select, text, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging_context import correlation_id_var
from app.db.session import AsyncSessionLocal
from app.models.auth import ConsumerInbox, DeadLetterEvent, OutboxEvent
from app.schemas.events import EventEnvelope

logger = logging.getLogger("resolveiq.outbox")

EventHandler = Callable[[AsyncSession, EventEnvelope], Awaitable[None]]


async def enqueue_event(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    event_type: str,
    aggregate_type: str,
    aggregate_id: uuid.UUID,
    payload: dict[str, Any],
) -> EventEnvelope:
    event = EventEnvelope(
        event_id=uuid.uuid4(),
        event_type=event_type,
        schema_version=1,
        occurred_at=datetime.now(timezone.utc),
        organization_id=organization_id,
        aggregate_type=aggregate_type,
        aggregate_id=aggregate_id,
        correlation_id=correlation_id_var.get()
        if correlation_id_var.get() != "-"
        else None,
        payload=payload,
    )
    db.add(
        OutboxEvent(
            event_id=event.event_id,
            organization_id=event.organization_id,
            event_type=event.event_type,
            schema_version=event.schema_version,
            aggregate_type=event.aggregate_type,
            aggregate_id=event.aggregate_id,
            payload=event.model_dump(mode="json"),
            occurred_at=event.occurred_at,
        )
    )
    return event


async def _claim_events(batch_size: int, lease_seconds: int) -> list[EventEnvelope]:
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        rows = (
            await db.execute(
                select(OutboxEvent)
                .where(
                    OutboxEvent.published_at.is_(None),
                    OutboxEvent.dead_lettered_at.is_(None),
                    OutboxEvent.available_at <= now,
                    (OutboxEvent.locked_until.is_(None) | (OutboxEvent.locked_until <= now)),
                )
                .order_by(OutboxEvent.created_at, OutboxEvent.event_id)
                .limit(batch_size)
                .with_for_update(skip_locked=True)
            )
        ).scalars().all()
        envelopes = [
            EventEnvelope.model_validate(row.payload)
            for row in rows
        ]
        for row in rows:
            row.locked_until = now + timedelta(seconds=lease_seconds)
        await db.commit()
        return envelopes


async def _mark_published(event_id: uuid.UUID) -> None:
    async with AsyncSessionLocal() as db:
        await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        await db.execute(
            update(OutboxEvent)
            .where(OutboxEvent.event_id == event_id, OutboxEvent.published_at.is_(None))
            .values(
                published_at=datetime.now(timezone.utc),
                locked_until=None,
                last_error=None,
            )
        )
        await db.commit()


async def _mark_failed(
    event: EventEnvelope,
    error: Exception,
    *,
    max_attempts: int,
    retry_base_seconds: float,
) -> None:
    async with AsyncSessionLocal() as db:
        await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        row = (
            await db.execute(
                select(OutboxEvent)
                .where(OutboxEvent.event_id == event.event_id)
                .with_for_update()
            )
        ).scalar_one()
        row.attempts += 1
        row.last_error = f"{type(error).__name__}: {error}"[:2000]
        row.locked_until = None
        if row.attempts >= max_attempts:
            row.dead_lettered_at = datetime.now(timezone.utc)
            db.add(
                DeadLetterEvent(
                    event_id=event.event_id,
                    organization_id=event.organization_id,
                    consumer_name="outbox-publisher",
                    event_type=event.event_type,
                    payload=event.model_dump(mode="json"),
                    attempts=row.attempts,
                    last_error=row.last_error,
                )
            )
        else:
            ceiling = min(retry_base_seconds * (2 ** (row.attempts - 1)), 300.0)
            row.available_at = datetime.now(timezone.utc) + timedelta(
                seconds=ceiling * random.uniform(0.8, 1.2)
            )
        await db.commit()


async def publish_outbox_once(
    producer: AIOKafkaProducer,
    *,
    batch_size: int | None = None,
    max_attempts: int | None = None,
) -> int:
    envelopes = await _claim_events(batch_size or settings.outbox_batch_size, lease_seconds=60)
    published = 0
    for event in envelopes:
        try:
            await producer.send_and_wait(
                settings.kafka_event_topic,
                key=str(event.organization_id).encode("utf-8"),
                value=event.model_dump_json().encode("utf-8"),
            )
        except Exception as exc:
            await _mark_failed(
                event,
                exc,
                max_attempts=max_attempts or settings.outbox_max_attempts,
                retry_base_seconds=settings.outbox_retry_base_seconds,
            )
            logger.exception(
                "Outbox publish failed",
                extra={"event_id": str(event.event_id), "event_type": event.event_type},
            )
        else:
            await _mark_published(event.event_id)
            published += 1
    return published


async def run_outbox_publisher(stop_event: asyncio.Event) -> None:
    while not stop_event.is_set():
        producer = AIOKafkaProducer(
            bootstrap_servers=settings.kafka_bootstrap_servers,
            client_id="resolveiq-outbox",
            enable_idempotence=True,
        )
        started = False
        try:
            await producer.start()
            started = True
            while not stop_event.is_set():
                await publish_outbox_once(producer)
                try:
                    await asyncio.wait_for(
                        stop_event.wait(),
                        timeout=settings.outbox_poll_interval_seconds,
                    )
                except asyncio.TimeoutError:
                    pass
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Outbox publisher connection or poll failed")
        finally:
            if started:
                await producer.stop()

        if not stop_event.is_set():
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=2.0)
            except asyncio.TimeoutError:
                pass


async def process_event_once(
    consumer_name: str,
    event: EventEnvelope,
    handler: EventHandler,
) -> bool:
    async with AsyncSessionLocal() as db:
        await db.execute(
            text(
                "SELECT set_config('app.current_org_id', :org_id, true), "
                "set_config('app.is_platform_admin', 'false', true)"
            ),
            {"org_id": str(event.organization_id)},
        )
        inserted = await db.execute(
            pg_insert(ConsumerInbox)
            .values(
                consumer_name=consumer_name,
                event_id=event.event_id,
                organization_id=event.organization_id,
                event_type=event.event_type,
            )
            .on_conflict_do_nothing(index_elements=["consumer_name", "event_id"])
        )
        if inserted.rowcount == 0:
            await db.commit()
            return False
        await handler(db, event)
        await db.commit()
        return True


async def _store_dead_letter(
    consumer_name: str,
    *,
    event_id: uuid.UUID,
    organization_id: uuid.UUID | None,
    event_type: str,
    payload: dict[str, Any],
    attempts: int,
    error: str,
) -> None:
    async with AsyncSessionLocal() as db:
        await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        await db.execute(
            pg_insert(DeadLetterEvent)
            .values(
                event_id=event_id,
                organization_id=organization_id,
                consumer_name=consumer_name,
                event_type=event_type,
                payload=payload,
                attempts=attempts,
                last_error=error[:4000],
            )
            .on_conflict_do_nothing(index_elements=["consumer_name", "event_id"])
        )
        await db.commit()


async def consume_event_with_retries(
    consumer_name: str,
    event: EventEnvelope,
    handler: EventHandler,
    *,
    max_attempts: int | None = None,
) -> bool:
    attempts_limit = max_attempts or settings.outbox_max_attempts
    last_error: Exception | None = None
    for attempt in range(1, attempts_limit + 1):
        try:
            return await process_event_once(consumer_name, event, handler)
        except Exception as exc:
            last_error = exc
            logger.exception(
                "Event consumer handler failed",
                extra={
                    "consumer_name": consumer_name,
                    "event_id": str(event.event_id),
                    "attempt": attempt,
                },
            )
            if attempt < attempts_limit:
                ceiling = min(settings.outbox_retry_base_seconds * (2 ** (attempt - 1)), 300.0)
                await asyncio.sleep(ceiling * random.uniform(0.8, 1.2))

    if last_error is None:
        raise RuntimeError("Event consumer exhausted retries without an error")
    await _store_dead_letter(
        consumer_name,
        event_id=event.event_id,
        organization_id=event.organization_id,
        event_type=event.event_type,
        payload=event.model_dump(mode="json"),
        attempts=attempts_limit,
        error=f"{type(last_error).__name__}: {last_error}",
    )
    return False


async def run_kafka_consumer(
    consumer_name: str,
    group_id: str,
    handler: EventHandler,
    stop_event: asyncio.Event,
    *,
    topic: str | None = None,
) -> None:
    consumer = AIOKafkaConsumer(
        topic or settings.kafka_event_topic,
        bootstrap_servers=settings.kafka_bootstrap_servers,
        group_id=group_id,
        enable_auto_commit=False,
        auto_offset_reset="earliest",
    )
    await consumer.start()
    try:
        while not stop_event.is_set():
            records = await consumer.getmany(timeout_ms=1000, max_records=100)
            for topic_partition, messages in records.items():
                for message in messages:
                    try:
                        event = EventEnvelope.model_validate_json(message.value)
                    except (ValidationError, ValueError, UnicodeDecodeError) as exc:
                        await _store_dead_letter(
                            consumer_name,
                            event_id=uuid.uuid5(
                                uuid.NAMESPACE_URL,
                                f"{message.topic}:{message.partition}:{message.offset}",
                            ),
                            organization_id=None,
                            event_type="invalid_event_envelope",
                            payload={"raw": message.value.decode("utf-8", errors="replace")},
                            attempts=1,
                            error=f"{type(exc).__name__}: {exc}",
                        )
                    else:
                        await consume_event_with_retries(consumer_name, event, handler)
                    await consumer.commit(
                        {
                            topic_partition: OffsetAndMetadata(
                                message.offset + 1,
                                "",
                            )
                        }
                    )
    finally:
        await consumer.stop()
