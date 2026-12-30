from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8-sig",
        extra="ignore",
    )

    github_username: str
    openai_api_key: str
    database_url: str
    openai_model: str = "gpt-5.4-mini"
    github_token: str = ""
    allowed_origins: str = "http://localhost:4321"
    excluded_repos: str = ""
    sync_interval_minutes: int = 60


def split_list(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
