"""Personalized editorial decision briefing & before-moving checklist for MahallEN Plus (M5).

Uses Gemini with strict anti-hallucination validation and ReportCache persistence,
with an always-available deterministic rule-based Turkish fallback.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.schemas.personal import PersonalProfile
from app.services.cache_service import get_cached_report, set_cached_report

logger = logging.getLogger(__name__)
BRIEFING_VERSION = "personal-brief-v1"
BRIEFING_TTL_SECONDS = 7 * 24 * 60 * 60


class PersonalBriefingSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision_summary: str = Field(min_length=80, max_length=1200)
    before_moving_checklist: list[str] = Field(min_length=2, max_length=5)


def profile_hash(profile: PersonalProfile) -> str:
    canonical = json.dumps(profile.model_dump(mode="json"), sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]


def build_rule_briefing(evaluated: dict[str, Any], profile: PersonalProfile) -> dict[str, Any]:
    """Deterministic, zero-hallucination Turkish briefing and moving checklist."""
    place = evaluated.get("place") or {}
    place_name = place.get("name") or "Mahalle"
    overall = evaluated.get("overall_score")
    general = evaluated.get("general_score")
    delta = evaluated.get("delta_vs_general")
    cards = evaluated.get("criteria_cards") or []
    warnings = evaluated.get("warnings") or []
    rent_ctx = evaluated.get("rent_context") or {}
    aq = evaluated.get("air_quality_impact")

    positives = [c for c in cards if (c.get("point_impact") or 0) > 0]
    negatives = [c for c in cards if (c.get("point_impact") or 0) < 0]
    missing_cards = [c for c in cards if c.get("status") == "no_data"]

    sentences: list[str] = []
    if overall is not None:
        if delta is not None and delta >= 5:
            sentences.append(
                f"{place_name}, belirlediğin profilde {overall}/100 uyumla genel değerlendirmeden (+{delta} puan) belirgin biçimde daha avantajlı duruyor."
            )
        elif delta is not None and delta <= -5:
            sentences.append(
                f"{place_name}, seçtiğin kriterler hesaba katıldığında {overall}/100 uyumla genel puandan ({general}) daha geride kalıyor."
            )
        else:
            sentences.append(
                f"{place_name}, belirlediğin yaşam düzeni için {overall}/100 düzeyinde dengeli bir uyum gösteriyor."
            )
    else:
        sentences.append(
            f"{place_name} için bazı temel başlıklar eksik olduğundan genel uyum puanı yerine eldeki somut bulgular öne çıkıyor."
        )

    if positives:
        top_pos = []
        for c in positives[:2]:
            found_check = next((ch for ch in c.get("checks") or [] if ch.get("found") and ch.get("detail")), None)
            if found_check:
                top_pos.append(f"{c['title'].lower()} ({found_check['detail']})")
            else:
                top_pos.append(c["title"].lower())
        sentences.append("Profilin açısından en güçlü taraflar " + " ve ".join(top_pos) + ".")

    if negatives:
        neg_parts = [f"{c['title'].lower()} ({c['point_impact_label']})" for c in negatives[:2]]
        sentences.append("Puanı aşağı çeken başlıca noktalar ise " + " ile ".join(neg_parts) + ".")
    elif rent_ctx.get("explanation"):
        sentences.append(rent_ctx["explanation"])

    # Build 3-4 concrete, profile-tailored before-moving checklist items
    checklist: list[str] = []

    for w in warnings[:2]:
        checklist.append(f"{w['title']}: {w['message']}")

    for c in negatives:
        missing_check = next((ch for ch in c.get("checks") or [] if not ch.get("found")), None)
        if c["id"] == "pet_dog" and missing_check:
            checklist.append(
                f"Köpeğin için {missing_check['label'].lower()} harita kayıtlarında görünmedi; taşınmadan önce evin çevresindeki en yakın noktayı yerinde doğrula."
            )
        elif c["id"] == "edu_preschool":
            checklist.append(
                "Haritada 1.5 km içinde kreş/anaokulu kaydı görülmedi; çevredeki güncel kreş seçeneklerini ve kontenjanlarını ayrıca araştır."
            )
        elif c["id"] == "atmosphere_quiet":
            checklist.append(
                "Yakında birden fazla akşam/bar mekânı kayıtlı; özellikle cuma-cumartesi akşamı bakacağın sokağın ses düzeyini yerinde kontrol et."
            )
        elif c["id"] == "daily_destination" and profile.daily_destination:
            checklist.append(
                f"Kayıtlı hatlarda “{profile.daily_destination}” doğrudan geçmiyor; sabah gidiş-dönüş aktarma süresini harita üzerinden test et."
            )

    if rent_ctx.get("reference_rent_tl") and profile.housing.monthly_budget_tl:
        checklist.append(
            f"İlanlarda görülen kira referansı dışında aidat, depozito ve ısınma giderlerini de {profile.housing.monthly_budget_tl:,} TL bütçene ekleyerek hesapla.".replace(",", ".")
        )
    elif profile.housing.budget_sensitivity == "flexible_quality":
        checklist.append(
            "Bütçe esnekliği nedeniyle üst segment dairelerde bina yaşı, otopark ve ses yalıtımı standartlarını ilan özelinde kıyasla."
        )

    if profile.household == "family_with_kids":
        checklist.append(
            "Yakındaki okulların harita mesafesi dışında servis güzergâhı, adres kayıt bölgesi ve eğitim koşullarını okul yönetimiyle teyit et."
        )

    if profile.commute_mode == "private_car":
        checklist.append(
            "Akşam saatlerinde sokak park yoğunluğunu ve bakacağın binada kapalı/açık otopark tahsisini mutlaka sor."
        )

    if missing_cards and len(checklist) < 4:
        names = ", ".join(c["title"].lower() for c in missing_cards[:2])
        checklist.append(
            f"{names} için harita kaydı eksik göründü; bu ihtiyaçları sokak gezisinde doğrudan teyit et."
        )

    if aq and aq.get("pct", 0) < 0 and len(checklist) < 4:
        checklist.append(
            f"Son 30 gün hava kalitesi ({aq.get('status_label')}) hassasiyetin açısından düşük; yoğun trafik arterlerinden uzak ara sokakları tercih et."
        )

    if len(checklist) < 3:
        checklist.append(
            "Deprem göstergesi bölgesel bir ölçümdür; seçeceğin binanın yapım yılı, zemin etüdü ve yapı denetim belgelerini mutlaka iste."
        )
    if len(checklist) < 3:
        checklist.append(
            "Evin kapısından günlük kullanacağın durak, market veya parka yürüyüş yolunu gündüz ve akşam ayrı ayrı dene."
        )

    deduped_checklist = list(dict.fromkeys(checklist))[:4]
    return {
        "mode": "rules",
        "decision_summary": " ".join(sentences),
        "before_moving_checklist": deduped_checklist,
        "generated_by": "MahallEN · kural tabanlı kişisel brifing",
        "version": BRIEFING_VERSION,
    }


def _validate_briefing(parsed: PersonalBriefingSchema) -> None:
    text = " ".join([parsed.decision_summary, *parsed.before_moving_checklist]).casefold()
    forbidden = (
        "en iyi okul",
        "en kaliteli eğitim",
        "yüksek akademik başarı",
        "hiç veteriner yok",
        "hiç kreş yok",
        "hiç okul yok",
        "deprem açısından tamamen güvenli",
        "suç oranı sıfır",
    )
    if any(phrase in text for phrase in forbidden):
        raise ValueError("Kişisel brifing doğrulanmamış genelleme içerdiği için reddedildi.")


def _gemini_personal_briefing(evaluated: dict[str, Any], profile: PersonalProfile) -> dict[str, Any]:
    from google import genai
    from google.genai import types
    from app.services.place_research import gemini_generate, gemini_http_options

    package = {
        "place": evaluated.get("place"),
        "profile_label": evaluated.get("profile_label"),
        "profile_summary": evaluated.get("profile_summary"),
        "overall_score": evaluated.get("overall_score"),
        "general_score": evaluated.get("general_score"),
        "delta_vs_general": evaluated.get("delta_vs_general"),
        "base_weighted_score": evaluated.get("base_weighted_score"),
        "criteria_total_delta_label": evaluated.get("criteria_total_delta_label"),
        "rent_context": evaluated.get("rent_context"),
        "air_quality_impact": evaluated.get("air_quality_impact"),
        "warnings": evaluated.get("warnings"),
        "criteria_cards": [
            {
                "title": c["title"],
                "status": c["status"],
                "point_impact_label": c["point_impact_label"],
                "checks": c.get("checks") or [],
                "summary": c["summary"],
            }
            for c in evaluated.get("criteria_cards") or []
        ],
        "daily_destination": profile.daily_destination,
    }
    schema = PersonalBriefingSchema.model_json_schema()

    def clean(node):
        if isinstance(node, dict):
            return {k: clean(v) for k, v in node.items() if k not in {"additionalProperties", "title"}}
        return [clean(v) for v in node] if isinstance(node, list) else node

    instruction = (
        "MahallEN Plus için sade, güvenilir ve doğrudan kullanıcıya hitap eden Türkçe bir kişisel karar brifingi yaz. "
        "Verilen JSON dışından tek bir mekân adı, fiyat, mesafe veya tarih UYDURMA. "
        "Üslup: Bürokrasi veya yapay zekâ klişelerinden ('harika bir seçenek', 'genel olarak değerlendirildiğinde', 'bulunmaktadır') uzak dur; "
        "duru, sakin ve somut bir editör dili kullan. "
        "decision_summary: 2–3 akıcı cümlelik tek paragraf. Kullanıcının yaşam profiline göre bu mahallenin en güçlü ve en zayıf yanlarını "
        "verilen gerçek mekân adları, mesafeler veya bütçe farkıyla özetle. "
        "before_moving_checklist: 3–4 kısa, somut ve sadece bu kullanıcının profiline özel 'Taşınmadan önce kontrol et' maddesi yaz. "
        "Haritada kayıt bulunmayan bir yer için 'mahallede hiç yok' DEME; 'harita kayıtlarında görülmediği için yerinde teyit et' de. "
        "Kira tutarları için 'ortalama kira' DEME; 'ilanlardaki medyan/referans kira' ifadesini kullan. "
        "Okullar için akademik başarı veya 'en iyi okul' iddiası YAPMA. Yalnız JSON döndür."
    )

    api_key = settings.gemini_keys[0] if settings.gemini_keys else settings.GEMINI_API_KEY
    with genai.Client(api_key=api_key, http_options=gemini_http_options()) as client:
        response = gemini_generate(
            client,
            contents=json.dumps(package, ensure_ascii=False),
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_json_schema=clean(schema),
                max_output_tokens=1500,
                system_instruction=instruction,
            ),
        )
        parsed = PersonalBriefingSchema.model_validate_json(response.text)
        _validate_briefing(parsed)
        return {
            "mode": "ai",
            "decision_summary": parsed.decision_summary.strip(),
            "before_moving_checklist": [item.strip() for item in parsed.before_moving_checklist if item.strip()][:4],
            "generated_by": f"Google Gemini ({settings.GEMINI_REPORT_MODEL}) · kaynaklı kişisel brifing",
            "version": BRIEFING_VERSION,
        }


def get_or_build_personal_briefing(
    db: Session,
    place_id: str,
    reference_date: str | None,
    evaluated: dict[str, Any],
    profile: PersonalProfile,
) -> dict[str, Any]:
    """Return cached AI personal briefing if available, generate via Gemini if configured, or fallback to rules."""
    p_hash = profile_hash(profile)
    cache_slug = f"personal-brief:{place_id}:{p_hash}"
    cache_version = f"{BRIEFING_VERSION}:{evaluated.get('scoring_version')}:{reference_date or ''}"

    if settings.REPORT_CACHE_ENABLED:
        cached = get_cached_report(db, cache_slug, increment_hit=False)
        if cached is not None:
            data = cached[0]
            if (
                isinstance(data, dict)
                and data.get("cache_version") == cache_version
                and data.get("decision_summary")
                and (data.get("mode") == "ai" or not (settings.gemini_keys or settings.GEMINI_API_KEY))
            ):
                return {**data, "cached": True}

    result = None
    if settings.gemini_keys or settings.GEMINI_API_KEY:
        try:
            result = _gemini_personal_briefing(evaluated, profile)
        except Exception as exc:
            logger.warning("Personalized Gemini briefing unavailable (%s); using rule fallback.", type(exc).__name__)

    if result is None:
        result = build_rule_briefing(evaluated, profile)

    payload = {**result, "cache_version": cache_version, "profile_hash": p_hash}
    if settings.REPORT_CACHE_ENABLED:
        ttl = min(settings.REPORT_CACHE_TTL_SECONDS, BRIEFING_TTL_SECONDS) if result["mode"] == "ai" else 300
        try:
            set_cached_report(db, cache_slug, payload, ttl, cache_version)
        except Exception:
            db.rollback()
    return {**payload, "cached": False}
