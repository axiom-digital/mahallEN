from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest

from app.services import place_assessment, place_geography, report_chat, rule_scoring


def test_air_quality_for_parses_30_day_open_meteo_payload(monkeypatch):
    payload = {
        "latitude": 37.2,
        "longitude": 28.4,
        "current": {
            "time": "2026-12-24T00:00",
            "european_aqi": 31,
            "us_aqi": 53,
            "pm2_5": 10.5,
            "pm10": 21.9,
            "nitrogen_dioxide": 2.3,
            "ozone": 75.0,
        },
        "hourly": {
            "european_aqi": [20, 30, 40, None],
            "pm2_5": [6.0, 9.0, 12.0, None],
            "pm10": [10.0, 15.0, 20.0, None],
            "nitrogen_dioxide": [2.0, 4.0, 6.0, None],
            "ozone": [60.0, 70.0, 80.0, None],
            "sulphur_dioxide": [2.0, 3.0, 4.0, None],
            "carbon_monoxide": [180.0, 200.0, 220.0, None],
        },
    }
    fake_response = Mock()
    fake_response.raise_for_status.return_value = None
    fake_response.json.return_value = payload
    monkeypatch.setattr(httpx, "get", Mock(return_value=fake_response))

    aq = place_geography.air_quality_for(37.1694, 28.3740)
    assert aq["eaqi_avg"] == 30.0
    assert aq["eaqi_max"] == 40.0
    assert aq["status_level"] == "good"
    assert aq["status_label"] == "İyi"
    assert aq["pm2_5_avg"] == 9.0
    assert aq["pm10_avg"] == 15.0
    assert aq["hours_sampled"] == 3
    assert aq["current"]["eaqi"] == 31.0
    assert "open-meteo.com" in aq["url"]


def test_air_quality_for_fails_safely_on_network_error_or_bad_coords(monkeypatch):
    assert place_geography.air_quality_for(0, 0) == {}
    assert place_geography.air_quality_for(None, 28.4) == {}
    monkeypatch.setattr(httpx, "get", Mock(side_effect=httpx.ConnectTimeout("timeout")))
    assert place_geography.air_quality_for(37.17, 28.37) == {}


def test_enrich_report_attaches_air_quality_without_dropping_other_fields():
    report = {
        "place": {},
        "research_record": {"venues": [{"name": "Kafe", "sources": []}], "hazard": {}},
        "categories": [],
    }
    aq = {"eaqi_avg": 24.5, "status_level": "good", "status_label": "İyi"}
    enriched = place_geography.enrich_report(report, {"air_quality": aq})
    assert enriched["research_record"]["air_quality"] == aq
    assert enriched["air_quality"] == aq
    assert len(enriched["research_record"]["venues"]) == 1


@pytest.mark.parametrize(
    "eaqi,expected_level,expected_gen_pct,expected_fam_pct",
    [
        (16.0, "very_good", 3.0, 5.0),
        (28.9, "good", 1.5, 2.5),
        (42.0, "moderate", 0.0, 0.0),
        (64.0, "poor", -4.0, -6.0),
        (88.0, "very_poor", -7.0, -10.0),
    ],
)
def test_air_quality_modifier_percentage_bands(eaqi, expected_level, expected_gen_pct, expected_fam_pct):
    mod = rule_scoring.air_quality_modifier({"eaqi_avg": eaqi})
    assert mod["level"] == expected_level
    assert mod["percentages"]["general"] == expected_gen_pct
    assert mod["percentages"]["families"] == expected_fam_pct


def test_with_score_summary_applies_percentage_modifier_transparently():
    base_categories = [
        {"category": "rent_cost", "score": 80},
        {"category": "social_life", "score": 80},
        {"category": "safety_news", "score": 80},
        {"category": "earthquake_hazard", "score": 80},
        {"category": "transportation", "score": 80},
    ]
    # Without air quality: untouched baseline 80
    no_aq = place_assessment.with_score_summary({"assessment": {"categories": base_categories}})["assessment"]
    assert no_aq["overall_score"] == 80
    assert no_aq["profile_scores"] == {"students": 80, "families": 80, "professionals": 80}
    assert "air_quality_impact" not in no_aq

    # Very good air (EAQI 15): +3% general/prof (82), +2% students (82), +5% families (84)
    clean = place_assessment.with_score_summary({
        "air_quality": {"eaqi_avg": 15.0, "status_level": "very_good", "status_label": "Çok iyi"},
        "assessment": {"categories": base_categories},
    })["assessment"]
    assert clean["overall_score"] == 82
    assert clean["profile_scores"]["families"] == 84
    assert clean["profile_scores"]["students"] == 82
    assert clean["profile_scores"]["professionals"] == 82
    assert clean["air_quality_impact"]["general_pct"] == 3.0
    assert clean["air_quality_impact"]["general_delta"] == 2
    assert clean["air_quality_impact"]["profiles"]["families"]["delta"] == 4
    assert "+%3" in clean["methodology"]

    # Very poor air (EAQI 85): -7% general (74), -4% students (77), -10% families (72)
    polluted = place_assessment.with_score_summary({
        "air_quality": {"eaqi_avg": 85.0, "status_level": "very_poor", "status_label": "Çok kirli"},
        "assessment": {"categories": base_categories},
    })["assessment"]
    assert polluted["overall_score"] == 74
    assert polluted["profile_scores"]["students"] == 77
    assert polluted["profile_scores"]["families"] == 72
    assert polluted["air_quality_impact"]["general_delta"] == -6
    assert polluted["air_quality_impact"]["profiles"]["families"]["delta"] == -8

    # Moderate air (EAQI 42): 0% neutral
    moderate = place_assessment.with_score_summary({
        "air_quality": {"eaqi_avg": 42.0, "status_level": "moderate", "status_label": "Orta"},
        "assessment": {"categories": base_categories},
    })["assessment"]
    assert moderate["overall_score"] == 80
    assert moderate["air_quality_impact"]["general_delta"] == 0


def test_report_chat_context_and_fallback_include_air_quality():
    record = {
        "name": "Kötekli",
        "district": "Menteşe",
        "city": "Muğla",
        "rents": [],
        "routes": [],
        "venues": [],
        "news": [],
        "hazard": {},
        "air_quality": {
            "eaqi_avg": 26.4,
            "status_level": "good",
            "status_label": "İyi",
            "pm2_5_avg": 8.2,
            "pm10_avg": 11.0,
        },
    }
    assessment = {"overall_score": 76, "categories": [], "briefing": {"air_quality": record["air_quality"]}}
    ctx = report_chat.build_local_memory(record, assessment, "Buranın havası nasıl?", [])
    assert "HAVA KALİTESİ" in ctx
    assert "26.4" in ctx

    reply = report_chat.offline_reply(record, assessment, "Buranın hava kirliliği nasıl?", [])
    assert "hava" in reply["answer"].lower()
