from pathlib import Path

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "ResolveIQ"
    app_env: str = "development"
    jwt_secret_key: str = Field(
        default="development-only-change-me",
        validation_alias=AliasChoices("JWT_SECRET_KEY", "SECRET_KEY"),
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 14
    database_url: str = "postgresql+asyncpg://resolveiq:resolveiq_dev@localhost:5433/resolveiq"
    redis_url: str = "redis://localhost:6379/0"
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_event_topic: str = "resolveiq.events.v1"
    outbox_poll_interval_seconds: float = 1.0
    outbox_batch_size: int = 50
    outbox_max_attempts: int = 8
    outbox_retry_base_seconds: float = 0.5
    cors_origins: str = "http://localhost:5173"
    ai_provider: str = "none"
    ai_model: str = "gemini-2.5-flash"
    gemini_api_key: str = ""
    hf_token: str = ""
    hf_base_url: str = "https://router.huggingface.co/v1"
    hf_model: str = "Qwen/Qwen2.5-7B-Instruct"
    upload_dir: str = "./data/uploads"
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        extra="ignore",
        case_sensitive=False,
    )

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.ai_provider.lower() not in {"none", "gemini", "huggingface"}:
            raise ValueError("AI_PROVIDER must be none, gemini, or huggingface")
        if self.app_env.lower() != "development" and (
            self.jwt_secret_key == "development-only-change-me"
            or len(self.jwt_secret_key) < 32
        ):
            raise ValueError("Set JWT_SECRET_KEY to a unique secret of at least 32 characters outside development")
        if self.access_token_expire_minutes <= 0 or self.refresh_token_expire_days <= 0:
            raise ValueError("Token expiration settings must be positive")
        if self.outbox_poll_interval_seconds <= 0 or self.outbox_batch_size <= 0:
            raise ValueError("Outbox polling interval and batch size must be positive")
        if self.outbox_max_attempts <= 0 or self.outbox_retry_base_seconds <= 0:
            raise ValueError("Outbox retry settings must be positive")
        return self

settings = Settings()
