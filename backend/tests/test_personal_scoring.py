"""Unit and API tests for MahallEN Plus personalized scoring (M5 · Sana Özel)."""
from app.schemas.personal import PersonalProfile
from app.services.personal_scoring import compute_dynamic_weights, evaluate_personalized_report
from app.services.place_geography import classify_school_subkind


def _sample_report(
    *,
    rent_score=18,
    social_score=86,
    safety_score=82,
    hazard_score=74,
    transport_score=62,
    overall_score=58,
    rent_median=68000,
    eaqi_avg=22.0,
    venues=None,
    routes=None,
):
    return {
        "place": {
            "id": "bebek-besiktas-istanbul",
            "name": "Bebek",
            "district": "Beşiktaş",
            "city": "İstanbul",
            "location": {"lat": 41.0790, "lon": 29.0439},
        },
        "reference_date": "2026-12-20",
        "assessment": {
            "overall_score": overall_score,
            "categories": [
                {"category": "rent_cost", "score": rent_score},
                {"category": "social_life", "score": social_score},
                {"category": "safety_news", "score": safety_score},
                {"category": "earthquake_hazard", "score": hazard_score},
                {"category": "transportation", "score": transport_score},
            ],
            "calculation": {
                "monthly_rent": rent_median,
            },
            "briefing": {
                "rent_types": [
                    {"rooms": "2+1", "median": rent_median, "sample_count": 6},
                    {"rooms": "1+1", "median": int(rent_median * 0.78), "sample_count": 4},
                ],
                "venues": venues if venues is not None else [
                    {"name": "Bebek Parkı", "type": "park", "distance_m": 280, "sources": [{"url": "https://osm.org/1"}]},
                    {"name": "Boğaz Veteriner Kliniği", "type": "veterinary", "distance_m": 490, "sources": [{"url": "https://osm.org/2"}]},
                    {"name": "Minik Adımlar Anaokulu", "type": "kindergarten", "distance_m": 360, "sources": [{"url": "https://osm.org/3"}]},
                    {"name": "Tevfik Fikret İlkokulu", "type": "school", "distance_m": 510, "sources": [{"url": "https://osm.org/4"}]},
                    {"name": "Beşiktaş Anadolu Lisesi", "type": "school", "distance_m": 820, "sources": [{"url": "https://osm.org/5"}]},
                    {"name": "Sahil Kafe", "type": "cafe", "distance_m": 210, "sources": [{"url": "https://osm.org/6"}]},
                    {"name": "Semt Sanat Merkezi", "type": "arts_centre", "distance_m": 440, "sources": [{"url": "https://osm.org/7"}]},
                    {"name": "Fitness Studio", "type": "fitness_centre", "distance_m": 390, "sources": [{"url": "https://osm.org/8"}]},
                ],
                "routes": routes if routes is not None else [
                    {"code": "22", "route": "İstinye Dereiçi - Kabataş - Beşiktaş", "local_evidence": "İETT sahil hattı", "sources": [{"url": "https://iett.istanbul"}]},
                    {"code": "40T", "route": "İstinye - Taksim - Levent Bağlantısı", "local_evidence": "İETT aktarma hattı", "sources": [{"url": "https://iett.istanbul"}]},
                ],
                "air_quality": {
                    "eaqi_avg": eaqi_avg,
                    "status_level": "good" if eaqi_avg <= 35 else ("moderate" if eaqi_avg <= 50 else "poor"),
                    "status_label": "İyi" if eaqi_avg <= 35 else ("Orta" if eaqi_avg <= 50 else "Hassas / Kirli"),
                },
            },
        },
    }


def test_turkish_school_level_classifier():
    assert classify_school_subkind("kindergarten", "Güneş Çocuk Evi") == "preschool"
    assert classify_school_subkind("school", "Atatürk Anaokulu") == "preschool"
    assert classify_school_subkind("school", "Cumhuriyet İlkokulu") == "primary"
    assert classify_school_subkind("school", "Menteşe Ortaokulu") == "middle"
    assert classify_school_subkind("school", "Muğla Fen Lisesi") == "high"
    assert classify_school_subkind("school", "Özel Muğla Koleji") == "general_school"
    assert classify_school_subkind("cafe", "Kahve Dünyası") is None


def test_dynamic_weights_always_sum_to_100():
    profiles = [
        PersonalProfile(),
        PersonalProfile(
            household="family_with_kids",
            child_ages=["preschool", "high_school"],
            pets=["dog"],
            commute_mode="private_car",
            housing={"room_type": "3+1", "budget_sensitivity": "flexible_quality"},
            atmosphere="upscale",
            priorities=["earthquake", "air_quality", "healthcare_elderly"],
        ),
        PersonalProfile(
            household="roommates",
            commute_mode="public_transit",
            housing={"room_type": "1+1", "budget_sensitivity": "strict", "monthly_budget_tl": 22000},
            atmosphere="lively",
            priorities=["walkable_daily"],
        ),
    ]
    for p in profiles:
        weights = compute_dynamic_weights(p)
        assert sum(weights.values()) == 100
        assert all(v >= 0 for v in weights.values())


