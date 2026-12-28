"""Transparent, rule-based personalized scoring engine for MahallEN Plus (M5).

Never fabricates scores or claims academic quality; relies strictly on verified
report records, OSM lifestyle POIs, Open-Meteo EAQI, PGA hazard, and transit routes.
Every survey choice produces explicit Var/Bulunamadı sub-checks and a direct +/- point impact.
"""
from __future__ import annotations

import math
from typing import Any

from app.schemas.personal import PersonalProfile
from app.services import place_briefing, place_geography, rule_scoring
from app.services.place_service import normalize

PERSONAL_SCORING_VERSION = "personal-rules-v2"
MAX_TOTAL_CRITERIA_DELTA = 18
CATEGORY_ORDER = (
    "rent_cost",
    "social_life",
    "safety_news",
    "earthquake_hazard",
    "transportation",
)
BASE_WEIGHTS = {
    "rent_cost": 32.0,
    "social_life": 28.0,
    "safety_news": 20.0,
    "earthquake_hazard": 10.0,
    "transportation": 10.0,
}

HOUSEHOLD_LABELS = {
    "solo": "Yalnız yaşam",
    "couple": "Çift",
    "roommates": "Ev arkadaşıyla",
    "family_with_kids": "Çocuklu aile",
}
COMMUTE_LABELS = {
    "remote_hybrid": "Evden / hibrit çalışma",
    "public_transit": "Toplu taşıma",
    "private_car": "Özel araç",
}
ATMOSPHERE_LABELS = {
    "quiet": "Sakin & sessiz",
    "balanced": "Dengeli",
    "lively": "Canlı & sosyal",
    "upscale": "Üst segment / nitelikli çevre",
}
BUDGET_LABELS = {
    "strict": "Bütçe öncelikli",
    "balanced": "Dengeli bütçe",
    "flexible_quality": "Bütçe esnek · kalite öncelikli",
}
SUBKIND_LABELS = {
    "preschool": "Anaokulu / Kreş",
    "primary": "İlkokul",
    "middle": "Ortaokul",
    "high": "Lise",
    "general_school": "Okul / Kolej",
    "university": "Üniversite",
}


def _normalize_weights_100(raw: dict[str, float]) -> dict[str, int]:
    """Normalize positive category weights to integers summing to exactly 100."""
    clamped = {k: max(0.0, float(raw.get(k, 0.0))) for k in CATEGORY_ORDER}
    total = sum(clamped.values())
    if total <= 0:
        return {k: int(BASE_WEIGHTS[k]) for k in CATEGORY_ORDER}
    exact = {k: clamped[k] * 100.0 / total for k in CATEGORY_ORDER}
    floored = {k: int(math.floor(exact[k])) for k in CATEGORY_ORDER}
    remainder = 100 - sum(floored.values())
    order = sorted(CATEGORY_ORDER, key=lambda k: (exact[k] - floored[k], exact[k]), reverse=True)
    for key in order[:remainder]:
        floored[key] += 1
    return floored


def compute_dynamic_weights(profile: PersonalProfile) -> dict[str, int]:
    """Calibrate the 5 core category weights transparently from the user's survey."""
    w = dict(BASE_WEIGHTS)
    sensitivity = profile.housing.budget_sensitivity

    if sensitivity == "strict":
        w["rent_cost"] += 12.0
    elif sensitivity == "flexible_quality":
        w["rent_cost"] = 4.0
        w["social_life"] += 12.0
        w["safety_news"] += 10.0
        w["earthquake_hazard"] += 6.0

    if profile.commute_mode == "public_transit":
        w["transportation"] += 18.0
    elif profile.commute_mode == "private_car":
        w["transportation"] = 6.0
    elif profile.commute_mode == "remote_hybrid":
        w["transportation"] = 6.0
        w["social_life"] += 6.0

    if profile.household == "family_with_kids":
        w["safety_news"] += 8.0
        w["earthquake_hazard"] += 10.0
        if "high_school" in profile.child_ages:
            w["transportation"] += 8.0

    if profile.atmosphere == "quiet":
        w["safety_news"] += 8.0
        w["social_life"] = max(12.0, w["social_life"] - 6.0)
    elif profile.atmosphere == "lively":
        w["social_life"] += 10.0
    elif profile.atmosphere == "upscale":
        w["social_life"] += 10.0
        w["safety_news"] += 8.0
        if sensitivity != "strict":
            w["rent_cost"] = min(w["rent_cost"], 6.0)

    if "earthquake" in profile.priorities:
        w["earthquake_hazard"] += 14.0
    if "walkable_daily" in profile.priorities or "sports_outdoors" in profile.priorities:
        w["social_life"] += 6.0
    if "healthcare_elderly" in profile.priorities:
        w["safety_news"] += 5.0
        w["transportation"] += 4.0

    return _normalize_weights_100(w)


def _budget_score(amount: float | None, budget: float | None) -> int | None:
    """Matches frontend scoring.mjs budgetScore formula exactly."""
    if not amount or amount <= 0 or not budget or budget <= 0:
        return None
    return max(0, min(100, int(round(50 + 200 * (budget - amount) / budget))))


def _resolve_reference_point(report: dict[str, Any]) -> tuple[float, float] | None:
    place = report.get("place") or {}
    loc = place.get("location")
    if isinstance(loc, dict) and loc.get("lat") is not None and loc.get("lon") is not None:
        return float(loc["lat"]), float(loc["lon"])
    hazard = ((report.get("assessment") or {}).get("briefing") or {}).get("hazard") or {}
    gp = hazard.get("gridPoint")
    if isinstance(gp, dict) and gp.get("lat") is not None and gp.get("lon") is not None:
        return float(gp["lat"]), float(gp["lon"])
    rec_hazard = (report.get("research_record") or {}).get("hazard") or {}
    rgp = rec_hazard.get("gridPoint")
    if isinstance(rgp, dict) and rgp.get("lat") is not None and rgp.get("lon") is not None:
        return float(rgp["lat"]), float(rgp["lon"])
    return None


