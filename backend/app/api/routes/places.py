import logging
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.report_cache import ReportCache
from app.models.place import Place
from app.models.user import User
from app.schemas.personal import PersonalProfile
from app.services import (
    auth_service,
    personal_briefing,
    personal_scoring,
    place_assessment,
    place_geography,
    place_research,
    place_service,
    rule_scoring,
)
from app.services.cache_service import get_cached_report, set_cached_report
from app.services.research_progress import track

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/places", tags=["Neighborhood search"])


@router.get("/suggest")
def suggest_places(q: str = Query(min_length=2, max_length=150), db: Session = Depends(get_db)):
    # Search-as-you-type stays local. It does not call the public Nominatim API.
    results = [place_service.register(db, target) for target in place_service.suggest_neighborhoods(q)]
    return {"results": [place_service.public_place(db, row) for row in results]}


@router.get("/search")
def search_places(q: str = Query(min_length=2, max_length=150), db: Session = Depends(get_db)):
    words = [w for w in place_service.normalize(q).split() if w not in {"mahallesi", "mah"}]
    if not words:
        raise HTTPException(400, "Mahalle adıyla birlikte ilçe veya şehir yazabilirsin.")
    local = [p for p in db.query(Place).all() if all(w in place_service.normalize(
        " ".join(p.target[k] for k in ("name", "district", "city"))) for w in words)]
    notice = None
    try:
        found = place_service.suggest_neighborhoods(q.strip(), limit=20)
        if not found:
            found = place_service.lookup_neighborhoods(q.strip())
    except Exception as error:
        logger.warning("Place lookup unavailable: %s", type(error).__name__)
        if not local:
            raise HTTPException(503, "Mahalle arama servisine şu anda ulaşılamıyor. Tekrar deneyebilirsin.") from None
        found = []
        notice = "Arama servisine ulaşılamadı; eşleşen kayıtlı mahalleler gösteriliyor."
    results = {p.id: p for p in local}
    for target in found:
        p = place_service.register(db, target)
        results[p.id] = p
    return {"results": [place_service.public_place(db, p) for p in results.values()], "notice": notice,
            "attribution": "© OpenStreetMap contributors"}


def require_place(db, identity):
    place = db.get(Place, identity)
    if not place:
        raise HTTPException(404, "Mahalle bulunamadı. Önce aramadan bir mahalle seç.")
    return place


@router.get("/{identity}")
def place_details(identity: str, db: Session = Depends(get_db)):
    return place_service.public_place(db, require_place(db, identity))


@router.get("/{identity}/report/status")
def report_status(identity: str, request: Request, db: Session = Depends(get_db)):
    require_place(db, identity)
    active = request.app.state.place_report_progress.get(identity)
    if active:
        return {"phase": active}
    cached = get_cached_report(db, "place:" + identity, increment_hit=False)
    return {"phase": "ready" if cached and place_assessment.is_current_report(cached[0]) else "checking"}


def _resolve_report_coords(report):
    place = report.get("place") or {}
    loc = place.get("location")
    if isinstance(loc, dict) and loc.get("lat") is not None and loc.get("lon") is not None:
        return loc["lat"], loc["lon"]
    rec_hazard = (report.get("research_record") or {}).get("hazard") or {}
    gp = rec_hazard.get("gridPoint")
    if isinstance(gp, dict) and gp.get("lat") is not None and gp.get("lon") is not None:
        return gp["lat"], gp["lon"]
    known = rule_scoring.matched_record(place) if place.get("name") else None
    kgp = ((known or {}).get("hazard") or {}).get("gridPoint")
    if isinstance(kgp, dict) and kgp.get("lat") is not None and kgp.get("lon") is not None:
        return kgp["lat"], kgp["lon"]
    if all(place.get(k) for k in ("name", "district", "city")):
        try:
            point = place_geography.resolve_point(place)
            if point and point.get("lat") is not None and point.get("lon") is not None:
                return point["lat"], point["lon"]
        except Exception:
            return None
    return None