def test_flexible_budget_upscale_user_is_not_penalized_by_high_rent():
    report = _sample_report(rent_score=12, social_score=88, safety_score=84, hazard_score=76, transport_score=66, overall_score=56)

    budget_strict = PersonalProfile(
        housing={"room_type": "2+1", "budget_sensitivity": "strict", "monthly_budget_tl": 30000},
        commute_mode="public_transit",
    )
    flexible_upscale = PersonalProfile(
        housing={"room_type": "2+1", "budget_sensitivity": "flexible_quality"},
        atmosphere="upscale",
        commute_mode="remote_hybrid",
        priorities=["sports_outdoors"],
    )

    strict_res = evaluate_personalized_report(report, budget_strict)
    flex_res = evaluate_personalized_report(report, flexible_upscale)

    assert flex_res["weights"]["rent_cost"] <= 6
    assert flex_res["overall_score"] > strict_res["overall_score"] + 20
    assert flex_res["overall_score"] >= 80
    assert flex_res["rent_context"]["applied_mode"] == "flexible_quality"


def test_high_personal_budget_turns_expensive_neighborhood_into_high_rent_fit():
    report = _sample_report(rent_score=15, rent_median=70000)
    affluent = PersonalProfile(
        housing={"room_type": "2+1", "budget_sensitivity": "balanced", "monthly_budget_tl": 100000},
    )
    res = evaluate_personalized_report(report, affluent)
    assert res["effective_category_scores"]["rent_cost"] == 100
    assert res["rent_context"]["applied_mode"] == "personal_budget"


def test_dog_and_child_age_criteria_and_daily_destination():
    report = _sample_report()
    profile = PersonalProfile(
        household="family_with_kids",
        child_ages=["preschool", "primary_middle", "high_school"],
        pets=["dog"],
        commute_mode="remote_hybrid",
        daily_destination="Beşiktaş",
    )
    res = evaluate_personalized_report(report, profile)
    cards = {c["id"]: c for c in res["criteria_cards"]}

    assert cards["pet_dog"]["status"] == "strong"
    assert cards["pet_dog"]["point_impact"] > 0
    assert any(ch["label"] == "Veteriner kliniği" and ch["found"] for ch in cards["pet_dog"]["checks"])
    assert any("Veteriner" in e["name"] for e in cards["pet_dog"]["evidence"])
    assert cards["edu_preschool"]["status"] == "strong"
    assert cards["edu_preschool"]["point_impact"] > 0
    assert cards["edu_primary_middle"]["status"] == "strong"
    assert cards["edu_high_school"]["status"] in {"strong", "moderate"}
    assert cards["daily_destination"]["status"] == "strong"
    assert cards["daily_destination"]["point_impact"] > 0
    assert "22" in cards["daily_destination"]["summary"]


def test_missing_vet_or_preschool_gives_negative_impact_not_inflated_score():
    park_only = [{"name": "Semt Parkı", "type": "park", "distance_m": 320, "sources": [{"url": "https://osm.org/p1"}]}]
    report = _sample_report(venues=park_only)
    profile = PersonalProfile(
        household="family_with_kids",
        child_ages=["preschool"],
        pets=["dog"],
        priorities=["sports_outdoors"],
    )
    res = evaluate_personalized_report(report, profile)
    cards = {c["id"]: c for c in res["criteria_cards"]}
    assert cards["pet_dog"]["point_impact"] < 0
    assert any(ch["label"] == "Veteriner kliniği" and not ch["found"] for ch in cards["pet_dog"]["checks"])
    assert cards["edu_preschool"]["point_impact"] < 0
    assert any(ch["label"] == "Kreş / Anaokulu" and not ch["found"] for ch in cards["edu_preschool"]["checks"])
    assert cards["priority_sports"]["point_impact"] == 1
    assert cards["priority_sports"]["score"] < 65


def test_missing_osm_pois_stay_neutral_and_never_zero_out_score():
    report = _sample_report(venues=[])
    profile = PersonalProfile(
        pets=["dog"],
        commute_mode="private_car",
        priorities=["healthcare_elderly"],
    )
    res = evaluate_personalized_report(report, profile)
    cards = {c["id"]: c for c in res["criteria_cards"]}
    assert cards["pet_dog"]["status"] == "no_data"
    assert cards["pet_dog"]["score"] is None
    assert cards["commute_car"]["score"] is None
    assert cards["priority_health"]["score"] is None
    assert res["criteria_average_score"] is None
    assert res["overall_score"] is not None


def test_dealbreaker_warnings_trigger_accurately():
    bars = [
        {"name": f"Gece Bar {i}", "type": "bar", "distance_m": 180 + i * 40, "sources": [{"url": f"https://osm.org/b{i}"}]}
        for i in range(4)
    ]
    report = _sample_report(rent_median=50000, hazard_score=32, eaqi_avg=62.0, venues=bars)
    profile = PersonalProfile(
        housing={"room_type": "2+1", "budget_sensitivity": "strict", "monthly_budget_tl": 30000},
        atmosphere="quiet",
        dealbreakers=["over_budget", "nightlife_noise"],
    )
    res = evaluate_personalized_report(report, profile)
    warning_ids = {w["id"] for w in res["warnings"]}
    assert warning_ids == {"over_budget", "nightlife_noise"}
    quiet_card = next(c for c in res["criteria_cards"] if c["id"] == "atmosphere_quiet")
    assert quiet_card["status"] == "warning"


