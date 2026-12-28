import os
from pathlib import Path
from typing import List
from dotenv import load_dotenv

_BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(_BACKEND_DIR / ".env")
load_dotenv(_BACKEND_DIR.parent / ".env")
load_dotenv()


class Settings:
    """Application configuration loaded from environment variables."""

    APP_NAME: str = os.getenv("APP_NAME", "MahallEN API")
    APP_ENV: str = os.getenv("APP_ENV", "development")
    DEBUG: bool = os.getenv("DEBUG", "False").lower() in ("true", "1", "yes")

    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "sqlite:///./mahallen_local.db",
    )
    AUTO_FALLBACK_SQLITE: bool = os.getenv("AUTO_FALLBACK_SQLITE", "False").lower() in (
        "true",
        "1",
        "yes",
    )

    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_API_KEYS: str = os.getenv("GEMINI_API_KEYS", "")
    # Select a supported model during the planned LLM integration work (#9).
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "").strip()
    GROQ_CHAT_MODEL: str = os.getenv("GROQ_CHAT_MODEL", "").strip() or "openai/gpt-oss-120b"
    NVIDIA_API_KEY: str = os.getenv("NVIDIA_API_KEY", "").strip()
    NVIDIA_CHAT_MODEL: str = os.getenv("NVIDIA_CHAT_MODEL", "").strip() or "nvidia/nemotron-3-ultra-550b-a55b"
    TAVILY_API_KEY: str = os.getenv("TAVILY_API_KEY", "")
    GEMINI_REPORT_MODEL: str = os.getenv("GEMINI_REPORT_MODEL", "gemini-3.5-flash-lite")
    GEMINI_CHAT_MODEL: str = os.getenv("GEMINI_CHAT_MODEL", "").strip() or os.getenv("GEMINI_REPORT_MODEL", "gemini-3.5-flash-lite")

    @property
    def gemini_keys(self) -> List[str]:
        import json
        pool: List[str] = []
        raw = (self.GEMINI_API_KEYS or "").strip()
        if raw.startswith("["):
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    pool.extend(str(k).strip() for k in parsed if str(k).strip())
            except ValueError:
                pass
        elif raw:
            pool.extend(k.strip() for k in raw.split(",") if k.strip())
        if self.GEMINI_API_KEY and self.GEMINI_API_KEY.strip():
            pool.insert(0, self.GEMINI_API_KEY.strip())
        return list(dict.fromkeys(pool))
    # Server-side operator secret; never put this in a VITE_* variable.
    AI_REFRESH_TOKEN: str = os.getenv("AI_REFRESH_TOKEN", "")

    # Persistent report cache settings (#11)
    REPORT_CACHE_ENABLED: bool = os.getenv("REPORT_CACHE_ENABLED", "True").lower() in (
        "true",
        "1",
        "yes",
    )
    REPORT_CACHE_TTL_SECONDS: int = int(os.getenv("REPORT_CACHE_TTL_SECONDS", "2592000"))
    AIR_QUALITY_LIVE_BACKFILL: bool = os.getenv("AIR_QUALITY_LIVE_BACKFILL", "True").lower() in (
        "true",
        "1",
        "yes",
    )
    LIFESTYLE_POI_LIVE_BACKFILL: bool = os.getenv("LIFESTYLE_POI_LIVE_BACKFILL", "True").lower() in (
        "true",
        "1",
        "yes",
    )
    DEMO_AUTH_ENABLED: bool = os.getenv("DEMO_AUTH_ENABLED", "True").lower() in (
        "true",
        "1",
        "yes",
    )
    PLUS_AUTH_ENFORCED: bool = os.getenv("PLUS_AUTH_ENFORCED", "True").lower() in (
        "true",
        "1",
        "yes",
    )

    @property
    def cors_origins(self) -> List[str]:
        origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        return [o.strip() for o in origins.split(",") if o.strip()]


settings = Settings()