def _ensure_air_quality(db: Session, slug: str, report: dict) -> dict:
    """Lazily backfill 30-day Open-Meteo air quality once for cached reports missing it."""
    if not settings.AIR_QUALITY_LIVE_BACKFILL or not isinstance(report, dict):
        return report
    existing = report.get("air_quality") or (report.get("research_record") or {}).get("air_quality")
    if isinstance(existing, dict) and existing.get("eaqi_avg") is not None:
        return report
    coords = _resolve_report_coords(report)
    if not coords:
        return report
    aq = place_geography.air_quality_for(coords[0], coords[1], timeout=5)
    if not aq or aq.get("eaqi_avg") is None:
        return report
    updated = {**report, "air_quality": aq}
    if isinstance(report.get("research_record"), dict):
        updated["research_record"] = {**report["research_record"], "air_quality": aq}
    try:
        entry = db.query(ReportCache).filter_by(slug=slug).first()
        if entry is not None:
            entry.report_data = updated
            db.commit()
    except Exception:
        db.rollback()
    return updated


def _ensure_lifestyle_pois(db: Session, slug: str, report: dict) -> tuple[dict, bool]:
    """Lazily backfill extended OSM lifestyle POIs once for cached reports without altering M1-M4 scores."""
    if not settings.LIFESTYLE_POI_LIVE_BACKFILL or not isinstance(report, dict):
        return report, False
    if report.get("lifestyle_pois_checked"):
        return report, False
    existing_venues = (
        (report.get("research_record") or {}).get("venues")
        or ((report.get("assessment") or {}).get("briefing") or {}).get("venues")
        or []
    )
    has_extended = any(
        v.get("type") in place_geography.LIFESTYLE_POI_TYPES and v.get("distance_m") is not None
        for v in existing_venues
        if isinstance(v, dict)
    )
    if has_extended:
        return report, False
    coords = _resolve_report_coords(report)
    if not coords:
        return report, False
    pois = place_geography.lifestyle_pois_for(coords[0], coords[1], timeout=6)
    updated = {**report, "lifestyle_pois": pois, "lifestyle_pois_checked": True}
    try:
        entry = db.query(ReportCache).filter_by(slug=slug).first()
        if entry is not None:
            entry.report_data = updated
            db.commit()
    except Exception:
        db.rollback()
    return updated, bool(pois)


def _load_report_for_personal(db: Session, identity: str) -> tuple[dict, bool]:
    require_place(db, identity)
    slug = "place:" + identity
    cached = get_cached_report(db, slug, increment_hit=False)
    if cached is None:
        raise HTTPException(404, "Kişisel analiz için önce bu mahallenin temel raporu hazırlanmalı.")
    raw_report = cached[0]
    if not place_assessment.is_current_report(raw_report):
        if raw_report.get("assessment", {}).get("categories"):
            summarized_base = raw_report
        elif raw_report.get("categories") or raw_report.get("research_record"):
            summarized_base = place_assessment.source_summary(raw_report)
        else:
            raise HTTPException(404, "Kişisel analiz için önce bu mahallenin temel raporu hazırlanmalı.")
    else:
        summarized_base = raw_report
    report = _ensure_air_quality(db, slug, summarized_base)
    report, backfilled = _ensure_lifestyle_pois(db, slug, report)
    return place_assessment.with_score_summary(report), backfilled


@router.post("/{identity}/personalized")
def personalized_report(
    identity: str,
    profile: PersonalProfile,
    user: User | None = Depends(auth_service.get_optional_user),
    db: Session = Depends(get_db),
):
    access = auth_service.authorize_personal_access(db, user, identity, consume_trial=True)
    summarized, backfilled = _load_report_for_personal(db, identity)
    evaluated = personal_scoring.evaluate_personalized_report(
        summarized,
        profile,
        poi_backfilled=backfilled,
    )
    evaluated["briefing"] = personal_briefing.build_rule_briefing(evaluated, profile)
    evaluated["access"] = access
    return evaluated


@router.post("/{identity}/personalized/briefing")
def personalized_briefing_endpoint(
    identity: str,
    profile: PersonalProfile,
    user: User | None = Depends(auth_service.get_optional_user),
    db: Session = Depends(get_db),
):
    auth_service.authorize_personal_access(db, user, identity, consume_trial=False)
    summarized, backfilled = _load_report_for_personal(db, identity)
    evaluated = personal_scoring.evaluate_personalized_report(
        summarized,
        profile,
        poi_backfilled=backfilled,
    )
    return personal_briefing.get_or_build_personal_briefing(
        db,
        identity,
        summarized.get("reference_date"),
        evaluated,
        profile,
    )