def _plus_headers(client):
    res = client.post("/api/v1/auth/demo", json={"tier": "plus"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_personalized_api_endpoint_works_with_prewarmed_pilot_place(client):
    headers = _plus_headers(client)
    search = client.get("/api/v1/places/search", params={"q": "Kötekli"})
    assert search.status_code == 200
    place_id = search.json()["results"][0]["id"]

    resp = client.post(
        f"/api/v1/places/{place_id}/personalized",
        headers=headers,
        json={
            "label": "Köpekli Remote",
            "household": "couple",
            "pets": ["dog"],
            "commute_mode": "remote_hybrid",
            "housing": {"room_type": "1+1", "budget_sensitivity": "balanced", "monthly_budget_tl": 28000},
            "atmosphere": "quiet",
            "priorities": ["air_quality", "walkable_daily"],
            "dealbreakers": ["over_budget"],
            "daily_destination": "Kampüs",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["place"]["id"] == place_id
    assert sum(body["weights"].values()) == 100
    assert body["scoring_version"] == "personal-rules-v2"
    assert isinstance(body["criteria_cards"], list)
    assert len(body["criteria_cards"]) >= 4
    assert body["briefing"]["mode"] == "rules"
    assert len(body["briefing"]["before_moving_checklist"]) >= 2


def test_personalized_briefing_endpoint_caches_and_falls_back_to_rules(client):
    headers = _plus_headers(client)
    search = client.get("/api/v1/places/search", params={"q": "Kötekli"})
    place_id = search.json()["results"][0]["id"]
    profile_payload = {
        "label": "Köpekli Remote",
        "household": "couple",
        "pets": ["dog"],
        "commute_mode": "remote_hybrid",
        "housing": {"room_type": "1+1", "budget_sensitivity": "balanced", "monthly_budget_tl": 28000},
        "atmosphere": "quiet",
        "priorities": ["air_quality"],
        "dealbreakers": ["nightlife_noise"],
    }

    first = client.post(f"/api/v1/places/{place_id}/personalized/briefing", headers=headers, json=profile_payload)
    assert first.status_code == 200
    body1 = first.json()
    assert body1["mode"] == "rules"
    assert len(body1["decision_summary"]) >= 40
    assert 2 <= len(body1["before_moving_checklist"]) <= 4
    assert body1["cached"] is False

    second = client.post(f"/api/v1/places/{place_id}/personalized/briefing", headers=headers, json=profile_payload)
    assert second.status_code == 200
    assert second.json()["cached"] is True


def test_personal_briefing_guardrail_rejects_hallucinated_claims():
    import pytest
    from app.services.personal_briefing import PersonalBriefingSchema, _validate_briefing

    bad = PersonalBriefingSchema(
        decision_summary="Bu mahallede en iyi okul hemen yan sokakta ve kesinlikle suç oranı sıfır olduğu için çok rahat edersin.",
        before_moving_checklist=["Sokağı gez", "Bina yaşına bak"],
    )
    with pytest.raises(ValueError):
        _validate_briefing(bad)


def test_report_chat_uses_personal_profile_context_in_offline_and_memory(client):
    from app.models.report_cache import ReportCache
    from app.services import place_assessment
    from app.services.report_chat import build_local_memory

    search = client.get("/api/v1/places/search", params={"q": "Kötekli"})
    place_id = search.json()["results"][0]["id"]
    with client.app.state.session_factory() as db:
        entry = db.query(ReportCache).filter_by(slug="place:" + place_id).first()
        assert entry is not None
        entry.report_data = place_assessment.source_summary(entry.report_data)
        db.commit()

    profile_payload = {
        "label": "Köpekli Remote",
        "household": "couple",
        "pets": ["dog"],
        "commute_mode": "remote_hybrid",
        "housing": {"room_type": "1+1", "budget_sensitivity": "balanced", "monthly_budget_tl": 28000},
        "atmosphere": "quiet",
    }
    chat_resp = client.post(
        f"/api/v1/places/{place_id}/chat",
        json={
            "question": "Köpeğim için park ve veteriner durumu nasıl?",
            "history": [],
            "personal_profile": profile_payload,
        },
    )
    assert chat_resp.status_code == 200
    ans = chat_resp.json()["answer"].casefold()
    assert "evcil" in ans or "park" in ans or "veteriner" in ans

    sample = _sample_report()
    evaluated = evaluate_personalized_report(sample, PersonalProfile(**profile_payload))
    memory = build_local_memory(sample["place"], sample["assessment"], "bana uygun mu", [], personal_assessment=evaluated)
    assert "KARŞINDAKİ KİŞİNİN YAŞAM DÜZENİ" in memory
    assert "Köpek Dostu Yaşam" in memory
