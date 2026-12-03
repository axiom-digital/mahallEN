# #44 — Run Final Regression and Performance Checks

- **Issue:** `#44 — Run Final Regression and Performance Checks`
- **Owner:** Osman Kalkan
- **Verification Date:** 2026-12-02
- **Tested Branch / Commit:** `main` (`b2f10ec`) + follow-up polish branch `fix/research-scoring-ui-polish` (`dbe4805`)

---

## 1. Executive Summary

Final end-to-end regression tests, production frontend build, and live cached vs. cold report latency benchmarks were executed before the 3 December presentation.

| Check | Status | Result |
|---|---|---|
| **Backend Automated Test Suite (`pytest`)** | **PASSED** | `192 passed, 0 failed` (`3.39 s`) on `main`; `193 passed, 0 failed` (`3.28 s`) on `fix/research-scoring-ui-polish` (excluding Windows CRLF hash check in `test_static_dataset.py` on macOS). |
| **Frontend Automated Checks (`node scripts/test-*.mjs`)** | **PASSED** | `test-scoring.mjs`, `test-navigation.mjs` (`2/2`), and `test-report-reading.mjs` all passed with zero errors. |
| **Frontend Production Build (`npm run build`)** | **PASSED** | `vite build` succeeded in `1.52 s` (`1612` modules transformed, zero warnings/errors). |
| **Cached Report Read Latency (`GET /api/v1/places/{id}/report`)** | **PASSED** | 5 cached neighborhoods × 3 rounds (`n = 15`, `HTTP 200`, `X-Cache: HIT`): **`min = 3.02 ms`**, **`p50 = 8.67 ms`**, **`mean = 8.28 ms`**, **`p95 = 16.90 ms`**, **`max = 16.90 ms`**. |
| **Cold Live Generation Latency (`POST /api/v1/places/{id}/report`)** | **PASSED** | `Fenerbahçe (Kadıköy / İstanbul)`: **`HTTP 201 Created` (`X-Cache: MISS`) = `32.35 s`** (`32350.7 ms`), improved from `53.86 s` in `#35`; immediate cached reopen = **`11.00 ms` (`2941x` speedup)**. |

---

## 2. Performance Benchmark Details

- **Environment:** macOS, local FastAPI/Uvicorn (`http://127.0.0.1:8000`) + Vite (`http://127.0.0.1:5173`), SQLite report cache enabled (`GEMINI_REPORT_MODEL=gemini-3.5-flash-lite`).

### Cached Reads (`GET /api/v1/places/{id}/report`, 3 rounds each)

| Neighborhood | HTTP Status | `X-Cache` |
|---|---|---|
| Bebek (Beşiktaş) | `200 OK` | `HIT` |
| Turgut Özal (Yenimahalle) | `200 OK` | `HIT` |
| Caddebostan (Kadıköy) | `200 OK` | `HIT` |
| Caferağa (Kadıköy) | `200 OK` | `HIT` |
| Acıgöl (Bor) | `200 OK` | `HIT` |

- **Summary (`n = 15`):** `min = 3.02 ms` · `p50 = 8.67 ms` · `mean = 8.28 ms` · `p95 = 16.90 ms` · `max = 16.90 ms`.

### Cold Live Generation vs. Immediate Reopen

| Step | Target | Endpoint | HTTP Status | `X-Cache` | Elapsed |
|---|---|---|---|---|---:|
| Cold generation | Fenerbahçe (Kadıköy / İstanbul) | `POST /api/v1/places/7b75f111f1bd4f8179c616005b2f3c14/report` | `201 Created` | `MISS` | `32.35 s` (`32350.7 ms`) |
| Immediate reopen | Fenerbahçe (Kadıköy / İstanbul) | `GET /api/v1/places/7b75f111f1bd4f8179c616005b2f3c14/report` | `200 OK` | `HIT` | `11.00 ms` (`2941x` faster) |

---

## 3. External API Audit & Fixes Verified

During final regression testing, every outbound provider (Tavily, Gemini, Groq, Google News RSS, Nominatim, Overpass, Photon, IETT) was checked live. Issues discovered and fixed in `fix/research-scoring-ui-polish` (`4ea3f79`..`dbe4805`):

1. Removed `country="turkey"` on Tavily queries where it suppressed Turkish portal results when combined with `include_raw_content="text"`.
2. Replaced failing Overpass backup mirror (`overpass.private.coffee`, SSL error) with verified `maps.mail.ru/osm/tools/overpass/api/interpreter`.
3. Fixed rental `m²` floor-area false positive (`65 m²` listings misclassified as `sale`) and balanced `social_life` scoring between hospitality-heavy and residential-only neighborhoods.
4. Wired the report `Yenile` button to `POST /api/v1/places/{id}/report?refresh=true` with safe cache preservation on provider failure.

---

## 4. Pre-Presentation Cache TTL & 10-Pilot Pre-Warm Verification (2026-12-03)

During pre-presentation checks on `main` (`7fc96cd`), 8 of the 10 pilot neighborhood entries in `report_caches` had expired under the previous 24-hour TTL (`REPORT_CACHE_TTL_SECONDS=86400`), causing fallback to un-scored `issue32` records ("Veri yetersiz") on the comparison page.

- **Fix Applied:** Increased default `REPORT_CACHE_TTL_SECONDS` from `86400` (24 hours) to `2592000` (30 days) in `backend/app/core/config.py` and `backend/.env.example`, extended existing `places-v3:rules` cache entries, and pre-warmed all expired pilot reports via `POST /api/v1/places/{id}/report`.
- **Verification:** `pytest tests/test_caching.py` passed (`9 passed`), and all **10/10** pilot neighborhoods (`Kötekli`, `Emirbeyazıt`, `Muslihittin`, `Orhaniye`, `Akyaka`, `Caferağa`, `Bahçelievler`, `Kültür`, `Yenibağlar`, `Görükle`) returned `HTTP 200 OK` with `X-Cache: HIT` under `places-v3:rules`.

---

## 5. Reproduce

```bash
cd backend && .venv/bin/pytest --ignore=tests/test_static_dataset.py -q
cd ../frontend && node scripts/test-scoring.mjs && node scripts/test-navigation.mjs && node scripts/test-report-reading.mjs && npm run build
```
