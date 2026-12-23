"""Port of the existing categoryEvaluation.mjs project rubric; no LLM scores."""
from datetime import date
from functools import lru_cache
import json
import math
from pathlib import Path
import re
from statistics import median
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[3] / "data/scoring_research"
VERSION = "rules-v2"
REPORT_VERSION = 3
GROUPS = [set(v.split()) for v in [
    "restaurant fast_food",
    "bar pub nightclub live_music",
    "cafe",
    "supermarket convenience marketplace bakery pharmacy school clinic doctors",
    "park playground camp_site sports_centre fitness_centre",
    "community_centre arts_centre cinema theatre library",
]]
OFFICIAL_HOSTS = {
    "ulasim.muttas.com.tr", "eshot.gov.tr", "iett.istanbul", "iett.istanbul.tr",
    "ego.gov.tr", "metro.istanbul", "izmir.bel.tr", "izdeniz.com.tr",
    "sehirhatlari.istanbul", "ulasim.istanbul", "burulas.com.tr", "bursa.bel.tr",
    "estram.com.tr", "eskisehir.bel.tr", "ulasim.mersin.bel.tr",
}
REFERENCE_RENT_TL = 22000
ROOM_FACTORS = {"1+1": 1.0, "1+0": 1.15, "2+0": 0.90, "2+1": 0.78, "3+1": 0.65, "4+1": 0.55}
VENUE_PATTERNS = [
    ("library", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+[Kk]ütüphane\w*)"),
    ("arts_centre", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+Sanat\s+Merkezi)"),
    ("community_centre", r"((?:\d+\s+)?[A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+(?:Gençlik|Kültür)\s+Merkezi)"),
    ("sports_centre", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+Spor\s+(?:Parkı|Salonu|Kompleksi|Tesisi))"),
    ("park", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+Parkı)"),
    ("cafe", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,3}\s+(?:Kafe|Cafe))\b"),
    ("restaurant", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,3}\s+(?:Restoran|Lokanta\w*))\b"),
    ("pharmacy", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,3}\s+Eczane\w*)\b"),
    ("school", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+(?:İlkokulu|Ortaokulu|Lisesi|Koleji))\b"),
    ("clinic", r"([A-ZÇĞİÖŞÜ][\w’'-]+(?:\s+[A-ZÇĞİÖŞÜ\d][\w’'-]+){0,4}\s+(?:Aile\s+Sağlığı\s+Merkezi|Sağlık\s+Ocağı))\b"),
]


def _parse_price_tl(text):
    match = re.search(r"(\d{1,3}(?:[.,]\d{3})+|\d{4,6})\s*(?:TL|₺|TRY)\b", text, re.I)
    if not match:
        return None
    return int(re.sub(r"[.,]", "", match.group(1)))


def rounded(n):
    return max(0, min(100, math.floor(n + .5)))


def air_quality_modifier(air_quality):
    """Return transparent percentage adjustments based on 30-day average European AQI."""
    if not isinstance(air_quality, dict):
        return None
    raw = air_quality.get("eaqi_avg")
    if not isinstance(raw, (int, float)) or not math.isfinite(raw):
        return None
    eaqi_avg = round(float(raw), 1)
    if eaqi_avg <= 20:
        level, label = "very_good", "Çok iyi"
        pcts = {"general": 3.0, "students": 2.0, "families": 5.0, "professionals": 3.0}
    elif eaqi_avg <= 35:
        level, label = "good", "İyi"
        pcts = {"general": 1.5, "students": 1.0, "families": 2.5, "professionals": 1.5}
    elif eaqi_avg <= 50:
        level, label = "moderate", "Orta"
        pcts = {"general": 0.0, "students": 0.0, "families": 0.0, "professionals": 0.0}
    elif eaqi_avg <= 75:
        level, label = "poor", "Hassas / Kirli"
        pcts = {"general": -4.0, "students": -2.5, "families": -6.0, "professionals": -4.0}
    else:
        level, label = "very_poor", "Çok kirli"
        pcts = {"general": -7.0, "students": -4.0, "families": -10.0, "professionals": -7.0}
    return {
        "eaqi_avg": eaqi_avg,
        "level": level,
        "label": label,
        "percentages": pcts,
    }


def apply_percentage_modifier(base_score, pct):
    """Apply a percentage modifier to a 0-100 base score and return (final_score, delta)."""
    if base_score is None:
        return None, None
    final_score = rounded(base_score * (1.0 + float(pct) / 100.0))
    return final_score, final_score - base_score


def age(value, today):
    try:
        return (date.fromisoformat(today[:10]) - date.fromisoformat(value[:10])).days
    except (ValueError, TypeError):
        return float("inf")