def _collect_venues(report: dict[str, Any]) -> list[dict[str, Any]]:
    """Merge venues from briefing, research_record, and lifestyle_pois without duplicates."""
    ref = _resolve_reference_point(report)
    raw_pools = [
        report.get("lifestyle_pois") or [],
        (report.get("research_record") or {}).get("venues") or [],
        ((report.get("assessment") or {}).get("briefing") or {}).get("venues") or [],
    ]
    merged: dict[str, dict[str, Any]] = {}
    for pool in raw_pools:
        for item in pool:
            if not isinstance(item, dict) or not item.get("name"):
                continue
            if item.get("scope") == "nearby":
                continue
            key = " ".join(str(item["name"]).casefold().split())
            vtype = item.get("type")
            lat = item.get("lat")
            lon = item.get("lon")
            dist_m = item.get("distance_m")
            if dist_m is None and ref and isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
                dist_m = int(round(place_geography.distance_km(ref[0], ref[1], float(lat), float(lon)) * 1000))
            subkind = item.get("subkind") or place_geography.classify_school_subkind(vtype, item.get("name"))
            url = None
            sources = item.get("sources") or []
            if sources and isinstance(sources[0], dict):
                url = sources[0].get("url")
            kind = item.get("kind") or SUBKIND_LABELS.get(subkind) or place_briefing.TYPE_LABELS.get(vtype, "Mekân")
            normalized_item = {
                "name": str(item["name"]).strip(),
                "type": vtype,
                "subkind": subkind,
                "kind": kind,
                "distance_m": int(dist_m) if isinstance(dist_m, (int, float)) else None,
                "address": item.get("address"),
                "url": url,
            }
            existing = merged.get(key)
            if existing is None:
                merged[key] = normalized_item
            else:
                if existing.get("type") is None and normalized_item.get("type"):
                    existing["type"] = normalized_item["type"]
                if existing.get("subkind") is None and normalized_item.get("subkind"):
                    existing["subkind"] = normalized_item["subkind"]
                if existing.get("distance_m") is None and normalized_item.get("distance_m") is not None:
                    existing["distance_m"] = normalized_item["distance_m"]
                if not existing.get("url") and normalized_item.get("url"):
                    existing["url"] = normalized_item["url"]
    return list(merged.values())


def _sort_by_distance(venues: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        venues,
        key=lambda v: (v["distance_m"] is None, v["distance_m"] if v["distance_m"] is not None else 999999, v["name"]),
    )


def _to_evidence(venues: list[dict[str, Any]], limit: int = 4) -> list[dict[str, Any]]:
    return [
        {
            "name": v["name"],
            "kind": SUBKIND_LABELS.get(v.get("subkind")) or v.get("kind") or "Mekân",
            "type": v.get("type"),
            "distance_m": v.get("distance_m"),
            "address": v.get("address"),
            "url": v.get("url"),
        }
        for v in _sort_by_distance(venues)[:limit]
    ]


def _fmt_tl(amount: float | int) -> str:
    return f"{int(round(amount)):,}".replace(",", ".") + " TL"


def _fmt_dist(dist_m: int | None) -> str:
    if dist_m is None:
        return "çevrede"
    if dist_m < 1000:
        return f"{dist_m} m"
    return f"{dist_m / 1000:.1f} km".replace(".", ",")


def _fmt_impact(delta: int) -> str:
    if delta > 0:
        return f"+{delta} puan"
    if delta < 0:
        return f"{delta} puan"
    return "0 puan"


def _nearest_dist(venues: list[dict[str, Any]]) -> int | None:
    if not venues:
        return None
    ordered = _sort_by_distance(venues)
    return ordered[0]["distance_m"]


def _check_row(label: str, venues: list[dict[str, Any]], *, missing_text: str = "Kayıt bulunamadı") -> dict[str, Any]:
    ordered = _sort_by_distance(venues)
    if not ordered:
        return {"label": label, "found": False, "detail": missing_text}
    top = ordered[0]
    count_prefix = f"{len(ordered)} kayıt · " if len(ordered) > 1 else ""
    return {
        "label": label,
        "found": True,
        "detail": f"{count_prefix}{top['name']} ({_fmt_dist(top['distance_m'])})",
    }


def _make_card(
    *,
    card_id: str,
    title: str,
    status: str,
    score: int | None,
    point_impact: int,
    summary: str,
    checks: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
    note: str | None = None,
) -> dict[str, Any]:
    return {
        "id": card_id,
        "title": title,
        "status": status,
        "score": score,
        "point_impact": point_impact,
        "point_impact_label": _fmt_impact(point_impact),
        "summary": summary,
        "checks": checks,
        "evidence": evidence,
        "note": note,
    }


