from collections import deque
from contextlib import asynccontextmanager
from threading import BoundedSemaphore, Lock

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.auth import router as auth_router
from app.api.routes.neighborhoods import router as neighborhoods_router
from app.api.routes.places import router as places_router
from app.api.routes.report_chat import router as report_chat_router
from app.core.config import settings
from app.core.database import Base, _create_db_engine, create_session_factory
from app.models import user as _user_models  # noqa: F401
from app.services.auth_service import seed_demo_accounts
from app.services.place_service import prewarm_saved
from app.services.seed_service import seed_initial_data


def create_app(database_url: str | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(application: FastAPI):
        engine, backend = _create_db_engine(database_url)
        application.state.database_backend = backend
        application.state.session_factory = create_session_factory(engine)
        try:
            Base.metadata.create_all(bind=engine)
            with application.state.session_factory() as db:
                seed_initial_data(db)
                seed_demo_accounts(db)
                prewarm_saved(db, settings.REPORT_CACHE_TTL_SECONDS)
            yield
        finally:
            engine.dispose()

    application = FastAPI(
        title=settings.APP_NAME,
        description=(
            "MahallEN M1 project skeleton (SE3003 Team Axiom). "
            "Uses illustrative pilot data; source validation and live integration are planned work."
        ),
        version="0.1.0",
        debug=settings.DEBUG,
        lifespan=lifespan,
    )
    application.state.ai_refresh_lock = Lock()
    application.state.ai_refresh_not_before = 0.0
    application.state.place_report_locks = [Lock() for _ in range(32)]
    application.state.place_generation_slots = BoundedSemaphore(2)
    application.state.place_report_progress = {}
    application.state.report_chat_requests = deque()
    application.state.report_chat_lock = Lock()
    application.state.report_chat_not_before = 0.0
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type", "Authorization", "X-AI-Refresh-Token"],
        expose_headers=["X-Cache", "X-Cache-Hits", "Retry-After"],
    )
    application.include_router(auth_router, prefix="/api/v1")
    application.include_router(neighborhoods_router, prefix="/api/v1")
    application.include_router(places_router, prefix="/api/v1")
    application.include_router(report_chat_router, prefix="/api/v1")

    @application.get("/api/v1/health", tags=["System"])
    def health_check(request: Request):
        return {
            "status": "ok",
            "project": "MahallEN - AI-Powered Neighborhood Livability Report",
            "team": "Axiom (SE3003)",
            "database_backend": request.app.state.database_backend,
            "llm_provider": "Demo synthesis (sample data)",
            "data_mode": "pilot",
            "pilot_region": "Muğla (Menteşe & Ula)",
        }

    return application


app = create_app()
