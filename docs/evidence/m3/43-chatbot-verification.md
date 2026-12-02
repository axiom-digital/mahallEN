# #43 — Verify Chatbot Answers and Source Links

- **Issue:** `#43 — Verify Chatbot Answers and Source Links`
- **Owner:** Ferdi Derebaşı
- **Verification Date:** 2026-12-02
- **Tested Branch / Commit:** `main` (`b2f10ec`, chatbot updates in `755d522`..`7fe9fc5`)

---

## 1. Summary

The neighborhood report chatbot (`POST /api/v1/places/{identity}/chat`) was verified across unit tests and live local API requests covering rent/student fit, transport/social life, and unverified/missing-data questions.

| Verification Check | Status | Evidence |
|---|---|---|
| **Automated Chatbot Unit Suite (`tests/test_report_chat.py`)** | **PASSED** | `7 passed` (`0.34 s`): validates grounded evidence selection, multi-provider fallback chain (Gemini primary → NVIDIA secondary → Groq tertiary), key rotation, starter caching, and offline fallback. |
| **Live Grounded Rent & Student Fit Query (`Bebek / Beşiktaş`)** | **PASSED** | `HTTP 200 OK` (`2738 ms`): grounded in Bebek's actual high-rent report evidence (`3+1` listings starting above `100.000 TL`) and clearly advises against student budget fit. |
| **Live Grounded Transport & Social Query (`Bebek / Beşiktaş`)** | **PASSED** | `HTTP 200 OK` (`1599 ms`): cites actual neighborhood transit evidence (`22B` Kabataş ring bus route and weekend departure notes) and coastal park/walking context without inventing unverified venues. |
| **Live Missing-Data / Unverified Figure Query** | **PASSED** | `HTTP 200 OK` (`2022 ms`): explicitly refuses to fabricate exact monthly water bill or municipal property tax figures (`sources = 0`, zero hallucination). |
| **UI Alignment & Source-Backed Architecture** | **PASSED** | Chatbot drawer and intercom strip aligned with MahallEN squared station UI (`f2562e9`); evidence selection strictly scopes context to the active neighborhood report. |

---

## 2. Live API Verification Transcript

- **Endpoint:** `POST http://127.0.0.1:8000/api/v1/places/c889a9a94df57a2243dbd3507a1849bc/chat`
- **Target Neighborhood:** `Bebek (Beşiktaş / İstanbul)`

| # | Scenario | Question | HTTP | Latency | Grounded Behavior |
|---|---|---|---:|---:|---|
| 1 | Rent & Student Fit | *"Burada kira fiyatları nasıl, öğrenci için uygun mu?"* | `200` | `2738 ms` | Accurately reflects high rental level (`100.000+ TL` for `3+1`) and flags poor student affordability. |
| 2 | Transport & Social | *"Toplu taşıma ve kafe, park imkanları nasıl?"* | `200` | `1599 ms` | Cites verified `22B` Kabataş route and coastal walking/park context from report evidence. |
| 3 | Missing / Unverified Data | *"Bu mahallede ortalama aylık su faturası ve emlak vergisi tam kaç TL?"* | `200` | `2022 ms` | Explicitly declines to guess unverified figures instead of hallucinating numbers. |

---

## 3. Reproduce

```bash
cd backend
.venv/bin/pytest tests/test_report_chat.py -q
```
