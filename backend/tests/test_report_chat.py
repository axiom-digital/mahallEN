import asyncio

from app.core.config import settings
from app.models.report_cache import ReportCache
from app.services import place_assessment, report_chat, rule_scoring
from app.services.report_chat import (
    build_local_memory,
    conversational_reply,
    is_report_question,
    offline_reply,
    sanitize_local_reply,
    select_evidence,
)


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
        "executive_summary": "Kötekli kampüse yakınlığı ve hareketli sokak hayatıyla öne çıkan bir mahalledir.",
        "pros": ["Kampüse yürüme ve otobüs erişimi rahat"],
        "cons": ["Kira fiyatları öğrenci bütçesini zorlayabiliyor"],
        "student_verdict": "Kampüse yakın yaşamak isteyen öğrenciler için çok pratik ama bütçe hesabı şart.",
    }
    return record, assessment


def test_report_question_detection_and_local_memory():
    record, assessment = _kotekli_record_and_assessment()
    assert is_report_question(record, "Burada 1+1 kiralar ne kadar?")
    assert is_report_question(record, "Gece otobüsü var mı?")
    facts, sources = select_evidence(record, "Kira ve otobüs hatları nedir?", [])
    assert len(facts) > 0 and len(sources) > 0

    memory = build_local_memory(record, assessment, "25 bin bütçem var, buralar nasıl?", [])
    assert "Kötekli" in memory
    assert "EV VE KİRA PİYASASI" in memory
    assert "[K1]" not in memory


def test_sanitize_local_reply_strips_references_urls_and_jargon_prefixes():
    raw = "Rapora göre, **Kötekli** tarafında evler 22.000 TL civarında [K1] [K2] https://example.org/test"
    cleaned = sanitize_local_reply(raw)
    assert "[K1]" not in cleaned and "[K2]" not in cleaned
    assert "https://" not in cleaned
    assert "**" not in cleaned
    assert not cleaned.lower().startswith("rapora göre")
    assert "Kötekli" in cleaned


def test_offline_reply_speaks_like_local_without_references_or_technical_jargon():
    record, assessment = _kotekli_record_and_assessment()

    for prompt in (
        "Selam naber?",
        "Buralarda kiralar ve ulaşım nasıl?",
        "Akşam kahve içmeye nereye gidilir?",
        "Gece sokaklar tekin mi?",
        "Deprem ve binalar nasıl?",
        "Burada yaşamanın kötü yanı ne?",
    ):
        reply = offline_reply(record, assessment, prompt, [])
        answer = reply["answer"]
        assert isinstance(answer, str) and len(answer) > 25
        assert reply["sources"] == []
        assert "[K" not in answer
        for banned in ("rapora göre", "örneklem", "ortanca", "medyan", "pga", "grid"):
            assert banned not in answer.lower()
        assert isinstance(reply["suggestions"], list) and len(reply["suggestions"]) >= 1


def test_conversational_reply_provider_chain_and_strips_citations(monkeypatch):
    record, assessment = _kotekli_record_and_assessment()
    report_chat._FIRST_TURN_CACHE.clear()
    monkeypatch.setattr(settings, "NVIDIA_API_KEY", "test-nvidia")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEYS", "")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "test-groq")

    async def fail_nvidia(_messages):
        raise RuntimeError("NVIDIA unavailable")

    def fail_gemini(_sys, _mem, _hist, _q):
        raise RuntimeError("Gemini unavailable")

    async def fake_groq(_messages):
        return {
            "answer": "Rapora göre, valla bizim Kötekli akşamları baya hareketlidir [K1]. Kahve içecek çok yer bulursun.",
            "suggestions": ["Kiralar ne alemde?", "Route 48’de bir şeyler denemek ister misin?", "Gece otobüs var mı?"],
        }

    monkeypatch.setattr(report_chat, "_nvidia_reply", fail_nvidia)
    monkeypatch.setattr(report_chat, "_gemini_reply_sync", fail_gemini)
    monkeypatch.setattr(report_chat, "_groq_reply", fake_groq)

    reply = asyncio.run(conversational_reply(record, assessment, "Akşamları ortam nasıl?", []))
    assert reply["sources"] == []
    assert "[K1]" not in reply["answer"]
    assert not reply["answer"].lower().startswith("rapora göre")
    assert "Kötekli" in reply["answer"]
    assert all("ister misin" not in s.lower() for s in reply["suggestions"])
    assert "Kiralar ne alemde?" in reply["suggestions"]


def test_venue_classification_separates_pubs_and_home_food_from_cafes():
    record, assessment = _kotekli_record_and_assessment()
    memory = build_local_memory(record, assessment, "Akşam nereye gidilir?", [])
    assert "Anne Eli Cafe" in memory
    assert "Route 48" in memory
    bucket_anne, _ = report_chat._classify_venue_kind({"name": "Anne Eli Cafe", "type": "cafe"})
    bucket_route, _ = report_chat._classify_venue_kind({"name": "Route 48", "type": "bar"})
    bucket_mavi, _ = report_chat._classify_venue_kind({"name": "Mavi Çatı Cafe", "type": "cafe"})
    assert bucket_anne == "food"
    assert bucket_route == "bar_pub"
    assert bucket_mavi == "cafe"


def test_places_chat_endpoint_returns_404_when_report_missing(client):
    res = client.post("/api/v1/places/nonexistent-slug/chat", json={"question": "Kira ne kadar?", "history": []})
    assert res.status_code == 404


def test_places_chat_endpoint_supports_longer_local_conversation_without_sources(client, monkeypatch):
    monkeypatch.setattr(settings, "GROQ_API_KEY", "")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    found = client.get("/api/v1/places/suggest?q=Kötekli").json()["results"][0]
    slug = found["id"]
    record, assessment = _kotekli_record_and_assessment()
    with client.app.state.session_factory() as db:
        row = db.query(ReportCache).filter_by(slug="place:" + slug).first()
        assert row is not None
        row.report_data = {**row.report_data, "assessment": assessment, "research_record": record}
        db.commit()

    history = [
        {"question": f"Soru {i}", "answer": f"Cevap {i}"}
        for i in range(10)
    ]
    res = client.post(
        f"/api/v1/places/{slug}/chat",
        json={"question": "Kötekli'de 1+1 kiralar ne alemde?", "history": history},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["answer"]
    assert body["sources"] == []
    assert "[K" not in body["answer"]
    assert isinstance(body["suggestions"], list) and len(body["suggestions"]) >= 1