@router.get("/{identity}/report")
def read_report(identity: str, response: Response, db: Session = Depends(get_db)):
    require_place(db, identity)
    slug = "place:" + identity
    cached = get_cached_report(db, slug)
    if cached is None or not place_assessment.is_current_report(cached[0]):
        raise HTTPException(404, "Bu mahalle için tam rapor henüz hazırlanmadı.")
    report = _ensure_air_quality(db, slug, cached[0])
    response.headers["X-Cache"] = "HIT"
    response.headers["X-Cache-Hits"] = str(cached[1])
    return place_assessment.with_score_summary(report)


def previous_report(db, identity, response):
    entry = db.query(ReportCache).filter_by(slug="place:" + identity).first()
    if entry is None:
        return None
    report = entry.report_data
    if (report.get("place", {}).get("id") != identity or not report.get("reference_date")
            or not report.get("assessment", {}).get("categories")
            or not place_assessment.is_current_report(report)):
        return None
    response.headers["X-Cache"] = "STALE"
    return {**place_assessment.with_score_summary(report), "refresh_status": "previous_report"}


@router.post("/{identity}/report")
def prepare_report(identity: str, request: Request, response: Response, refresh: bool = False, db: Session = Depends(get_db)):
    place = require_place(db, identity)
    # Fixed lock stripes bound memory and make concurrent clicks on one locality
    # share the same completed report in this API process.
    lock = request.app.state.place_report_locks[int(identity[:8], 16) % 32]
    with lock:
        slug = "place:" + identity
        cached = get_cached_report(db, slug)
        if not refresh and cached is not None and place_assessment.is_current_report(cached[0]):
            report = _ensure_air_quality(db, slug, cached[0])
            response.headers["X-Cache"] = "HIT"
            return place_assessment.with_score_summary(report)
        if not settings.REPORT_CACHE_ENABLED:
            raise HTTPException(503, "Rapor hazırlamak için sunucu önbelleği etkin olmalı.")
        if not request.app.state.place_generation_slots.acquire(blocking=False):
            previous = previous_report(db, identity, response)
            if previous:
                return previous
            raise HTTPException(429, "Şu anda başka raporlar hazırlanıyor. Biraz sonra tekrar dene.", headers={"Retry-After": "30"})
        try:
            progress = request.app.state.place_report_progress
            needs_fresh = refresh or cached is None or place_assessment.needs_research(cached[0])
            progress[identity] = "research" if needs_fresh else "writing"
            with track(lambda value: progress.__setitem__(identity, value)):
                if not needs_fresh:
                    try:
                        report = place_assessment.assess_place_report(cached[0])
                    except place_research.ProviderBusy:
                        report = place_assessment.source_summary(cached[0])
                else:
                    report = place_research.generate_place_report(place.target, identity)
        except place_research.ResearchUnavailable as error:
            previous = previous_report(db, identity, response)
            if previous:
                return previous
            raise HTTPException(503, str(error)) from None
        except Exception as error:
            logger.warning("Place research failed: %s", type(error).__name__)
            previous = previous_report(db, identity, response)
            if previous:
                return previous
            raise HTTPException(502, "Kaynak araştırması veya rapor servisi yanıt veremedi. Rapor kaydedilmedi; tekrar deneyebilirsin.") from None
        finally:
            request.app.state.place_report_progress.pop(identity, None)
            request.app.state.place_generation_slots.release()
        ttl = settings.REPORT_CACHE_TTL_SECONDS
        if report.get("assessment_mode") == "source_summary":
            previous = previous_report(db, identity, response)
            if previous:
                def scored_categories(candidate):
                    return {row["category"] for row in candidate["assessment"]["categories"] if row.get("score") is not None}
                if scored_categories(previous) - scored_categories(report):
                    return previous
            ttl = min(ttl, 300)
        set_cached_report(db, "place:" + identity, report, ttl, "places-v3:rules")
        response.headers["X-Cache"] = "MISS"
        response.status_code = 201
        return report