def _resolve_personal_rent(
    profile: PersonalProfile,
    base_rent_score: int | None,
    briefing: dict[str, Any],
    calculation: dict[str, Any],
) -> tuple[int | None, dict[str, Any]]:
    """Evaluate rent strictly against the user's own budget & sensitivity."""
    room_type = profile.housing.room_type
    budget = profile.housing.monthly_budget_tl
    sensitivity = profile.housing.budget_sensitivity
    rent_types = briefing.get("rent_types") or []

    ref_rent = None
    ref_room_label = room_type if room_type != "any" else "1+1"

    if room_type != "any":
        matched = next((g for g in rent_types if g.get("rooms") == room_type and g.get("median")), None)
        if matched:
            ref_rent = float(matched["median"])
        elif calculation.get("monthly_rent"):
            factor = rule_scoring.ROOM_FACTORS.get(room_type, 1.0)
            ref_rent = round(float(calculation["monthly_rent"]) / factor)
            ref_room_label = f"{room_type} (tahmini)"
    else:
        primary = next(
            (g for g in sorted(rent_types, key=lambda g: g.get("sample_count", 0), reverse=True) if g.get("median")),
            None,
        )
        if primary:
            ref_rent = float(primary["median"])
            ref_room_label = primary.get("rooms") or "1+1"
        elif calculation.get("monthly_rent"):
            ref_rent = float(calculation["monthly_rent"])
            ref_room_label = "1+1 eşdeğeri"

    if budget is not None and ref_rent is not None:
        p_score = _budget_score(ref_rent, float(budget))
        diff = budget - ref_rent
        if diff >= 0:
            explanation = (
                f"{ref_room_label} kira referansı ({_fmt_tl(ref_rent)}) senin {_fmt_tl(budget)} bütçenin "
                f"{_fmt_tl(diff)} altında; kişisel maliyet puanı {p_score}/100."
            )
        else:
            explanation = (
                f"{ref_room_label} kira referansı ({_fmt_tl(ref_rent)}) senin {_fmt_tl(budget)} bütçeni "
                f"{_fmt_tl(abs(diff))} aşıyor; kişisel maliyet puanı {p_score}/100."
            )
        return p_score, {
            "applied_mode": "personal_budget",
            "room_type": ref_room_label,
            "reference_rent_tl": int(round(ref_rent)),
            "monthly_budget_tl": budget,
            "personal_rent_score": p_score,
            "explanation": explanation,
        }

    if sensitivity == "flexible_quality":
        neutral_score = max(base_rent_score, 78) if base_rent_score is not None else None
        explanation = (
            "Bütçen esnek olduğu için yüksek kira düzeyi puandan düşülmedi; "
            "maliyet ağırlığı minimuma çekilip yaşam kalitesi ve çevre faktörleri öne alındı."
        )
        if ref_rent is not None:
            explanation = f"{ref_room_label} kira referansı {_fmt_tl(ref_rent)}. " + explanation
        return neutral_score, {
            "applied_mode": "flexible_quality",
            "room_type": ref_room_label,
            "reference_rent_tl": int(round(ref_rent)) if ref_rent is not None else None,
            "monthly_budget_tl": budget,
            "personal_rent_score": neutral_score,
            "explanation": explanation,
        }

    explanation = (
        f"Kişisel kira tavanı girilmediği için standart mahalle maliyet göstergesi ({base_rent_score}/100) kullanıldı."
        if base_rent_score is not None
        else "Bu mahalle için karşılaştırılabilir kira kaydı sınırlı."
    )
    return base_rent_score, {
        "applied_mode": "standard_reference",
        "room_type": ref_room_label,
        "reference_rent_tl": int(round(ref_rent)) if ref_rent is not None else None,
        "monthly_budget_tl": budget,
        "personal_rent_score": base_rent_score,
        "explanation": explanation,
    }