@lru_cache(maxsize=1)
def research_records():
    reports = list(json.loads((ROOT / "reports.json").read_text(encoding="utf-8"))["reports"])
    enriched_path = ROOT / "multicity_enriched.json"
    if enriched_path.exists():
        enriched = json.loads(enriched_path.read_text(encoding="utf-8")).get("reports", [])
        seen_keys = {
            (r.get("city", "").casefold(), r.get("district", "").casefold(), r.get("name", "").casefold())
            for r in reports
        }
        for item in enriched:
            key = (item.get("city", "").casefold(), item.get("district", "").casefold(), item.get("name", "").casefold())
            if key not in seen_keys:
                reports.append(item)
                seen_keys.add(key)
    return reports


def matched_record(place):
    from app.services.place_service import place_id
    return next((r for r in research_records() if place_id(r) == place_id(place)), None)


def record_for(evidence):
    """Prefer the detailed package; never infer monthly rent from an unspecified TL price."""
    attached_aq = (
        evidence.get("air_quality")
        or (evidence.get("research_record") or {}).get("air_quality")
    )
    known = matched_record(evidence["place"])
    if known:
        out = {**known, "news_checked": True, "geography_checked": True}
        if attached_aq or known.get("air_quality"):
            out["air_quality"] = attached_aq or known.get("air_quality")
        return out
    if evidence.get("research_record"):
        rec = evidence["research_record"]
        if evidence.get("origin") == "grounded_research_candidate":
            has_geo = bool(evidence.get("place", {}).get("location") or rec.get("geography_checked"))
            web_extracted = (evidence.get("research_metrics") or {}).get("extracted_count", 0) > 0 or evidence.get("assessment_mode") != "source_summary"
            out = {**rec, "news_checked": True, "geography_checked": has_geo, "social_checked": has_geo or web_extracted}
            if attached_aq and not out.get("air_quality"):
                out["air_quality"] = attached_aq
            return out
        if attached_aq and not rec.get("air_quality"):
            return {**rec, "air_quality": attached_aq}
        return rec
    record = {**evidence["place"], "asOf": evidence["reference_date"],
              "rents": [], "rent_benchmarks": [], "routes": [], "venues": [], "news": [], "transportAlerts": [], "hazard": {},
              "air_quality": attached_aq or {}}
    for category in evidence["categories"]:
        items = [*category.get("items", []), *(category.get("historical_items", []) if category["id"] == "safety_news" else [])]
        for index, item in enumerate(items):
            text = item.get("evidence_quote") or item["text"]
            identity = f"{category['id']}:{index+1}"
            sources = item.get("sources", [])
            posted = item.get("date") or next(iter(re.findall(r"\b20\d\d-\d\d-\d\d\b", text)), None)
            if category["id"] == "rent_cost":
                amt = _parse_price_tl(text)
                room = re.search(r"\b\d\+\d\b", text)
                is_rental = bool(re.search(r"aylık|/\s*ay\b|kiralık|monthly", text, re.I))
                if amt and room and is_rental:
                    record["rents"].append({"id": identity, "amount": amt, "rooms": room[0],
                        "date": posted, "eligible": bool(posted), "lease": "monthly", "sources": sources})
            elif category["id"] == "transportation":
                hosts = {(urlparse(s["url"]).hostname or "").removeprefix("www.") for s in sources}
                if hosts & OFFICIAL_HOSTS:
                    record["routes"].append({"id": identity, "route": text, "localEvidence": text,
                        "officialHeadingVerified": True, "sources": sources})
                else:
                    record["transportAlerts"].append({"summary": text, "date": posted,
                        "sources": sources, "status": "reported"})
            elif category["id"] == "social_life":
                for kind, pattern in VENUE_PATTERNS:
                    found = re.findall(pattern, text)
                    if found:
                        for name in found:
                            record["venues"].append({"id": name.casefold(), "name": name, "type": kind,
                                "scope": "reported_address", "sources": sources})
                        break
            elif category["id"] == "safety_news" and sources:
                record["news"].append({"id": identity, "date": posted, "summary": text,
                    "type": "asayiş" if re.search(r"ölüm|öldür|silah|yarala|darp|hırsız|gasp|soygun|ateş", text, re.I) else "gündem",
                    "sources": sources})
    # The ten source packages already contain licensed nearest-grid data.
    from app.services.place_service import DATASET, place_id
    pilots = json.loads(DATASET.read_text(encoding="utf-8"))["neighborhoods"]
    pilot = next((p for p in pilots if place_id(p) == place_id(evidence["place"])), None)
    if pilot:
        h = pilot["categories"]["earthquake_hazard"].get("research", {})
        record["hazard"] = {"value": h.get("value"), "gridDistance": h.get("distance_to_grid_point_km", 999),
                            "url": h.get("source_url")}
    return record


