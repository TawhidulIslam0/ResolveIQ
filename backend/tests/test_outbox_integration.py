from __future__ import annotations

import asyncio
import uuid

import pytest
from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from sqlalchemy import delete, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.models.auth import DeadLetterEvent, Organization
from app.schemas.events import EventEnvelope
from app.services.outbox import (
    consume_event_with_retries,
    enqueue_event,
    process_event_once,
    publish_outbox_once,
    run_kafka_consumer,
)


@pytest.mark.asyncio
async def test_transactional_outbox_publishes_and_consumer_deduplicates() -> None:
    engine = create_async_engine(settings.database_url, future=True)
    session_local = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
    organization_id = uuid.uuid4()
    failed_event_id = uuid.uuid4()
    consumer_dead_letter_id = uuid.uuid4()
    runner_event_id = uuid.uuid4()
    consumer_name = f"test-consumer-{uuid.uuid4().hex}"
    runner_name = f"test-runner-{uuid.uuid4().hex}"
    handled_ids: list[uuid.UUID] = []
    producer: AIOKafkaProducer | None = None
    consumer: AIOKafkaConsumer | None = None
    stop_consumer = asyncio.Event()
    consumer_task: asyncio.Task[None] | None = None

    async def handler(_db: AsyncSession, event: EventEnvelope) -> None:
        assert _db.is_active
        handled_ids.append(event.event_id)

    try:
        async with session_local() as db:
            await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            organization = Organization(
                id=organization_id,
                slug=f"outbox-{uuid.uuid4().hex[:12]}",
                name="Outbox integration",
            )
            db.add(organization)
            await db.flush()
            expected_event = await enqueue_event(
                db,
                organization_id=organization_id,
                event_type="integration.published",
                aggregate_type="integration",
                aggregate_id=uuid.uuid4(),
                payload={"check": "kafka"},
            )
            await db.commit()

        producer = AIOKafkaProducer(
            bootstrap_servers=settings.kafka_bootstrap_servers,
            client_id=f"test-publisher-{uuid.uuid4().hex[:8]}",
        )
        await producer.start()
        assert await publish_outbox_once(producer, batch_size=1) == 1

        consumer = AIOKafkaConsumer(
            settings.kafka_event_topic,
            bootstrap_servers=settings.kafka_bootstrap_servers,
            group_id=consumer_name,
            enable_auto_commit=False,
            auto_offset_reset="earliest",
        )
        await consumer.start()
        received_event: EventEnvelope | None = None
        deadline = asyncio.get_running_loop().time() + 15
        while received_event is None and asyncio.get_running_loop().time() < deadline:
            records = await consumer.getmany(timeout_ms=1000, max_records=50)
            for messages in records.values():
                for message in messages:
                    candidate = EventEnvelope.model_validate_json(message.value)
                    if candidate.event_id == expected_event.event_id:
                        received_event = candidate
                        break
                if received_event is not None:
                    break
        assert received_event is not None
        assert await process_event_once(consumer_name, received_event, handler) is True
        assert await process_event_once(consumer_name, received_event, handler) is False
        assert handled_ids == [received_event.event_id]

        runner_event = EventEnvelope(
            event_id=runner_event_id,
            event_type="integration.consumer_runner",
            schema_version=1,
            occurred_at=received_event.occurred_at,
            organization_id=organization_id,
            aggregate_type="integration",
            aggregate_id=uuid.uuid4(),
            payload={"check": "consumer-runner"},
        )
        consumer_task = asyncio.create_task(
            run_kafka_consumer(runner_name, runner_name, handler, stop_consumer)
        )
        await producer.send_and_wait(
            settings.kafka_event_topic,
            key=str(organization_id).encode("utf-8"),
            value=runner_event.model_dump_json().encode("utf-8"),
        )
        deadline = asyncio.get_running_loop().time() + 15
        while runner_event_id not in handled_ids and asyncio.get_running_loop().time() < deadline:
            await asyncio.sleep(0.1)
        stop_consumer.set()
        await asyncio.wait_for(consumer_task, timeout=10)
        assert handled_ids.count(runner_event_id) == 1

        failed_consumer_event = EventEnvelope(
            event_id=consumer_dead_letter_id,
            event_type="integration.consumer_failure",
            schema_version=1,
            occurred_at=received_event.occurred_at,
            organization_id=organization_id,
            aggregate_type="integration",
            aggregate_id=uuid.uuid4(),
            payload={"check": "consumer-dead-letter"},
        )

        async def fail_handler(_db: AsyncSession, _event: EventEnvelope) -> None:
            raise RuntimeError(f"test handler failure: {_event.event_type}")

        assert await consume_event_with_retries(
            consumer_name,
            failed_consumer_event,
            fail_handler,
            max_attempts=1,
        ) is False

        async with session_local() as db:
            await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            await enqueue_event(
                db,
                organization_id=organization_id,
                event_type="integration.failure",
                aggregate_type="integration",
                aggregate_id=uuid.uuid4(),
                payload={"check": "dead-letter"},
            )
            await db.flush()
            await db.commit()

        class FailingProducer:
            async def send_and_wait(self, *_args, **_kwargs) -> None:
                raise OSError("test broker failure")

        assert await publish_outbox_once(FailingProducer(), batch_size=1, max_attempts=1) == 0
        async with session_local() as db:
            await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            dead_letter = (
                await db.execute(
                    select(DeadLetterEvent).where(DeadLetterEvent.event_type == "integration.failure")
                )
            ).scalar_one()
            failed_event_id = dead_letter.event_id
            assert dead_letter.attempts == 1
            assert "test broker failure" in dead_letter.last_error
    finally:
        if consumer is not None:
            await consumer.stop()
        if producer is not None:
            await producer.stop()
        stop_consumer.set()
        if consumer_task is not None and not consumer_task.done():
            await asyncio.wait_for(consumer_task, timeout=10)
        async with session_local() as cleanup_db:
            await cleanup_db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            await cleanup_db.execute(
                delete(DeadLetterEvent).where(
                    DeadLetterEvent.event_id.in_([failed_event_id, consumer_dead_letter_id])
                )
            )
            await cleanup_db.execute(
                text("DELETE FROM consumer_inbox WHERE consumer_name = :name"),
                {"name": consumer_name},
            )
            await cleanup_db.execute(
                text("DELETE FROM consumer_inbox WHERE consumer_name = :name"),
                {"name": runner_name},
            )
            await cleanup_db.execute(
                text("DELETE FROM consumer_inbox WHERE organization_id = :organization_id"),
                {"organization_id": str(organization_id)},
            )
            await cleanup_db.execute(
                text("DELETE FROM organizations WHERE id = :organization_id"),
                {"organization_id": str(organization_id)},
            )
            await cleanup_db.commit()
        await engine.dispose()
