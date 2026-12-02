from app.services.place_research import Finding
from app.services.research_facts import grounded_record, source_date
from app.services.rule_scoring import record_for

TARGET = {"name": "Bebek", "district": "Beşiktaş", "city": "İstanbul"}


def build(category, quote, details, url="https://example.org/bebek", extra=""):
    sources = {"S1": {"id": "S1", "title": "Bebek kaynağı", "url": url}}
    findings = [Finding(category=category, text=quote, evidence_quote=quote, source_ids=["S1"], details=details)]
    return grounded_record(TARGET, "2026-11-08", findings, sources, [{"text": quote + extra, "source_ids": ["S1"]}])


def test_price_after_listing_date_and_linebreak_is_not_lost():
    record = build("rent_cost", "Beşiktaş Bebek Mahallesi 3+1 · 23.10.2026\n250.000 ₺",
        {"amount_tl": 250000, "rooms": "3+1", "date": "2026-10-23", "payment_period": "unknown"})
    assert record["rents"][0]["amount"] == 250000
    assert record["rents"][0]["date"] == "2026-10-23"
    assert not record["rents"][0]["eligible"]  # No explicit monthly payment.


def test_monthly_listing_preserves_room_type_date_and_eligibility():
    r = build("rent_cost", "Bebek 1+1 aylık 30.000 TL 02.11.2026",
        {"amount_tl": 30000, "rooms": "1+1", "date": "2026-11-02", "payment_period": "month"})
    assert r["rents"][0]["eligible"]
    assert r["rents"][0]["rooms"] == "1+1"


def test_other_neighborhood_recommendation_and_unquoted_price_are_rejected():
    d = {"amount_tl": 40000, "rooms": "1+1", "local_evidence": "Bebek Mahallesi"}
    assert not build("rent_cost", "Dikilitaş 1+1 40.000 TL", d, extra="\nBebek Mahallesi")["rents"]
    assert not build("rent_cost", "Bebek 1+1 kiralık daire", d)["rents"]


def test_category_average_is_not_an_individual_listing():
    r = build("rent_cost", "Bebek ortalama kira 163.597 TL", {"amount_tl": 163597})
    assert not r["rents"]
    assert len(r["rent_benchmarks"]) == 1
    assert r["rent_benchmarks"][0]["amount"] == 163597
    assert r["rent_benchmarks"][0]["basis"] == "market_index"


def test_kira_endeksi_is_captured_as_benchmark_only():
    r = build(
        "rent_cost",
        "Bebek Mahallesi kira endeksi ortalama 42.500 TL düzeyindedir.",
        {"amount_tl": 42500, "rooms": "2+1", "date": "2026-11-05"},
        url="https://endeksa.com/bebek",
    )
    assert r["rents"] == []
    assert len(r["rent_benchmarks"]) == 1
    assert r["rent_benchmarks"][0]["amount"] == 42500
    assert r["rent_benchmarks"][0]["rooms"] == "2+1"


def test_official_route_code_survives_but_third_party_is_not_official():
    d = {"route_code": "22B", "route_name": "Bebek - Kabataş"}
    r = build("transportation", "22B / BEBEK - KABATAŞ", d, "https://iett.istanbul/RouteDetail?hkod=22B")
    assert r["routes"][0]["code"] == "22B"
    assert not build("transportation", "22B / BEBEK - KABATAŞ", d)["routes"]


def test_publication_date_is_kept_and_event_year_is_not_invented():
    r = build("safety_news", "Bebek: 17.05.2026 tarihinde yayımlandı. Olay 24 Nisan günü silahlı saldırı.",
        {"published_date": "2026-05-17", "date": "2026-04-24"})
    assert r["news"][0]["date"] == "2026-05-17"
    assert source_date("2026-04-24", "24 Nisan günü olay oldu", []) is None


def test_typed_record_is_used_directly_without_regex_reinterpreting_it():
    r = build("social_life", "Bebek Test Kahvecisi", {"name": "Test Kahvecisi", "venue_type": "cafe"})
    assert r["venues"][0]["name"] == "Test Kahvecisi"
    assert record_for({"place": TARGET, "research_record": r}) is r


