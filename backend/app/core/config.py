import logging
import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"
DEFAULT_DB_PATH = (BACKEND_DIR / "krikbuzz.db").as_posix()


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    APP_NAME: str = "Krikbuzz Live API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False

    DATABASE_URL: str = f"sqlite:///{DEFAULT_DB_PATH}"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_TIMEOUT_SECONDS: float = 8.0

    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    SIMULATOR_INTERVAL_SECONDS: float = 3.0
    AUTO_START_SIMULATOR: bool = True
    DEMO_MATCH_ID: str = "demo"
    DEMO_OVERS_LIMIT: int = 20

    CHAT_MAX_MESSAGES: int = 5
    CHAT_WINDOW_SECONDS: int = 10
    CHAT_MAX_LENGTH: int = 500

    ADMIN_NAME: str = "Admin"
    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        if not self.CORS_ORIGINS.strip():
            return []
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def resolved_jwt_secret(self) -> str:
        if self.JWT_SECRET_KEY and self.JWT_SECRET_KEY.strip():
            return self.JWT_SECRET_KEY.strip()
        # Generate ephemeral secret only when not configured (e.g., fresh clone without .env)
        global _EPHEMERAL_SECRET
        if _EPHEMERAL_SECRET is None:
            logger.warning(
                "JWT_SECRET_KEY is not set. Using an ephemeral secret key; tokens will reset on restart."
            )
            _EPHEMERAL_SECRET = secrets.token_urlsafe(48)
        return _EPHEMERAL_SECRET


_EPHEMERAL_SECRET: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
