from app.core.config import settings
from app.models.report_cache import ReportCache
from app.services import place_assessment, rule_scoring
from app.services.report_chat import is_report_question, offline_reply, select_evidence


def _kotekli_record_and_assessment():
    record = rule_scoring.matched_record({"name": "Kötekli", "district": "Menteşe", "city": "Muğla"})
    assert record is not None
    calc = rule_scoring.calculate(record)
    briefing = place_assessment.build_briefing(record, calc)
    assessment = {
        "categories": [
            {"category": key, "score": calc["scores"][key], "rationale": calc["reasons"][key]}
            for key in place_assessment.CATEGORY_WEIGHTS
        ],
        "calculation": calc,
        "briefing": briefing,
        "overall_score": 49,
    }
    return record, assessment


def test_report_question_detection_and_evidence_selection():
    record, _ = _kotekli_record_and_assessment()
    assert is_report_question(record, "Burada 1+1 kiralar ne kadar?")
    assert is_report_question(record, "Gece otobüsü var mı?")
    facts, sources = select_evidence(record, "Kira ve otobüs hatları nedir?", [])
    assert len(facts) > 0 and len(sources) > 0
    assert any(src["url"].startswith("https://") for src in sources.values())


def test_offline_reply_returns_grounded_answer_and_sources():
    record, assessment = _kotekli_record_and_assessment()
    reply = offline_reply(record, assessment, "Kötekli'de kira ve ulaşım nasıl?", [])
    assert isinstance(reply["answer"], str) and len(reply["answer"]) > 20
    assert isinstance(reply["sources"], list) and len(reply["sources"]) >= 1
    for src in reply["sources"]:
        assert src["id"] and src["label"] and src["url"].startswith(("http://", "https://"))


def test_places_chat_endpoint_returns_404_when_report_missing(client):
    res = client.post("/api/v1/places/nonexistent-slug/chat", json={"question": "Kira ne kadar?", "history": []})
    assert res.status_code == 404


def test_places_chat_endpoint_offline_fallback_with_cached_report(client, monkeypatch):
    monkeypatch.setattr(settings, "GROQ_API_KEY", "")
    found = client.get("/api/v1/places/suggest?q=Kötekli").json()["results"][0]
    slug = found["id"]
    record, assessment = _kotekli_record_and_assessment()
    with client.app.state.session_factory() as db:
        row = db.query(ReportCache).filter_by(slug="place:" + slug).first()
        assert row is not None
        row.report_data = {**row.report_data, "assessment": assessment, "research_record": record}
        db.commit()

    res = client.post(
        f"/api/v1/places/{slug}/chat",
        json={"question": "Kötekli'de 1+1 kiralar ne kadar?", "history": []},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["answer"]
    assert isinstance(body["sources"], list)
    assert all(s["url"].startswith(("http://", "https://")) for s in body["sources"])