def _build_criteria_cards(
    profile: PersonalProfile,
    venues: list[dict[str, Any]],
    routes: list[dict[str, Any]],
    category_scores: dict[str, int | None],
    air_quality: dict[str, Any],
    rent_context: dict[str, Any],
) -> list[dict[str, Any]]:
    cards: list[dict[str, Any]] = []

    # 1. Pets: Dog (strict split: Park/Dog Park + Veterinary)
    if "dog" in profile.pets:
        parks = _sort_by_distance([v for v in venues if v["type"] in {"dog_park", "park"}])
        vets = _sort_by_distance([v for v in venues if v["type"] == "veterinary"])
        petshops = _sort_by_distance([v for v in venues if v["type"] == "pet"])
        checks = [
            _check_row("Park / Köpek alanı", parks),
            _check_row("Veteriner kliniği", vets),
        ]
        if petshops:
            checks.append(_check_row("Petshop", petshops))

        if parks and vets:
            close_both = (_nearest_dist(parks) or 900) <= 600 and (_nearest_dist(vets) or 900) <= 750
            impact = 6 if close_both else 4
            score = 92 if close_both else 82
            status = "strong"
            summary = f"Hem yürüyüş/park alanı ({parks[0]['name']}) hem veteriner kliniği ({vets[0]['name']}) yürüme mesafesinde."
            ev = _to_evidence(vets[:2] + parks[:2] + petshops[:1], limit=4)
            note = None
        elif parks and not vets:
            impact = -2
            score = 52
            status = "moderate"
            summary = f"Yakında park var ({parks[0]['name']}) ama 1.5 km harita kayıtlarında veteriner kliniği bulunamadı."
            ev = _to_evidence(parks[:2] + petshops[:2], limit=4)
            note = "Haritada işlenmemiş veteriner klinikleri olabilir; taşınmadan önce en yakın veterineri yerinde teyit et."
        elif vets and not parks:
            impact = -2
            score = 54
            status = "moderate"
            summary = f"Veteriner kliniği var ({vets[0]['name']}) ancak yakında işaretli park veya köpek parkı görülmedi."
            ev = _to_evidence(vets[:2] + petshops[:2], limit=4)
            note = "Günlük yürüyüş parkurunu sokak bazında yerinde kontrol et."
        elif petshops:
            impact = -2
            score = 44
            status = "weak"
            summary = f"Yalnız petshop kaydı var ({petshops[0]['name']}); yakın park ve veteriner kaydı görülmedi."
            ev = _to_evidence(petshops, limit=4)
            note = "Park ve veteriner erişimini harita dışında da kontrol et."
        else:
            impact = 0
            score = None
            status = "no_data"
            summary = "1.5 km harita kayıtlarında park, köpek parkı veya veteriner kaydı görülmedi."
            ev = []
            note = "Eksik harita kaydı puanı düşürmez; çevredeki yeşil alan ve veterinerleri yerinde teyit et."

        cards.append(_make_card(
            card_id="pet_dog",
            title="Köpek Dostu Yaşam",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=ev,
            note=note,
        ))

    # 2. Pets: Cat (when dog not selected)
    if "cat" in profile.pets and "dog" not in profile.pets:
        vets = _sort_by_distance([v for v in venues if v["type"] == "veterinary"])
        petshops = _sort_by_distance([v for v in venues if v["type"] == "pet"])
        checks = [
            _check_row("Veteriner kliniği", vets),
            _check_row("Petshop", petshops),
        ]
        if vets:
            close_vet = (_nearest_dist(vets) or 900) <= 750
            impact = 4 if (close_vet or petshops) else 3
            score = 88 if (close_vet or petshops) else 76
            status = "strong"
            summary = f"Yakında veteriner kliniği bulundu ({vets[0]['name']} · {_fmt_dist(vets[0]['distance_m'])})."
            ev = _to_evidence(vets[:3] + petshops[:1], limit=4)
            note = None
        elif petshops:
            impact = -1
            score = 50
            status = "moderate"
            summary = f"Petshop kaydı var ({petshops[0]['name']}) ancak haritada veteriner kliniği görünmüyor."
            ev = _to_evidence(petshops, limit=4)
            note = "En yakın veteriner kliniğini yerinde kontrol et."
        else:
            impact = 0
            score = None
            status = "no_data"
            summary = "1.5 km harita kayıtlarında veteriner veya petshop kaydı görülmedi."
            ev = []
            note = "Eksik harita kaydı puanı düşürmez; yakındaki klinikleri yerinde kontrol et."
        cards.append(_make_card(
            card_id="pet_cat",
            title="Kedi Bakımı & Veteriner",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=ev,
            note=note,
        ))

    # 3. Family & Education by child age brackets
    if profile.household == "family_with_kids":
        ages = profile.child_ages or ["primary_middle"]

        if "preschool" in ages:
            preschools = _sort_by_distance([v for v in venues if v.get("subkind") == "preschool"])
            playgrounds = _sort_by_distance([v for v in venues if v["type"] in {"playground", "park"}])
            checks = [
                _check_row("Kreş / Anaokulu", preschools),
                _check_row("Oyun alanı / Park", playgrounds),
            ]
            if preschools and playgrounds:
                impact = 5 if (_nearest_dist(preschools) or 900) <= 700 else 4
                score = 90 if impact == 5 else 82
                status = "strong"
                summary = f"Kreş/anaokulu ({preschools[0]['name']}) ve oyun alanı/park ({playgrounds[0]['name']}) birlikte mevcut."
                ev = _to_evidence(preschools[:2] + playgrounds[:2], limit=4)
            elif preschools:
                impact = 2
                score = 72
                status = "moderate"
                summary = f"Kreş/anaokulu kaydı var ({preschools[0]['name']}); haritada yakın oyun parkı kaydı görülmedi."
                ev = _to_evidence(preschools, limit=4)
            elif playgrounds:
                impact = -2
                score = 46
                status = "weak"
                summary = f"Yakında park var ({playgrounds[0]['name']}) ancak haritada kreş veya anaokulu kaydı bulunamadı."
                ev = _to_evidence(playgrounds, limit=4)
            else:
                impact = 0
                score = None
                status = "no_data"
                summary = "1.5 km harita kayıtlarında kreş, anaokulu veya oyun parkı görülmedi."
                ev = []
            cards.append(_make_card(
                card_id="edu_preschool",
                title="Okul Öncesi (0–5 Yaş)",
                status=status,
                score=score,
                point_impact=impact,
                summary=summary,
                checks=checks,
                evidence=ev,
                note="Yalnız kurum yakınlığını gösterir; eğitim kalitesi ve kontenjan yerinde teyit edilmelidir.",
            ))

        if "primary_middle" in ages:
            exact = _sort_by_distance([v for v in venues if v.get("subkind") in {"primary", "middle"}])
            general = _sort_by_distance([v for v in venues if v.get("subkind") == "general_school"])
            parks = _sort_by_distance([v for v in venues if v["type"] in {"park", "playground"}])
            checks = [
                _check_row("İlkokul / Ortaokul", exact if exact else general),
                _check_row("Park / Oyun alanı", parks),
            ]
            if exact:
                impact = 5 if (_nearest_dist(exact) or 900) <= 650 else 4
                score = 90 if impact == 5 else 80
                status = "strong"
                summary = f"{len(exact)} ilkokul/ortaokul kaydı bulundu (en yakın: {exact[0]['name']} · {_fmt_dist(exact[0]['distance_m'])})."
                ev = _to_evidence(exact[:3] + parks[:1], limit=4)
            elif general:
                impact = 2
                score = 70
                status = "moderate"
                summary = f"Kademesi isminde yazmayan {len(general)} okul/kolej kaydı bulundu ({general[0]['name']})."
                ev = _to_evidence(general[:3] + parks[:1], limit=4)
            else:
                impact = 0
                score = None
                status = "no_data"
                summary = "1.5 km harita kayıtlarında ilkokul veya ortaokul kaydı görülmedi."
                ev = []
            cards.append(_make_card(
                card_id="edu_primary_middle",
                title="İlkokul & Ortaokul (6–14 Yaş)",
                status=status,
                score=score,
                point_impact=impact,
                summary=summary,
                checks=checks,
                evidence=ev,
                note="Okul varlığı ve mesafe kaydıdır; akademik başarı sıralaması içermez.",
            ))

        if "high_school" in ages:
            highs = _sort_by_distance([v for v in venues if v.get("subkind") == "high"])
            general = _sort_by_distance([v for v in venues if v.get("subkind") == "general_school"])
            libs = _sort_by_distance([v for v in venues if v["type"] == "library"])
            tr_score = category_scores.get("transportation")
            checks = [
                _check_row("Lise", highs if highs else general),
                {
                    "label": "Toplu taşıma bağlantısı",
                    "found": bool(routes),
                    "detail": f"{len(routes)} doğrulanmış hat" if routes else "Hat kaydı bulunamadı",
                },
                _check_row("Kütüphane", libs),
            ]
            if highs and routes:
                impact = 5 if (tr_score or 0) >= 60 else 3
                score = 88 if impact == 5 else 76
                status = "strong"
                summary = f"Yakında lise ({highs[0]['name']}) ve {len(routes)} toplu taşıma hattı mevcut."
            elif highs:
                impact = 2
                score = 72
                status = "moderate"
                summary = f"Yakında lise kaydı var ({highs[0]['name']}) ancak toplu taşıma kayıtları sınırlı."
            elif general and routes:
                impact = 2
                score = 68
                status = "moderate"
                summary = f"Genel okul/kolej kaydı ({general[0]['name']}) ve {len(routes)} ulaşım hattı bulunuyor."
            elif routes and (tr_score or 0) >= 65:
                impact = 0
                score = 58
                status = "moderate"
                summary = f"Haritada lise kaydı görülmedi ama {len(routes)} toplu taşıma hattı ile diğer semtlere erişim var."
            elif routes:
                impact = -2
                score = 44
                status = "weak"
                summary = "Haritada yakın lise görülmedi ve toplu taşıma bağlantısı zayıf."
            else:
                impact = 0
                score = None
                status = "no_data"
                summary = "Yakın lise veya doğrulanmış ulaşım hattı kaydı bulunamadı."
            cards.append(_make_card(
                card_id="edu_high_school",
                title="Lise & Genç Erişimi (15–18 Yaş)",
                status=status,
                score=score,
                point_impact=impact,
                summary=summary,
                checks=checks,
                evidence=_to_evidence(highs[:2] + general[:1] + libs[:2], limit=4),
                note="Lise çağında yakın okul, toplu taşıma ve kütüphane birlikte değerlendirildi.",
            ))

    # 4. Commute: Remote / Hybrid
    if profile.commute_mode == "remote_hybrid":
        dedicated = _sort_by_distance([v for v in venues if v["type"] in {"coworking_space", "library"}])
        cafes = _sort_by_distance([v for v in venues if v["type"] == "cafe"])
        checks = [
            _check_row("Kütüphane / Ortak çalışma", dedicated),
            _check_row("Çalışılabilir kafe", cafes),
        ]
        if dedicated and cafes:
            impact, score, status = 4, 92, "strong"
            summary = f"{len(dedicated)} kütüphane/coworking ve {len(cafes)} kafe kaydı ile ev dışı çalışma seçenekleri güçlü."
        elif len(cafes) >= 4:
            impact, score, status = 3, 82, "strong"
            summary = f"Yakında {len(cafes)} kafe var (en yakın: {cafes[0]['name']}); ayrı kütüphane/coworking kaydı görülmedi."
        elif cafes or dedicated:
            impact, score, status = 1, 64, "moderate"
            summary = f"Ev dışı çalışma için sınırlı sayıda ({len(cafes) + len(dedicated)}) mekân kaydı bulundu."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "Harita kayıtlarında yakın kafe, kütüphane veya ortak çalışma alanı görülmedi."
        cards.append(_make_card(
            card_id="commute_remote",
            title="Evden / Hibrit Çalışma",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(dedicated[:2] + cafes[:3], limit=4),
            note="Toplu taşıma ağırlığı azaltılıp günlük mahalle yaşamı öne alındı.",
        ))

    # 5. Commute: Private Car
    if profile.commute_mode == "private_car":
        parkings = _sort_by_distance([v for v in venues if v["type"] == "parking"])
        chargers = _sort_by_distance([v for v in venues if v["type"] == "charging_station"])
        checks = [
            _check_row("Otopark", parkings),
            _check_row("EV Şarj istasyonu", chargers),
        ]
        if parkings and chargers:
            impact, score, status = 4, 90, "strong"
            summary = f"{len(parkings)} otopark ve {len(chargers)} EV şarj noktası haritada kayıtlı."
        elif parkings:
            impact, score, status = 3, 78, "strong"
            summary = f"Yakında {len(parkings)} otopark kaydı bulundu ({parkings[0]['name']}); EV şarj kaydı görülmedi."
        elif chargers:
            impact, score, status = 1, 60, "moderate"
            summary = f"EV şarj istasyonu kaydı var ({chargers[0]['name']}) ancak işaretli otopark görülmedi."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "1.5 km harita kayıtlarında işaretli otopark veya EV şarj istasyonu görülmedi."
        cards.append(_make_card(
            card_id="commute_car",
            title="Özel Araç & Park Altyapısı",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(parkings[:2] + chargers[:2], limit=4),
            note="Bina içi otopark imkânını ilan özelinde ayrıca kontrol et.",
        ))

    # 6. Atmosphere & Quality Segment
    if profile.atmosphere == "quiet":
        nightlife = _sort_by_distance([
            v for v in venues
            if v["type"] in {"bar", "pub", "nightclub", "live_music"}
            and (v["distance_m"] is None or v["distance_m"] <= 700)
        ])
        checks = [
            {
                "label": "Gece sakinliği (700 m)",
                "found": len(nightlife) == 0,
                "status_label": "Sakin" if len(nightlife) == 0 else "Yoğun",
                "detail": "Bar/gece kulübü kaydı yok" if len(nightlife) == 0 else f"{len(nightlife)} gece mekânı",
            }
        ]
        if len(nightlife) == 0:
            impact, score, status = 4, 90, "strong"
            summary = "700 m çevrede bar veya gece kulübü kaydı görülmedi; sakinlik tercihinle uyumlu."
        elif len(nightlife) <= 2:
            impact, score, status = -1, 62, "moderate"
            summary = f"700 m çevrede {len(nightlife)} gece mekânı var; sokak bazında akşam gürültüsünü kontrol et."
        else:
            impact, score, status = -6, 32, "warning"
            summary = f"700 m çevrede {len(nightlife)} bar/gece mekânı yoğunluğu var; sessizlik önceliğinle çakışıyor."
        cards.append(_make_card(
            card_id="atmosphere_quiet",
            title="Sakinlik & Gece Gürültüsü",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(nightlife, limit=4),
            note="Gece mekânı yoğunluğu sakinlik arayan kullanıcı için doğrudan eksi etki oluşturur.",
        ))
    elif profile.atmosphere == "lively":
        dining = _sort_by_distance([v for v in venues if v["type"] in {"cafe", "restaurant"}])
        evening = _sort_by_distance([v for v in venues if v["type"] in {"bar", "pub", "live_music", "cinema", "theatre", "arts_centre"}])
        checks = [
            _check_row("Kafe & Restoran", dining),
            _check_row("Akşam & Kültür mekânı", evening),
        ]
        total_social = len(dining) + len(evening)
        if len(dining) >= 4 and len(evening) >= 2:
            impact, score, status = 5, 92, "strong"
            summary = f"{len(dining)} kafe/restoran ve {len(evening)} akşam/kültür mekânı ile canlı sosyal ortam."
        elif total_social >= 4:
            impact, score, status = 2, 74, "moderate"
            summary = f"Çevrede {total_social} sosyal mekân kaydı bulunuyor."
        elif total_social > 0:
            impact, score, status = -2, 46, "weak"
            summary = f"Haritada yalnızca {total_social} sosyal mekân görülüyor; hareketli ortam beklentisi için sınırlı kalabilir."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "Harita kayıtlarında sosyal mekân verisi görülmedi."
        cards.append(_make_card(
            card_id="atmosphere_lively",
            title="Canlı Sosyal Yaşam",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(evening[:2] + dining[:2], limit=4),
        ))
    elif profile.atmosphere == "upscale":
        culture_sport = _sort_by_distance([
            v for v in venues
            if v["type"] in {"arts_centre", "theatre", "cinema", "library", "sports_centre", "fitness_centre", "swimming_pool"}
        ])
        dining_park = _sort_by_distance([v for v in venues if v["type"] in {"cafe", "restaurant", "park"}])
        safety_s = category_scores.get("safety_news")
        aq_avg = air_quality.get("eaqi_avg") if isinstance(air_quality, dict) else None
        env_ok = (safety_s is None or safety_s >= 65) and (aq_avg is None or aq_avg <= 40)
        checks = [
            _check_row("Kültür, Sanat & Spor", culture_sport),
            _check_row("Kafe, Restoran & Park", dining_park),
            {
                "label": "Güvenlik & Hava dengesi",
                "found": env_ok,
                "status_label": "Dengeli" if env_ok else "Sınırlı",
                "detail": (
                    f"Gündem {safety_s}/100" if safety_s is not None else "Gündem verisi yok"
                ) + (f" · EAQI {aq_avg:.0f}" if isinstance(aq_avg, (int, float)) else ""),
            },
        ]
        if culture_sport and len(dining_park) >= 4 and env_ok:
            impact, score, status = 5, 90, "strong"
            summary = f"{len(culture_sport)} kültür/spor ve {len(dining_park)} kafe/park noktası ile nitelikli çevre ekosistemi güçlü."
        elif culture_sport or len(dining_park) >= 4:
            impact, score, status = 2, 72, "moderate"
            summary = f"Çevrede {len(culture_sport) + len(dining_park)} sosyal ve kültürel nokta bulundu."
        elif dining_park:
            impact, score, status = -2, 48, "weak"
            summary = "Kültür, sanat ve spor tesisi çeşitliliği üst segment çevre beklentisi için sınırlı görünüyor."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "Nitelikli çevre çeşitliliğini ölçecek yeterli harita kaydı görülmedi."
        cards.append(_make_card(
            card_id="atmosphere_upscale",
            title="Nitelikli Çevre & Yaşam Segmenti",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(culture_sport[:2] + dining_park[:2], limit=4),
            note="Kültür-sanat, spor, yeşil alan, güvenlik ve hava kalitesi birlikte ölçülür; yüksek kira ceza sayılmaz.",
        ))

    # 7. Special priorities
    if "healthcare_elderly" in profile.priorities:
        clinics = _sort_by_distance([v for v in venues if v["type"] in {"hospital", "clinic", "doctors"}])
        pharmacies = _sort_by_distance([v for v in venues if v["type"] == "pharmacy"])
        checks = [
            _check_row("Hastane / Klinik / ASM", clinics),
            _check_row("Eczane", pharmacies),
        ]
        if clinics and pharmacies:
            impact, score, status = 5, 92, "strong"
            summary = f"Hem sağlık kuruluşu ({clinics[0]['name']}) hem eczane ({pharmacies[0]['name']}) yürüme mesafesinde."
        elif clinics:
            impact, score, status = 2, 74, "moderate"
            summary = f"Sağlık kuruluşu kaydı var ({clinics[0]['name']}); haritada eczane kaydı görülmedi."
        elif pharmacies:
            impact, score, status = 1, 60, "moderate"
            summary = f"{len(pharmacies)} eczane bulundu ancak haritada hastane veya aile sağlığı merkezi kaydı görülmedi."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "1.5 km harita kayıtlarında hastane, ASM veya eczane görülmedi."
        cards.append(_make_card(
            card_id="priority_health",
            title="Sağlık & Eczane Erişimi",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(clinics[:2] + pharmacies[:2], limit=4),
            note="Hava kalitesi hassasiyeti bu profilde artırılmış ağırlıkla uygulanır.",
        ))

    if "sports_outdoors" in profile.priorities:
        facilities = _sort_by_distance([
            v for v in venues
            if v["type"] in {"fitness_centre", "sports_centre", "swimming_pool", "pitch"}
        ])
        parks = _sort_by_distance([v for v in venues if v["type"] == "park"])
        checks = [
            _check_row("Spor salonu / Tesisi", facilities),
            _check_row("Park / Açık hava", parks),
        ]
        if facilities and parks:
            impact, score, status = 5, 92, "strong"
            summary = f"{len(facilities)} spor tesisi ({facilities[0]['name']}) ve {len(parks)} park alanı birlikte mevcut."
        elif facilities:
            impact, score, status = 3, 78, "strong"
            summary = f"{len(facilities)} spor salonu/tesisi bulundu ({facilities[0]['name']}); yakın park kaydı görülmedi."
        elif parks:
            impact, score, status = 1, 58, "moderate"
            summary = f"Açık hava için park var ({parks[0]['name']}) ancak haritada spor salonu veya kapalı tesis kaydı bulunamadı."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "1.5 km harita kayıtlarında spor salonu, tesis veya park görülmedi."
        cards.append(_make_card(
            card_id="priority_sports",
            title="Spor & Açık Hava",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(facilities[:2] + parks[:2], limit=4),
        ))

    if "walkable_daily" in profile.priorities:
        markets = _sort_by_distance([v for v in venues if v["type"] in {"supermarket", "convenience", "marketplace"}])
        basics = _sort_by_distance([v for v in venues if v["type"] in {"bakery", "pharmacy"}])
        checks = [
            _check_row("Market / Pazar", markets),
            _check_row("Fırın / Eczane", basics),
        ]
        if len(markets) >= 2 and basics:
            impact, score, status = 4, 90, "strong"
            summary = f"{len(markets)} market/pazar ve {len(basics)} fırın/eczane ile günlük ihtiyaçlar yürüme mesafesinde."
        elif markets or basics:
            impact, score, status = 1, 66, "moderate"
            summary = f"Günlük ihtiyaçlar için {len(markets) + len(basics)} kayıt bulundu."
        else:
            impact, score, status = 0, None, "no_data"
            summary = "Harita kayıtlarında yürüme mesafesinde market, fırın veya eczane görülmedi."
        cards.append(_make_card(
            card_id="priority_walkable",
            title="Günlük İhtiyaç & Yürünebilirlik",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=_to_evidence(markets[:2] + basics[:2], limit=4),
        ))

    # 8. Daily destination route match
    if profile.daily_destination:
        dest_raw = profile.daily_destination
        dest_norm = normalize(dest_raw)
        tokens = [t for t in dest_norm.split() if len(t) >= 3]
        matched_routes = []
        for rt in routes:
            haystack = normalize(f"{rt.get('code') or ''} {rt.get('route') or ''} {rt.get('local_evidence') or ''}")
            if dest_norm in haystack or (tokens and all(t in haystack for t in tokens)):
                matched_routes.append(rt)
        if matched_routes:
            impact, score, status = 5, 92, "strong"
            codes = ", ".join((r.get("code") or r.get("route") or "Hat")[:24] for r in matched_routes[:4])
            summary = f"“{dest_raw}” hedefinle eşleşen {len(matched_routes)} doğrulanmış hat bulundu: {codes}."
            checks = [{"label": f"“{dest_raw}” doğrudan hat", "found": True, "detail": codes}]
            ev = [
                {
                    "name": f"{r.get('code') + ' · ' if r.get('code') else ''}{r.get('route') or 'Hat'}",
                    "kind": "Toplu taşıma hattı",
                    "type": "transit_route",
                    "distance_m": None,
                    "address": None,
                    "url": (r.get("sources") or [{}])[0].get("url"),
                }
                for r in matched_routes[:4]
            ]
            note = "Güzergâh eşleşmesi hat metinlerine dayanır; durak mesafesi ve sefer sıklığını kontrol et."
        elif routes:
            impact, score, status = -4, 38, "weak"
            summary = f"Kayıtlı {len(routes)} hatta “{dest_raw}” doğrudan geçmiyor; aktarma gerekebilir."
            checks = [{"label": f"“{dest_raw}” doğrudan hat", "found": False, "detail": "Kayıtlı hatlarda geçmiyor"}]
            ev = []
            note = "Farklı bir ilçe/durak adıyla (ör. 'Merkez', 'Kampüs', 'Otogar') da kontrol edebilirsin."
        else:
            impact, score, status = 0, None, "no_data"
            summary = f"Bu mahalle için kayıtlı hat verisi olmadığından “{dest_raw}” bağlantısı doğrulanamadı."
            checks = [{"label": f"“{dest_raw}” doğrudan hat", "found": False, "detail": "Hat verisi yok"}]
            ev = []
            note = None
        cards.append(_make_card(
            card_id="daily_destination",
            title=f"Hedef Hattı · {dest_raw}",
            status=status,
            score=score,
            point_impact=impact,
            summary=summary,
            checks=checks,
            evidence=ev,
            note=note,
        ))

    return cards


