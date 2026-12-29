from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "ResolveIQ"
    app_env: str = "development"
    secret_key: str = "development-only-change-me"
    database_url: str = "postgresql+asyncpg://resolveiq:resolveiq_dev@localhost:5433/resolveiq"
    redis_url: str = "redis://localhost:6379/0"
    kafka_bootstrap_servers: str = "localhost:9092"
    cors_origins: str = "http://localhost:5173"
    ai_provider: str = "none"
    ai_model: str = "gemini-2.5-flash"
    gemini_api_key: str = ""
    hf_token: str = ""
    hf_base_url: str = "https://router.huggingface.co/v1"
    hf_model: str = "Qwen/Qwen2.5-7B-Instruct"
    upload_dir: str = "./data/uploads"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

settings = Settings()