def test_deterministic_portal_rent_extractor_collects_multiple_listings_and_rejects_satilik_or_foreign():
    sources = {
        "S1": {"id": "S1", "title": "Bebek Kiralık Daire", "url": "https://www.emlakjet.com/kiralik-daire/istanbul-besiktas-bebek-mahallesi"},
        "S2": {"id": "S2", "title": "Bebek Satılık Daire", "url": "https://www.emlakjet.com/satilik-daire/istanbul-besiktas-bebek-mahallesi"},
        "S3": {"id": "S3", "title": "Etiler Kiralık Daire", "url": "https://www.emlakjet.com/kiralik-daire/istanbul-besiktas-etiler-mahallesi"},
    }
    supports = [
        {
            "category": "rent_cost",
            "source_ids": ["S1"],
            "text": "2+1 · 95 m² · Bebek 42.000 ₺   1+1 · 60 m² 31.000 TL   3+1 · 130 m² 55.000 TL",
        },
        {
            "category": "rent_cost",
            "source_ids": ["S2"],
            "text": "3+1 Satılık 95.000 TL (yanlış kategori URL)",
        },
        {
            "category": "rent_cost",
            "source_ids": ["S3"],
            "text": "2+1 Etiler 29.000 TL",
        },
    ]
    r = grounded_record(TARGET, "2026-11-20", [], sources, supports)
    extracted = sorted((x["rooms"], x["amount"]) for x in r["rents"])
    assert extracted == [("1+1", 31000), ("2+1", 42000), ("3+1", 55000)]


def test_sale_sqm_is_never_confused_with_monthly_rent_and_institutional_news_is_filtered():
    dinar_sucikan = {"name": "Suçıkan", "district": "Dinar", "city": "Afyonkarahisar"}
    sources = {"S1": {"id": "S1", "title": "Satılık Konut", "url": "https://www.emlakjet.com/satilik-konut/dinar-sucikan"}}
    quote = "Suçıkan Mahallesi satılık konut piyasasında ortalama metrekare fiyatı 23.462 TL düzeyindedir."
    findings = [Finding(category="rent_cost", text=quote, evidence_quote=quote, source_ids=["S1"], details={"amount_tl": 23462})]
    rec = grounded_record(dinar_sucikan, "2026-11-20", findings, sources, [{"text": quote, "source_ids": ["S1"]}])
    assert rec["rent_benchmarks"] == []
    assert rec["sale_sqm_benchmarks"][0]["amount"] == 23462

    emniyet = {"name": "Emniyet", "district": "Dinar", "city": "Afyonkarahisar"}
    news_src = {"S2": {"id": "S2", "title": "Ziyaret", "url": "https://example.org/haber"}}
    false_quote = "Dinar İlçe Emniyet Müdürü makamında ziyaret edildi."
    nf = [Finding(category="safety_news", text=false_quote, evidence_quote=false_quote, source_ids=["S2"], details={"published_date": "2026-11-10"})]
    rec_emniyet = grounded_record(emniyet, "2026-11-20", nf, news_src, [{"text": false_quote, "source_ids": ["S2"]}])
    assert rec_emniyet["news"] == []


def test_floor_area_m2_in_rental_listing_and_monthly_rent_benchmark_are_not_marked_as_sale():
    caddebostan = {"name": "Caddebostan", "district": "Kadıköy", "city": "İstanbul"}
    sources = {
        "S1": {"id": "S1", "title": "Caddebostan Kiralık", "url": "https://www.emlakjet.com/kiralik-daire/istanbul-kadikoy-caddebostan-mahallesi"},
    }
    listing_q = "Caddebostan 65 m² büyüklüğündeki 2+1 kiralık daire ilanı 90.000 TL'dir."
    bench_q = "Caddebostan Mahallesi ortalama metrekare kirası 1.024 TL/m², ortalama kira 138.274 TL'dir."
    findings = [
        Finding(category="rent_cost", text=listing_q, evidence_quote=listing_q, source_ids=["S1"],
                details={"amount_tl": 90000, "rooms": "2+1", "payment_period": "month"}),
        Finding(category="rent_cost", text=bench_q, evidence_quote=bench_q, source_ids=["S1"],
                details={"amount_tl": 138274}),
        Finding(category="rent_cost", text=bench_q, evidence_quote=bench_q, source_ids=["S1"],
                details={"amount_tl": 1024}),
    ]
    rec = grounded_record(caddebostan, "2026-12-02", findings, sources, [
        {"text": listing_q + "\n" + bench_q, "source_ids": ["S1"]},
    ])
    assert len(rec["rents"]) == 1
    assert rec["rents"][0]["lease"] != "sale"
    assert rec["rents"][0]["amount"] == 90000
    assert len(rec["rent_benchmarks"]) == 1
    assert rec["rent_benchmarks"][0]["amount"] == 138274
    assert rec["sale_sqm_benchmarks"] == []