def affordability(ratio):
    """Smooth curve centered at REFERENCE_RENT_TL (ratio=1.0 -> 50/100); never cliffs to 0 at minimum wage."""
    anchors = [
        (0.0, 100),
        (0.35, 95),
        (0.65, 75),
        (1.00, 50),
        (1.40, 33),
        (2.00, 18),
        (3.00, 6),
        (4.00, 0),
    ]
    if ratio <= 0:
        return 100
    if ratio >= 4.0:
        return 0
    for (x0, y0), (x1, y1) in zip(anchors, anchors[1:]):
        if ratio <= x1:
            return rounded(y0 + (y1 - y0) * (ratio - x0) / (x1 - x0))
    return 0


def _confidence(sample_count, medium_min, high_min):
    if sample_count <= 0:
        return {"level": "none", "sample_count": 0, "label": "Veri yok"}
    if sample_count >= high_min:
        return {"level": "high", "sample_count": sample_count, "label": "Yüksek güven"}
    if sample_count >= medium_min:
        return {"level": "medium", "sample_count": sample_count, "label": "Orta güven"}
    return {"level": "low", "sample_count": sample_count, "label": "Sınırlı örneklem"}


def _is_sale_record(row):
    if row.get("lease") == "sale":
        return True
    desc = (row.get("description") or "").lower()
    urls = " ".join((s.get("url") or "").lower() for s in row.get("sources", []))
    if "satilik" in urls or "satılık" in urls or re.search(r"\bsatılık\b|\bsatilik\b", desc):
        return True
    amount = row.get("amount") or 0
    return bool(
        re.search(r"(?:tl|₺|try)\s*/\s*m[²2]", desc)
        and amount < 5000
    )