def _build_warnings(
    profile: PersonalProfile,
    venues: list[dict[str, Any]],
    category_scores: dict[str, int | None],
    air_quality: dict[str, Any],
    rent_context: dict[str, Any],
) -> list[dict[str, Any]]:
    warnings: list[dict[str, Any]] = []
    dealbreakers = set(profile.dealbreakers)

    if "over_budget" in dealbreakers:
        budget = profile.housing.monthly_budget_tl
        ref_rent = rent_context.get("reference_rent_tl")
        if budget and ref_rent and ref_rent > budget * 1.15:
            over_pct = int(round((ref_rent - budget) * 100.0 / budget))
            warnings.append({
                "id": "over_budget",
                "title": "Bütçe sınırı aşımı",
                "severity": "high",
                "message": (
                    f"{rent_context['room_type']} kira referansı ({_fmt_tl(ref_rent)}), "
                    f"{_fmt_tl(budget)} tavanını yaklaşık %{over_pct} aşıyor."
                ),
            })

    if "high_earthquake_risk" in dealbreakers:
        eq_score = category_scores.get("earthquake_hazard")
        if eq_score is not None and eq_score < 45:
            warnings.append({
                "id": "high_earthquake_risk",
                "title": "Yüksek sismik tehlike bölgesi",
                "severity": "high",
                "message": f"Bölgesel deprem göstergesi {eq_score}/100 (yüksek PGA). Bina özelinde yapı denetim ve zemin raporu şart.",
            })

    if "poor_air_quality" in dealbreakers:
        eaqi = air_quality.get("eaqi_avg") if isinstance(air_quality, dict) else None
        if isinstance(eaqi, (int, float)) and eaqi > 50:
            warnings.append({
                "id": "poor_air_quality",
                "title": "Hava kalitesi hassas / kirli",
                "severity": "high",
                "message": f"Son 30 günlük ortalama EAQI {eaqi:.1f} ({air_quality.get('status_label', 'Kirli')}); kırmızı çizginle çakışıyor.",
            })

    if "nightlife_noise" in dealbreakers:
        nightlife = [
            v for v in venues
            if v["type"] in {"bar", "pub", "nightclub", "live_music"}
            and (v["distance_m"] is None or v["distance_m"] <= 600)
        ]
        if len(nightlife) >= 3:
            warnings.append({
                "id": "nightlife_noise",
                "title": "Gece hayatı / gürültü yoğunluğu",
                "severity": "medium",
                "message": f"600 m çevrede {len(nightlife)} bar veya gece mekânı kaydı var; sessiz sokak seçimi kritik.",
            })

    return warnings


def _build_profile_summary(profile: PersonalProfile) -> str:
    parts = [HOUSEHOLD_LABELS[profile.household]]
    if profile.household == "family_with_kids" and profile.child_ages:
        age_map = {"preschool": "0–5 yaş", "primary_middle": "6–14 yaş", "high_school": "15–18 yaş"}
        parts[-1] += " (" + ", ".join(age_map[a] for a in profile.child_ages) + ")"
    pets = [p for p in profile.pets if p != "none"]
    if pets:
        pet_map = {"dog": "Köpek", "cat": "Kedi"}
        parts.append(" + ".join(pet_map[p] for p in pets))
    parts.append(COMMUTE_LABELS[profile.commute_mode])
    if profile.housing.monthly_budget_tl:
        room = f"{profile.housing.room_type} · " if profile.housing.room_type != "any" else ""
        parts.append(f"{room}{_fmt_tl(profile.housing.monthly_budget_tl)}")
    else:
        parts.append(BUDGET_LABELS[profile.housing.budget_sensitivity])
    if profile.atmosphere != "balanced":
        parts.append(ATMOSPHERE_LABELS[profile.atmosphere])
    return " · ".join(parts)


def _build_verdict_summary(
    place_name: str,
    overall: int | None,
    delta: int | None,
    criteria_delta: int,
    cards: list[dict[str, Any]],
    warnings: list[dict[str, Any]],
    rent_context: dict[str, Any],
) -> str:
    if overall is None:
        return f"{place_name} için kişisel puan hesaplamaya yetecek kadar temel kategori verisi henüz bulunmuyor."
    lead = f"{place_name}, belirlediğin profilde {overall}/100 uyum aldı"
    if delta is not None and abs(delta) >= 2:
        direction = f"genel puandan +{delta} puan daha yüksek" if delta > 0 else f"genel puandan {delta} puan daha düşük"
        lead += f" ({direction})."
    else:
        lead += " (genel puanla yakın)."

    positives = [c for c in cards if c["point_impact"] > 0]
    negatives = [c for c in cards if c["point_impact"] < 0]
    extras: list[str] = []
    if positives:
        extras.append(
            "Artı getirenler: " + ", ".join(f"{c['title']} ({c['point_impact_label']})" for c in positives[:2]) + "."
        )
    if negatives:
        extras.append(
            "Puan kıranlar: " + ", ".join(f"{c['title']} ({c['point_impact_label']})" for c in negatives[:2]) + "."
        )
    elif warnings:
        extras.append("Dikkat: " + warnings[0]["title"] + ".")
    elif rent_context.get("applied_mode") in {"personal_budget", "flexible_quality"} and criteria_delta == 0:
        extras.append(rent_context["explanation"])
    return " ".join([lead, *extras[:2]])