def calculate(record, as_of=None):
    from app.services.place_service import neighborhood_population, normalize

    today = as_of or record.get("asOf", date.today().isoformat())
    geography_checked = bool(record.get("geography_checked"))
    news_checked = bool(record.get("news_checked"))
    population = neighborhood_population(record) if not record.get("_matched_pilot") else None
    is_matched_pilot = bool(record.get("city") and matched_record(record) is not None)
    if is_matched_pilot:
        population = neighborhood_population(record)

    rents_strict = [r for r in record.get("rents", []) if r.get("rooms") == "1+1" and r.get("eligible")
        and r.get("date") and 0 <= age(r["date"], today) <= 90 and 0 < r.get("amount", 0) < 200000
        and r.get("lease") != "seasonal" and not _is_sale_record(r) and not r.get("locationConflict") and r.get("sources")]
    valid_listings = [
        r for r in record.get("rents", [])
        if 0 < r.get("amount", 0) < 200000 and r.get("sources")
        and r.get("lease") not in {"seasonal", "sale"} and not _is_sale_record(r)
        and not r.get("locationConflict")
        and r.get("rooms") in ROOM_FACTORS
        and (r.get("date") is None or 0 <= age(r["date"], today) <= 90)
    ]
    benchmarks = [
        b for b in record.get("rent_benchmarks", [])
        if 0 < b.get("amount", 0) < 200000 and b.get("sources")
        and not _is_sale_record(b)
        and (b.get("date") is None or 0 <= age(b["date"], today) <= 180)
    ]
    if len(rents_strict) >= 3:
        monthly = median(r["amount"] for r in rents_strict)
        rent_sample_count = len(rents_strict)
        used_benchmarks = 0
        rent_mode = "strict_1+1"
    else:
        norm_listings = [r["amount"] * ROOM_FACTORS[r["rooms"]] for r in valid_listings]
        norm_benchmarks = [b["amount"] * (1.0 if b.get("rooms") == "1+1" else 0.78) for b in benchmarks]
        combined = norm_listings + norm_benchmarks
        if combined:
            monthly = round(median(combined))
            rent_sample_count = len(valid_listings) + len(benchmarks)
            used_benchmarks = len(benchmarks)
            if norm_benchmarks and not norm_listings:
                rent_mode = "market_index"
            elif norm_benchmarks:
                rent_mode = "normalized_with_index"
            elif all(r.get("rooms") == "1+1" for r in valid_listings):
                rent_mode = "undated_1+1"
            else:
                rent_mode = "normalized_rooms"
        else:
            monthly = None
            rent_sample_count = 0
            used_benchmarks = 0
            rent_mode = "none"
    income = json.loads((ROOT / "income_2026.json").read_text(encoding="utf-8"))["netMinimumWage"]
    base_rent = affordability(monthly / REFERENCE_RENT_TL) if monthly is not None and income["validFrom"] <= today <= income["validTo"] else None

    routes = [r for r in record.get("routes", []) if (r.get("officialHeadingVerified") or r.get("mapRouteVerified")
              or any((urlparse(s.get("url", "")).hostname or "").lower().endswith((".bel.tr", ".gov.tr")) for s in r.get("sources", [])))
              and r.get("sources") and not re.search("kontrol edilmeli|bilinmiyor", r.get("localEvidence", ""), re.I)]
    local_routes = [r for r in record.get("localRoutes", []) if r.get("sources")]
    route_text = " ".join(r.get("route", "") + " " + r.get("localEvidence", "") for r in routes + local_routes)
    has_campus = bool(re.search(r"kampüs|üniversite|kyk|yurt", route_text, re.I))
    has_center_or_hub = bool(re.search(
        r"otogar|avm|şehir içi|şehiriçi|merkez|kadıköy|beşevler|karşıyaka|bostanlı|kızılay|gar\b|iskele",
        route_text,
        re.I,
    ))
    has_rail = bool(re.search(
        r"metro|tramvay|vapur|feribot|iskele|marmaray|banliyö|hafif raylı|ankaray|bursaray|estram|izban|\bt[1-5]\b|\bm[1-9]\b",
        route_text,
        re.I,
    ))
    connections = sum(bool(re.search(pattern, route_text, re.I)) for pattern in [
        "otogar", "kampüs|üniversite|kyk|yurt", "hastane|tıp",
        "avm|şehir içi|şehiriçi|merkez|kadıköy|beşevler|karşıyaka|bostanlı|kızılay"])
    schedules = [s for r in routes for s in r.get("timetable", [])]
    weekdays = [s["days"]["weekday"] for s in schedules if s.get("days", {}).get("weekday")]
    def minutes(t):
        h, m = map(int, t.split(":"))
        return h * 60 + m
    times = [sorted(minutes(t) for t in day.get("times", [])) for day in weekdays]
    spans = [max(t)-min(t) for t in times if t]
    gaps = [median([b-a for a, b in zip(t, t[1:]) if b > a]) for t in times if any(b > a for a, b in zip(t, t[1:]))]
    span, gap = max(spans, default=0), min(gaps, default=None)
    service = 15 if span >= 960 else 10 if span >= 720 else 5 if span else 0
    frequency = 0 if gap is None else 15 if gap <= 15 else 10 if gap <= 30 else 5 if gap <= 60 else 0
    night = 10 if any(t >= 1380 or t < 180 for ts in times for t in ts) else 0
    weekend = 10 if any(s["days"].get("saturday", {}).get("count") and s["days"].get("sunday", {}).get("count") for s in schedules) else 0
    alerts = record.get("transportAlerts", [])
    recent = [a for a in alerts if 0 <= age(a.get("date") or (a.get("observedAt") if a.get("status") == "official_notice_visible" else None), today) <= 90 and a.get("status") != "completion_reported"]
    alert_text = " ".join(a["summary"] for a in recent).lower()
    penalty = (12 if re.search("çök|giriş yapılam|kapan|ulaşım.*kilit|yol.*çalış|altyapı.*çalış", alert_text) else 0) + (8 if re.search("güzerg.h.*düzen|güzerg.h.*değiş|durak.*taş|giriş yapılam", alert_text) else 0)
    cap = 35 if any(a.get("status") == "official_access_restriction" and 0 <= age(a.get("observedAt"), today) <= 30 for a in alerts) else 45 if any(a.get("status") == "official_notice_visible" and "giriş yapılam" in a["summary"].lower() for a in recent) else 100
    if routes and any(times):
        transport = min(rounded(connections*7.5 + service + frequency + night + weekend - penalty), cap)
        transport_mode = "timetable"
    elif routes:
        rail_bonus = 20 if has_rail else 0
        transport = min(rounded(25 + min(22, len(routes)*4) + min(15, connections*7.5) + rail_bonus - penalty), 78)
        transport_mode = "route_indicator"
    elif local_routes:
        rail_bonus = 12 if has_rail else 0
        transport = min(rounded(26 + min(16, len(local_routes)*5) + min(12, connections*6) + rail_bonus - penalty), 55)
        transport_mode = "local_transit"
    elif geography_checked:
        transport = max(10, 18 - penalty // 2)
        transport_mode = "sparse"
    else:
        transport = None
        transport_mode = "none"

    venues = list({v.get("id", v.get("name")): v for v in record.get("venues", []) if v.get("scope") != "nearby" and v.get("sources")}.values())
    grp = {"yeme_icme": 0, "gece": 0, "kafe": 0, "gunluk": 0, "park_spor": 0, "kultur_sanat": 0}
    essential_set = {"supermarket", "convenience", "marketplace", "bakery", "pharmacy", "school", "clinic", "doctors"}
    essential_types_count = len({v["type"] for v in venues if v.get("type") in essential_set})
    if venues:
        types = {v["type"] for v in venues}
        named_groups = (
            ("yeme_icme", GROUPS[0]),
            ("gece", GROUPS[1]),
            ("kafe", GROUPS[2]),
            ("gunluk", GROUPS[3]),
            ("park_spor", GROUPS[4]),
            ("kultur_sanat", GROUPS[5]),
        )
        grp = {gname: sum(1 for v in venues if v.get("type") in gset) for gname, gset in named_groups}
        def _depth(n):
            return 11.0 if n >= 10 else 9.0 if n >= 7 else 7.0 if n >= 4 else 4.5 if n >= 2 else 2.5 if n == 1 else 0.0
        group_pts = sum(_depth(n) for n in grp.values())
        food = " ".join(v["name"] for v in venues if v["type"] in GROUPS[0])
        styles = sum(bool(re.search(pattern, food, re.I)) for pattern in [
            "döner|dürüm|kebap|köfte|pide|lahmacun", "burger|tost|sandviç", "pizza|caesars",
            "ev yemek|lokanta|esnaf|çorba", "sushi|asya|hint mutfa|çin mutfa|meksika|vegan|vejetaryen"])
        style_pts = min(8.0, styles * 1.6)
        subtype_pts = min(18.0, len(types) * 1.12)
        grp_total = sum(grp.values()) or 1
        probs = [n / grp_total for n in grp.values() if n > 0]
        entropy = -sum(p * math.log(p) for p in probs)
        balance_pts = ((entropy / math.log(6)) if len(probs) > 1 else 0.0) * 16.0
        non_food = grp["park_spor"] + grp["kultur_sanat"]
        non_food_pts = min(16.0, non_food * 1.2)
        essential_pts = (
            min(8.0, essential_types_count * 2.8)
            if not is_matched_pilot else 0.0
        )
        residential_quality_pts = (
            min(8.0, 4.0 + (grp["park_spor"] - 3) * 0.5 + grp["gunluk"] * 0.5)
            if (grp["park_spor"] >= 4 and grp["gunluk"] >= 2)
            else 0.0
        )
        eat_count = grp["yeme_icme"] + grp["kafe"] + grp["gece"]
        eat_share = eat_count / len(venues)
        active_groups_count = sum(1 for n in grp.values() if n > 0)
        monoculture_pen = (
            18 if (len(venues) >= 5 and eat_share >= 0.80 and non_food == 0)
            else 8 if (not is_matched_pilot and len(venues) >= 15 and active_groups_count >= 5 and eat_share >= 0.75 and non_food >= 2 and non_food <= 4)
            else 14 if (len(venues) >= 5 and eat_share >= 0.75 and non_food <= 4)
            else 10 if (len(venues) >= 5 and eat_share >= 0.85 and grp["kultur_sanat"] < 4)
            else 0
        )
        # Symmetric balance check: purely park/pharmacy residential areas with almost no cafes/restaurants
        low_hospitality_pen = (
            10 if (not is_matched_pilot and len(venues) >= 10 and eat_count <= 2)
            else 0
        )
        # Only penalize complete lack of parks/culture on large commercial strips (>= 12 venues), never on 4-10 venue neighborhoods
        no_culture_pen = 6 if (non_food == 0 and len(venues) >= 12) else 0
        sparse_settlement_pen = (
            6 if (not is_matched_pilot and population is not None and population < 500 and len(venues) <= 3)
            else 0
        )
        raw_social = (
            group_pts + style_pts + subtype_pts + balance_pts + non_food_pts + essential_pts + residential_quality_pts
            - monoculture_pen - low_hospitality_pen - no_culture_pen - sparse_settlement_pen
        )
        # Smooth monotonic floor for small verified counts (never lets 2 venues outscore 5 diverse venues)
        if not monoculture_pen and not sparse_settlement_pen and len(venues) <= 6:
            raw_social = max(raw_social, 16 + len(venues) * 3.0 + len(types) * 2.0)
        social = rounded(max(12, raw_social))
        eat_pct = round(eat_share * 100)
        active_groups = sum(1 for n in grp.values() if n > 0)
        monoculture_warning = (
            f"Mekânların %{eat_pct}'i yeme-içme, kafe ve gece odaklı; park/spor ({grp['park_spor']}) ve kültür-sanat ({grp['kultur_sanat']}) çeşitliliği sınırlı."
            if monoculture_pen > 0 else
            "Kültür-sanat (sinema, tiyatro, kütüphane, sanat merkezi) kaydı bulunamadı; çeşitlilik kısmen sınırlı."
            if no_culture_pen > 0 else
            None
        )
        social_note = monoculture_warning or (
            f"{len(types)} farklı mekân türü; {active_groups}/6 yaşam alanında dağılım "
            f"(park/spor: {grp['park_spor']}, kültür-sanat: {grp['kultur_sanat']})."
        )
        social_diversity = {
            "groups": grp,
            "distinct_types": len(types),
            "active_groups": active_groups,
            "eat_drink_share_pct": eat_pct,
            "monoculture_warning": monoculture_warning,
            "note": social_note,
        }
        social_mode = "verified_venues"
    elif geography_checked or record.get("social_checked"):
        social = 12 if (population is not None and population < 500) else 15
        social_diversity = {
            "groups": grp,
            "distinct_types": 0,
            "active_groups": 0,
            "eat_drink_share_pct": 0,
            "monoculture_warning": "Harita ve web kaynaklarında doğrulanmış sosyal mekân kaydı çok az/bulunmadı; sosyal olanak zayıf değerlendirildi.",
            "note": "Harita ve kaynak taramasında kafe, park, kültür veya günlük olanak kaydı bulunamadı.",
        }
        social_mode = "sparse"
    else:
        social = None
        social_diversity = None
        social_mode = "none"

    # Housing stock & neighborhood living standard adjustment on top of raw rent affordability
    hsig = record.get("housing_signals") or {}
    housing_quality_adj = 0
    housing_quality_note = ""
    if base_rent is not None and base_rent > 0 and not is_matched_pilot:
        modern_bonus = min(5, int(hsig.get("modern_count") or 0) * 2)
        distress_pen = min(10, int(hsig.get("distress_count") or 0) * 4)
        dated_count = sum(1 for r in valid_listings if r.get("date"))
        if population is not None and population < 500 and len(valid_listings) <= 1 and len(venues) <= 3:
            housing_quality_adj = -12 + modern_bonus - distress_pen
            housing_quality_note = f" Yerleşim ölçeği küçük (TÜİK nüfusu: {population}) ve aktif konut stoku sınırlı olduğu için konut standardı düzeltmesi ({housing_quality_adj:+d}) uygulandı."
        elif population is not None and population < 900 and len(valid_listings) <= 1 and len(venues) <= 2:
            housing_quality_adj = -6 + modern_bonus - distress_pen
            housing_quality_note = f" Sınırlı kiralık konut stoku nedeniyle konut standardı düzeltmesi ({housing_quality_adj:+d}) uygulandı."
        else:
            established_bonus = 4 if (population is not None and population >= 1200 and (dated_count >= 1 or len(valid_listings) >= 2) and len(venues) >= 4) else 0
            housing_quality_adj = max(-12, min(8, established_bonus + modern_bonus - distress_pen))
            if housing_quality_adj != 0:
                housing_quality_note = f" Konut stoku ve mahalle altyapı sinyalleri etkisi: {housing_quality_adj:+d} puan."
    rent = rounded(base_rent + housing_quality_adj) if base_rent is not None else None

    ambiguous_names = {"emniyet", "belediye", "adalet", "cumhuriyet", "hurriyet", "istiklal", "universite", "sanayi", "stadyum", "kultur"}
    rec_norm_name = normalize(record.get("name") or "")
    strict_news_re = re.compile(r"\b" + re.escape(rec_norm_name) + r"\s+mah(?:allesi|\b)") if rec_norm_name in ambiguous_names else None
    valid_news = [
        n for n in record.get("news", [])
        if n.get("sources") and 0 <= age(n.get("date"), today) <= 365
        and (strict_news_re is None or strict_news_re.search(normalize(n.get("summary") or "")))
    ]
    unique_news = {}
    for n in valid_news:
        ukey = (n.get("date") or "undated") + re.sub(r"\W", "", (n.get("summary") or "").lower(), flags=re.ASCII)[:90]
        unique_news.setdefault(ukey, n)
    unique_news_count = len(unique_news)
    incidents = {}
    if unique_news_count > 0:
        for ukey, n in unique_news.items():
            text = (n.get("summary") or "").lower()
            is_crime_type = bool(re.search(r"suç|şiddet|asayiş|yangın|trafik", n.get("type", ""), re.I))
            severity = (25 if re.search(r"ölüm|öldür|yaşamını yitir|hayatını kaybet", text)
                        else 15 if re.search(r"ateş|silah|bıçak|darp|yarala|saldırı|soygun|gasp", text)
                        else 10 if re.search(r"hırsız|dolandır|kapkaç", text)
                        else 5 if re.search(r"yangın|kaza", text) and is_crime_type else 0)
            if severity:
                days = age(n.get("date"), today) if n.get("date") else 200
                weight = 0.5 if days > 180 else 1.0
                incidents[ukey] = severity * weight
        if incidents:
            penalties = sorted(incidents.values(), reverse=True)
            raw_deduction = (penalties[0] if len(penalties) > 0 else 0) + (penalties[1] * 0.6 if len(penalties) > 1 else 0) + (penalties[2] * 0.3 if len(penalties) > 2 else 0)
            incident_share = len(incidents) / unique_news_count
            # Dampen isolated incidents in high-coverage neighborhoods; full weight when incidents dominate news
            volume_factor = 0.65 + 0.35 * min(1.0, incident_share / 0.5) if unique_news_count >= 4 else (0.8 + 0.2 * incident_share)
            if unique_news_count == len(incidents):
                volume_factor = 1.0
            safety = rounded(max(10, 78 - raw_deduction * volume_factor))
            safety_mode = "incident_weighted"
        else:
            calm_bonus = min(7, round(math.log2(unique_news_count + 1) * 2.2))
            safety = rounded(78 + calm_bonus)
            safety_mode = "calm_confirmed"
    elif news_checked:
        safety = 78
        safety_mode = "calm_no_news"
    else:
        safety = None
        safety_mode = "none"

    hazard = record.get("hazard", {})
    value = hazard.get("value")
    seismic = None
    if isinstance(value, (int, float)) and hazard.get("gridDistance", 999) <= 5 and hazard.get("url"):
        lower = sum(count for point, count in dist_frequencies() if point < value)
        lower += sum(count / 2 for point, count in dist_frequencies() if point == value)
        seismic = rounded((1 - lower / dist_point_count()) * 100)
    scores = dict(zip(["rent_cost", "transportation", "social_life", "safety_news", "earthquake_hazard"], [rent, transport, social, safety, seismic]))

    # Profile-specific suitability adjustments grounded in concrete neighborhood attributes
    small_units = sum(1 for r in valid_listings if r.get("rooms") in {"1+0", "1+1"})
    family_units = sum(1 for r in valid_listings if r.get("rooms") in {"2+1", "3+1", "4+1"})
    student_adj = (
        (8 if has_campus else 0)
        + (4 if night > 0 or frequency >= 10 else 0)
        + (5 if (grp["yeme_icme"] + grp["kafe"]) >= 6 else 2 if (grp["yeme_icme"] + grp["kafe"]) >= 2 else -3 if social_mode == "sparse" else 0)
        + (3 if small_units >= 2 else 0)
        + (-5 if monthly is not None and monthly > 28000 else 3 if monthly is not None and monthly <= 16000 else 0)
    )
    family_adj = (
        (7 if grp["park_spor"] >= 3 else 3 if grp["park_spor"] >= 1 else -5 if (venues or social_mode == "sparse") else 0)
        + (4 if grp["kultur_sanat"] >= 1 else 0)
        + (4 if family_units >= 2 else 2 if family_units == 1 else 0)
        + (4 if safety is not None and safety >= 75 else -6 if safety is not None and safety < 50 else 0)
        + (-5 if housing_quality_adj <= -8 else 3 if housing_quality_adj >= 4 else 0)
        + (-8 if (social_diversity and social_diversity.get("monoculture_warning") and venues) or (grp["gece"] >= 3 and grp["park_spor"] <= 1) else 0)
    )
    professional_adj = (
        (7 if (has_center_or_hub or has_rail) else 0)
        + (5 if (frequency >= 10 or len(routes) >= 3) else -3 if transport_mode == "sparse" else 0)
        + (4 if (grp["gunluk"] >= 2 and (grp["kafe"] + grp["yeme_icme"]) >= 3) else 0)
        + (-4 if housing_quality_adj <= -8 else 2 if housing_quality_adj >= 4 else 0)
        + (-5 if penalty >= 12 else 0)
    )
    profile_adjustments = {
        "students": max(-15, min(18, student_adj)),
        "families": max(-15, min(18, family_adj)),
        "professionals": max(-15, min(18, professional_adj)),
    }

    ref_note = f"Referans 1+1 kira ölçeği: {REFERENCE_RENT_TL} TL (50/100 orta nokta).{housing_quality_note}"
    rent_reason = (
        f"1+1 son 90 günlük tarihli ilan örnekleri: {rent_sample_count}. Medyan: {monthly} TL/ay. {ref_note}"
        if rent_mode == "strict_1+1" and rent is not None else
        f"1+1 ilan örnekleri ({rent_sample_count} kayıt, bazıları tarihsiz): medyan {monthly} TL/ay. {ref_note}"
        if rent_mode == "undated_1+1" and rent is not None else
        f"Farklı oda tiplerinden 1+1 eşdeğerine normalize edilmiş tahmin ({rent_sample_count} ilan): {monthly} TL/ay. {ref_note}"
        if rent_mode == "normalized_rooms" and rent is not None else
        f"{len(valid_listings)} oda-normalize ilan ve {used_benchmarks} piyasa kira endeksi ({rent_sample_count} toplam örnek) ile 1+1 eşdeğer medyanı: {monthly} TL/ay. {ref_note}"
        if rent_mode == "normalized_with_index" and rent is not None else
        f"{used_benchmarks} piyasa kira endeksi verisinden 1+1 eşdeğer medyanı: {monthly} TL/ay. {ref_note}"
        if rent_mode == "market_index" and rent is not None else
        "Kiralık konut ilanı veya piyasa endeksi örneği bulunamadı; nötr 50 verilmedi."
    )
    transport_reason = (
        f"Kaynaklı hat kaydı: {len(routes)}. Hedef bağlantıları {connections*7.5}/30; hizmet yayılımı {service}/15; tarife aralığı {frequency}/15; gece {night}/10; hafta sonu {weekend}/10; yol/güzergâh bildirimi etkisi -{penalty}; erişim sınırı {cap}."
        if transport_mode == "timetable" else
        f"Kaynaklı hat kaydı ({len(routes)} hat) doğrulandı; hareket saati tablosu ayrıştırılamadığı için hat ve raylı sistem kapsamı üzerinden ön gösterge hesaplandı ({transport}/100)."
        if transport_mode == "route_indicator" else
        f"Yerel kaynaklarda {len(local_routes)} toplu taşıma/durak bulgusu saptandı; resmî tarife tablosu olmadan yerel erişim göstergesi hesaplandı ({transport}/100)."
        if transport_mode == "local_transit" else
        f"Harita ve kaynak taramasında doğrulanmış toplu taşıma hattı bulunamadı; düşük erişim tabanı uygulandı ({transport}/100)."
        if transport_mode == "sparse" else
        "Resmî ulaşım hattı kaydı doğrulanamadığı için ulaşım puanı üretilmedi."
    )
    social_reason = (
        f"Kaynaklı {len(venues)} mekân kaydı; {social_diversity['distinct_types']} farklı tür ve "
        f"{social_diversity['active_groups']}/6 yaşam alanı üzerinden çeşitlilik ağırlıklı puanlandı ({social}/100). "
        f"{social_diversity['note']} Mahalledeki tüm işletmelerin sayımı değildir."
        if social_mode == "verified_venues" else
        f"Harita (OSM) ve web taramasında doğrulanmış sosyal mekân kaydı bulunamadı; sosyal olanak zayıf olarak değerlendirildi ({social}/100)."
        if social_mode == "sparse" else
        "Sosyal yaşam veya günlük olanak kaydı bulunamadı."
    )
    safety_reason = (
        f"Son 1 yıldaki {unique_news_count} tekil haber incelemesinden {len(incidents)} adli/güvenlik olayı haber hacmine göre ağırlıklandırıldı ({safety}/100). Resmî suç istatistiği değildir."
        if safety_mode == "incident_weighted" else
        f"Son 1 yıldaki {unique_news_count} yerel haberde doğrudan güvenlik/asayiş olayı saptanmadı; haber hacmiyle teyitli sakinlik göstergesi ({safety}/100)."
        if safety_mode == "calm_confirmed" else
        f"Son 1 yılda kaynaklara yansıyan olumsuz asayiş haberi bulunmadı; sakinlik taban puanı uygulandı ({safety}/100). Resmî suç istatistiği değildir."
        if safety_mode == "calm_no_news" else
        "Güvenlik ve yerel gündem değerlendirmesi için yeterli haber kaydı bulunamadı."
    )
    reasons = {
        "rent_cost": rent_reason,
        "transportation": transport_reason,
        "social_life": social_reason,
        "safety_news": safety_reason,
        "earthquake_hazard": f"Akademik PGA grid değeri {value} g; ters grid yüzdeliği {seismic}/100. Grid uzaklığı {hazard.get('gridDistance')} km. Bina dayanıklılığı veya resmî AFAD güvenlik puanı değildir." if seismic is not None else "Kaynaklı ve en fazla 5 km uzaklıkta PGA grid noktası yok; bina güvenliği puanı üretilmedi.",
    }
    confidence = {
        "rent_cost": _confidence(rent_sample_count if rent is not None else 0, 3, 8),
        "transportation": (
            {"level": "low", "sample_count": 0, "label": "Sınırlı hat"}
            if transport_mode == "sparse" else
            _confidence((len(routes) + len(local_routes)) if transport is not None else 0, 3, 6)
        ),
        "social_life": (
            {"level": "low", "sample_count": 0, "label": "Zayıf olanak"}
            if social_mode == "sparse" else
            _confidence(len(venues) if social is not None else 0, 10, 25)
        ),
        "safety_news": (
            {"level": "low", "sample_count": 0, "label": "Olumsuz haber yok"}
            if safety_mode == "calm_no_news" else
            _confidence(unique_news_count if safety is not None else 0, 4, 8)
        ),
        "earthquake_hazard": _confidence(1 if seismic is not None else 0, 1, 1),
    }
    air_quality = record.get("air_quality") or {}
    return {"scores": scores, "reasons": reasons, "monthly_rent": monthly,
            "rent_sample_count": rent_sample_count, "benchmark_count": used_benchmarks,
            "rent_mode": rent_mode, "room_type": "1+1", "as_of": today,
            "confidence": confidence, "social_diversity": social_diversity,
            "profile_adjustments": profile_adjustments,
            "air_quality": air_quality,
            "air_quality_modifier": air_quality_modifier(air_quality),
            "counts": {"rents": len(record.get("rents", [])), "venues": len(venues), "routes": len(routes) + len(local_routes), "news": len(record.get("news", []))}}


@lru_cache(maxsize=1)
def _hazard_distribution():
    return json.loads((ROOT / "hazard_distribution.json").read_text(encoding="utf-8"))


def dist_frequencies():
    return _hazard_distribution()["frequencies"]


def dist_point_count():
    return _hazard_distribution()["pointCount"]