def evaluate_personalized_report(
    report: dict[str, Any],
    profile: PersonalProfile,
    *,
    poi_backfilled: bool = False,
) -> dict[str, Any]:
    """Compute the full transparent M5 personalized assessment with explicit per-criterion point impacts."""
    assessment = report.get("assessment") or {}
    briefing = assessment.get("briefing") or {}
    calculation = assessment.get("calculation") or {}

    base_scores: dict[str, int | None] = {
        row["category"]: row.get("score")
        for row in assessment.get("categories") or []
        if row.get("category") in CATEGORY_ORDER
    }
    for key in CATEGORY_ORDER:
        base_scores.setdefault(key, None)

    weights = compute_dynamic_weights(profile)
    effective_rent_score, rent_context = _resolve_personal_rent(
        profile, base_scores.get("rent_cost"), briefing, calculation
    )
    effective_scores = {**base_scores, "rent_cost": effective_rent_score}

    available = [k for k in CATEGORY_ORDER if effective_scores.get(k) is not None]
    base_weighted = None
    if len(available) >= 2:
        denom = sum(weights[k] for k in available)
        if denom > 0:
            base_weighted = rule_scoring.rounded(
                sum(effective_scores[k] * weights[k] for k in available) / denom
            )

    venues = _collect_venues(report)
    routes = briefing.get("routes") or (report.get("research_record") or {}).get("routes") or []
    air_quality = (
        briefing.get("air_quality")
        or report.get("air_quality")
        or (report.get("research_record") or {}).get("air_quality")
        or {}
    )

    cards = _build_criteria_cards(profile, venues, routes, effective_scores, air_quality, rent_context)
    warnings = _build_warnings(profile, venues, effective_scores, air_quality, rent_context)

    scored_cards = [c["score"] for c in cards if c.get("score") is not None]
    criteria_avg = rule_scoring.rounded(sum(scored_cards) / len(scored_cards)) if scored_cards else None

    raw_criteria_delta = sum(c["point_impact"] for c in cards)
    criteria_total_delta = max(-MAX_TOTAL_CRITERIA_DELTA, min(MAX_TOTAL_CRITERIA_DELTA, raw_criteria_delta))

    if base_weighted is not None:
        combined_base = rule_scoring.rounded(base_weighted + criteria_total_delta)
    else:
        combined_base = None

    aq_impact = None
    final_score = combined_base
    aq_mod = rule_scoring.air_quality_modifier(air_quality)
    if aq_mod is not None and combined_base is not None:
        high_aq_sensitivity = (
            "air_quality" in profile.priorities
            or "healthcare_elderly" in profile.priorities
            or (profile.household == "family_with_kids" and "preschool" in profile.child_ages)
        )
        pct = aq_mod["percentages"]["families" if high_aq_sensitivity else "general"]
        final_score, delta_aq = rule_scoring.apply_percentage_modifier(combined_base, pct)
        pct_label = f"+%{pct:g}" if pct > 0 else (f"-%{abs(pct):g}" if pct < 0 else "%0")
        aq_impact = {
            "eaqi_avg": aq_mod["eaqi_avg"],
            "status_level": aq_mod["level"],
            "status_label": aq_mod["label"],
            "high_sensitivity": high_aq_sensitivity,
            "pct": pct,
            "pct_label": pct_label,
            "base": combined_base,
            "delta": delta_aq,
            "final": final_score,
        }

    general_score = assessment.get("overall_score")
    delta_vs_general = (
        final_score - general_score
        if final_score is not None and general_score is not None
        else None
    )
    place = report.get("place") or {}

    return {
        "place": {
            "id": place.get("id"),
            "name": place.get("name"),
            "district": place.get("district"),
            "city": place.get("city"),
        },
        "profile_label": profile.label or "Kişisel Profil",
        "profile_summary": _build_profile_summary(profile),
        "overall_score": final_score,
        "general_score": general_score,
        "delta_vs_general": delta_vs_general,
        "base_weighted_score": base_weighted,
        "criteria_average_score": criteria_avg,
        "criteria_total_delta": criteria_total_delta,
        "criteria_total_delta_label": _fmt_impact(criteria_total_delta),
        "weights": weights,
        "base_weights": {k: int(BASE_WEIGHTS[k]) for k in CATEGORY_ORDER},
        "effective_category_scores": effective_scores,
        "rent_context": rent_context,
        "air_quality_impact": aq_impact,
        "warnings": warnings,
        "criteria_cards": cards,
        "scored_criteria_count": len(scored_cards),
        "total_criteria_count": len(cards),
        "verdict_summary": _build_verdict_summary(
            place.get("name") or "Mahalle",
            final_score,
            delta_vs_general,
            criteria_total_delta,
            cards,
            warnings,
            rent_context,
        ),
        "poi_backfilled": poi_backfilled,
        "scoring_version": PERSONAL_SCORING_VERSION,
    }
