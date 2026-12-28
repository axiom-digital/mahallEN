# MahallEN Plus — Ankete Dayalı Kişiselleştirilmiş Rapor (`M5 · Sana Özel`) Tasarım ve Uygulama Rehberi

> **Durum:** Tasarım Onaylandı — Uygulama Başlangıç Dokümanı  
> **Hedef:** SE3003 Final Teslimi (Team Axiom)  
> **Kullanım:** Bu doküman, **MahallEN Plus / Kişiselleştirilmiş Rapor** özelliğinin tüm geliştirme fazlarında (Faz 1 → Faz 2 → Faz 3) ekipçe uyulacak tek referans teknik şartnamesidir.

---

## 1. Vizyon ve Ürün Katmanları (Free vs. MahallEN Plus)

Mevcut 4 standart rapor modu (**`M1 Genel`**, **`M2 Öğrenci`**, **`M3 Aile`**, **`M4 Çalışan`**) **kesinlikle kaldırılmaz** ve ücretsiz katman olarak aynen korunur. Yeni özellik, bunların üzerine eklenen **`M5 · Sana Özel (Plus)`** karar destek katmanıdır.

| Özellik | Misafir & Free Üyeler | MahallEN Plus |
| :--- | :--- | :--- |
| Standart 4 Mod (`M1 Genel`, `M2 Öğrenci`, `M3 Aile`, `M4 Çalışan`) | ✅ Sınırsız & ücretsiz | ✅ Sınırsız |
| Mahalle arama, harita, 30 günlük hava kalitesi, temel karşılaştırma, standart sohbet | ✅ Sınırsız & ücretsiz | ✅ Sınırsız |
| **Kişisel Profil Anketi & `M5 · Sana Özel` Raporu** (dinamik ağırlıklar, özel mekân eşleştirmesi, bütçe esnekliği, kırmızı çizgi uyarıları) | 🔒 Önizleme / 1 ücretsiz deneme hakkı *(Faz 3)* | ✅ Tüm mahallelerde sınırsız & kayıtlı |
| **Kişiye Özel AI Brifingi** ("Senin için özet karar" + "Taşınmadan önce kontrol et") | 🔒 Plus ile açılır *(Faz 3)* | ✅ Açık |
| **`Sana Özel` Mahalle Karşılaştırma & Profilini Bilen `ReportChat`** | 🔒 Plus ile açılır *(Faz 3)* | ✅ Açık |

**İş modeli gerekçesi (Final Jürisi):** Standart 4 mod herkes için aynı olduğundan sunucu önbelleğinden sıfıra yakın maliyetle sunulur (Freemium). Kişiselleştirilmiş rapor ise kullanıcıya özel kriter değerlendirmesi ve kişiye özel LLM sentezi gerektirir; bu yüzden Plus katmanında konumlandırılması gerçek SaaS birim ekonomisiyle doğrudan örtüşür.

---

## 2. Değişmez Tasarım İlkeleri

1. **Mevcut akış bozulmaz:** Misafir kullanıcılar giriş yapmadan mevcut tüm özellikleri kullanmaya devam eder; mevcut backend `pytest` ve frontend skorlama testleri yeşil kalır.
2. **Sıfır halüsinasyon & kural tabanlı puanlama:** Puanlar her zaman şeffaf, deterministik kurallarla gerçek verilerden (OSM, kira örnekleri, PGA deprem verisi, Open-Meteo EAQI, ulaşım hatları, yerel haberler) hesaplanır. LLM asla puan uydurmaz; sadece doğrulanmış bulguları kullanıcının profiline göre yorumlar.
3. **Eksik veri ceza değildir:** Özellikle küçük mahallelerde OSM haritasında veteriner, kreş vb. işlenmemiş olabilir. Harita kaydı bulunmayan bir kriter ana skoru haksız biçimde sıfıra çekmez; *"Harita kayıtlarında 1.5 km içinde kayıt görülmedi — yerinde teyit önerilir"* notuyla şeffaf biçimde gösterilir.
4. **Dürüst eğitim verisi:** İlk aşamada (Faz 1) "iyi okul / akademik başarı" iddiası üretilmez; çocuğun yaş grubuna uygun yakın eğitim kurumlarının varlığı ve yürüme mesafesi kanıtlı olarak sunulur.
5. **Tek profil, her mahallede geçerli:** Kullanıcı anketi bir kez doldurur; profili kaydedilir ve baktığı tüm mahallelerde, karşılaştırma ekranında ve rapordaki asistanda otomatik uygulanır.

---

## 3. Kişisel Profil Anketi ve Veri Şeması (`PersonalProfile`)

Anket, koşullu (branching) yapıda **6 hızlı adımdan** (yaklaşık 40–50 saniye) oluşur. En üstte tek tıkla doldurulabilen **4 Hazır Profil Şablonu** bulunur.

### 3.1. Anket Adımları

1. **Hane Yapısı (`household`)**
   * Seçenekler: `solo` (Yalnız), `couple` (Çift), `roommates` (Ev arkadaşıyla), `family_with_kids` (Çocuklu aile)
   * *Koşullu alt soru (`child_ages`, çoklu seçim — sadece `family_with_kids` ise açılır):*
     * `preschool` — Okul öncesi (0–5 yaş: kreş / anaokulu, oyun parkı, hava kalitesi)
     * `primary_middle` — İlkokul / Ortaokul (6–14 yaş: ilkokul/ortaokul, park, güvenlik)
     * `high_school` — Lise (15–18 yaş: lise, toplu taşıma bağlantısı, kütüphane)
2. **Evcil Hayvan (`pets`, çoklu seçim)**
   * `none` (Yok), `dog` (Köpek — park, köpek parkı, veteriner), `cat` (Kedi — veteriner, petshop)
3. **Çalışma & Ulaşım Düzeni (`commute_mode`)**
   * `remote_hybrid` (Evden / Hibrit — kafe/kütüphane/coworking, gündüz sakinliği; ulaşım ağırlığı düşer)
   * `public_transit` (Toplu taşımayla işe/okula — ulaşım ağırlığı yükselir)
   * `private_car` (Özel araç — ulaşım ağırlığı düşer, otopark & EV şarj istasyonu kontrol edilir)
4. **Konut & Bütçe Hassasiyeti (`housing`)**
   * Oda tipi (`room_type`): `any` | `1+0` | `1+1` | `2+1` | `3+1` | `4+1`
   * Bütçe hassasiyeti (`budget_sensitivity`):
     * `strict` — **Bütçem öncelikli** (kira ağırlığı yüksek, bütçe tavanına göre puanlanır)
     * `balanced` — **Dengeli** (bütçe tavanı varsa ona göre puanlanır)
     * `flexible_quality` — **Bütçem esnek / Önceliğim yaşam kalitesi ve çevre** (yüksek kira cezası kalkar; ağırlık sosyal yaşam, güvenlik, afet ve hava kalitesine kayar)
   * Aylık kira tavanı (`monthly_budget_tl`, opsiyonel sayı — `strict` veya `balanced` seçiliyse önerilir)
5. **Mahalle Atmosferi & Çevre Segmenti (`atmosphere`)**
   * `quiet` — **Sakin & Sessiz** (bar/gece hayatı yoğunluğu uyarı / eksi sinyal olur)
   * `balanced` — **Dengeli**
   * `lively` — **Canlı & Sosyal** (kafe, restoran, bar, kültür-sanat artı puan olur)
   * `upscale` — **Üst Segment / Nitelikli Sosyal Çevre** (kültür-sanat, nitelikli kafe/restoran, spor tesisleri, yeşil alan, düşük olay riski ve yüksek talep gören piyasa segmenti birlikte pozitif değerlendirilir; pahalı kira ceza olmaz)
6. **Özel Hassasiyetler, Kırmızı Çizgiler ve Günlük Hedef**
   * **Özel öncelikler (`priorities`, en fazla 3 seçim):**
     * `earthquake` (Deprem güvenliği önceliğim)
     * `air_quality` (Hava kalitesi / alerji-astım hassasiyeti)
     * `healthcare_elderly` (Sağlık kuruluşlarına & eczaneye yakınlık / yaşlı birey)
     * `sports_outdoors` (Spor salonu & açık hava aktiviteleri)
     * `walkable_daily` (Yürüme mesafesinde market, fırın, günlük ihtiyaçlar)
   * **Kırmızı çizgiler (`dealbreakers`, en fazla 2 seçim):**
     * `over_budget` (Bütçemi %15'ten fazla aşmasın)
     * `high_earthquake_risk` (Yüksek deprem tehlikesi olmasın)
     * `poor_air_quality` (Hava kalitesi hassas/kirli olmasın)
     * `nightlife_noise` (Yakında yoğun bar/gece gürültüsü olmasın)
   * **Günlük gidilen hedef (`daily_destination`, opsiyonel kısa metin):** Örn. `"Kampüs"`, `"Merkez"`, `"Otogar"`, `"Hastane"`, `"Levent"` → Mevcut `routes` güzergâh kayıtlarında doğrudan eşleştirilir.

### 3.2. JSON Veri Şeması (`v1`)

```json
{
  "schema_version": 1,
  "label": "Köpekli Remote Çalışan",
  "household": "couple",
  "child_ages": [],
  "pets": ["dog"],
  "commute_mode": "remote_hybrid",
  "housing": {
    "room_type": "2+1",
    "budget_sensitivity": "flexible_quality",
    "monthly_budget_tl": 55000
  },
  "atmosphere": "upscale",
  "priorities": ["air_quality", "sports_outdoors"],
  "dealbreakers": ["poor_air_quality", "nightlife_noise"],
  "daily_destination": "Merkez"
}
```

### 3.3. Hazır Demo Şablonları (Tek Tıkla Anket Doldurma)

| Şablon Adı | Özet Profil | Demo Değeri |
| :--- | :--- | :--- |
| **Köpekli Remote Çalışan** | Evden çalışma, köpek, sakin atmosfer, bütçe dengeli, hava kalitesi & spor | Veteriner + park + kafe/kütüphane + bar uyarısı gösterir |
| **2 Çocuklu Aile** | Çocuklu (`preschool` + `primary_middle`), özel araç, sakin, deprem & sağlık hassasiyeti | Kreş + ilkokul/ortaokul + oyun parkı + hava kalitesi + otopark gösterir |
| **Konfor & Prestij Odaklı** | `flexible_quality` bütçe, `upscale` atmosfer, spor & hava kalitesi | Pahalı mahallenin haksız yere düşük puan almamasını kanıtlar |
| **Bütçe Odaklı Öğrenci** | Ev arkadaşıyla, `1+1`, `strict` bütçe (20.000 TL), toplu taşıma, canlı sosyal hayat, hedef: `"Kampüs"` | Aynı mahallede iki farklı profilin skor farkını anında gösterir |

---

## 4. Genişletilmiş Veri Havuzu (OSM POI & Okul Sınıflandırması)

Mevcut `backend/app/services/place_geography.py` tek bir OSM 0.6 harita bbox çağrısıyla çevredeki tüm düğüm/yolları zaten indiriyor. Ekstra API maliyeti oluşturmadan yakalanan mekân tipleri genişletilir.

### 4.1. Eklenecek OSM Etiketleri

* **Evcil hayvan:** `amenity=veterinary`, `leisure=dog_park`, `shop=pet`
* **Eğitim & Çocuk:** `amenity=kindergarten`, `amenity=childcare`, `amenity=school`, `amenity=college`, `amenity=university` *(mevcut `playground` zaten var)*
* **Sağlık:** `amenity=hospital` *(mevcut `clinic`, `doctors`, `pharmacy` zaten var)*
* **Araç & Çalışma:** `amenity=parking`, `amenity=charging_station`, `office=coworking` / `amenity=coworking_space`
* **Spor & Açık Hava:** `leisure=swimming_pool`, `leisure=pitch` *(mevcut `park`, `sports_centre`, `fitness_centre` zaten var)*

### 4.2. Türkçe Okul Kademesi Sınıflandırıcısı (Kural Tabanlı)

OSM'deki `school` / `kindergarten` / `childcare` kayıtlarına opsiyonel `subkind` alanı eklenir:
* `preschool`: `type in {"kindergarten", "childcare"}` veya isimde `anaokulu | kreş | gündüz bakımevi | çocuk evi`
* `primary`: isimde `ilkokul | ilköğretim`
* `middle`: isimde `ortaokul`
* `high`: isimde `lise | anadolu lisesi | fen lisesi | mesleki ve teknik | imam hatip lisesi`
* `general_school`: yukarıdakilerle eşleşmeyen `kolej | okulları | eğitim kurumu` vb. (ilkokul/ortaokul/lise aramalarında şeffaf notla yardımcı eşleşme olarak listelenir)

### 4.3. Mesafe ve Eski Rapor Backfill Stratejisi

* Her POI için mahalle referans koordinatından (`place.location` veya hazard grid noktası) **Haversine mesafesi (`distance_m`)** hesaplanır.
* Mevcut 5 Muğla pilot raporu ve eski cache kayıtlarında yeni POI kategorileri eksikse, tıpkı `places.py` içindeki `_ensure_air_quality` gibi **tek seferlik arka plan zenginleştirmesi (`_ensure_lifestyle_pois`)** yapılarak cache'e kaydedilir (tekrar tekrar Overpass/OSM sorgusu atılmaz).

---

## 5. Şeffaf Puanlama Motoru (`personal_scoring.py`)

### 5.1. Katman 1 — Dinamik 5 Kategori Ağırlıkları

Başlangıç temel ağırlıkları (`Genel`: Kira 32, Sosyal 28, Güvenlik 20, Afet 10, Ulaşım 10) kullanıcının profiline göre kalibre edilir ve toplamı tekrar **100**'e normalize edilir:

* **Bütçe Hassasiyeti & Kişisel Kira Skoru:**
  * Kullanıcı `monthly_budget_tl` girdiyse, seçtiği oda tipinin (yoksa oda-normalize 1+1 eşdeğerinin) medyan kirası **genel Türkiye referansı yerine kullanıcının kendi bütçesiyle** kıyaslanır (`budgetScore(medyan, kullanıcı_bütçesi)`). Böylece 100.000 TL bütçeli kullanıcı için 70.000 TL kira yüksek puan alır.
  * `budget_sensitivity == "strict"` → Kira ağırlığı **+10** (yaklaşık %35–40 bandı).
  * `budget_sensitivity == "flexible_quality"` → Kira ağırlığı **%0–5** seviyesine indirilir; açılan ağırlık **Sosyal Yaşam, Güvenlik, Afet** kategorilerine dağıtılır.
* **Ulaşım Modu:**
  * `public_transit` → Ulaşım ağırlığı **+18**.
  * `private_car` veya `remote_hybrid` → Ulaşım ağırlığı **%5–8** bandına çekilir.
* **Hane & Çocuk:**
  * `family_with_kids` → Güvenlik **+8**, Afet **+10**; `high_school` varsa Ulaşım **+8**.
* **Atmosfer:**
  * `lively` veya `upscale` → Sosyal Yaşam **+8** (ve `upscale` için Güvenlik **+6**).
  * `quiet` → Güvenlik **+6**, Sosyal Yaşam ağırlığı dengelenir.
* **Özel Öncelikler:**
  * `earthquake` → Afet **+12**.
  * `air_quality` / `healthcare_elderly` / `preschool` → Mevcut Open-Meteo **EAQI yüzde çarpanı** güçlendirilir (`families` veya özel yüksek hassasiyet profiliyle).

### 5.2. Katman 2 — Kanıtlı Kişisel Kriter Kartları (`criteria_cards`)

Kullanıcının profilinde aktif olan her ihtiyaç için ayrı bir kriter kartı üretilir. Her kart şunları içerir:
* `id`, `title`, `status` (`strong` | `moderate` | `weak` | `warning` | `no_data`), `score` (`0–100` veya `null`), `summary` (1 cümle Türkçe açıklama), `evidence` (en yakın 3–5 gerçek mekânın adı, türü ve metre mesafesi).

Örnek kriter kartları:
* **Köpek Dostu Yaşam (`dog`):** 1.2 km içinde park / köpek parkı + 1.5 km içinde veteriner/petshop mesafe puanı.
* **Kedi Bakımı (`cat`):** 1.5 km içinde veteriner + petshop erişimi.
* **Çocuk & Eğitim (`preschool` / `primary_middle` / `high_school`):** Seçili yaş grubuna uyan okul/kreş + oyun parkı / kütüphane + mesafe.
* **Uzaktan Çalışma Ortamı (`remote_hybrid`):** Kafe + kütüphane + coworking + gündüz/gece sakinlik dengesi.
* **Araç & Park (`private_car`):** Yakında otopark ve varsa EV şarj istasyonu kayıtları.
* **Atmosfer Uyumu (`quiet` / `lively` / `upscale`):**
  * `quiet`: 400 m içinde bar/pub/gece kulübü sayısı 0 ise yüksek puan; 3+ ise `warning` kartı.
  * `upscale`: Kültür-sanat + nitelikli yeme-içme/kafe + spor/park çeşitliliği + güvenlik dengesi (pahalı kira burada pozitif/nötr segment sinyali olarak açıklanır).
* **Sağlık & Yaşlı Erişimi (`healthcare_elderly`):** Hastane, ASM/klinik, eczane yakınlığı + hava kalitesi.
* **Spor & Açık Hava (`sports_outdoors`):** Spor salonu, spor alanı, yüzme havuzu, park.
* **Günlük Hedef Bağlantısı (`daily_destination`):** Mevcut `routes` kayıtlarında kullanıcının yazdığı hedef adına göre eşleşen hatların listesi.

### 5.3. Katman 3 — Bütünleşik `Sana Özel Puan` ve Kırmızı Çizgi Uyarıları

* **Tek Kişisel Puan (0–100):**
  * Dinamik ağırlıklı 5 kategori puanı (**%70** ağırlık) + `score != null` olan aktif kişisel kriter kartlarının ortalaması (**%30** ağırlık) birleştirilir; ardından hava kalitesi (`EAQI`) kişisel düzeltmesi uygulanır.
  * Eğer bir kriterde OSM verisi hiç yoksa (`status: "no_data"`, `score: null`), o kart ortalamaya `0` olarak katılmaz — sadece şeffaf bilgilendirme kartı olarak gösterilir.
  * Eğer hiç kriter kartı puanlanamıyorsa (ör. sadece bütçe + atmosfer seçildiyse) %100 dinamik 5 kategori skoru kullanılır.
* **Kırmızı Çizgi Uyarıları (`warnings[]`):**
  * `over_budget`: Mahalle seçili oda medyanı > `monthly_budget_tl * 1.15` ise uyarı bandı.
  * `high_earthquake_risk`: Afet puanı `< 45` (yüksek PGA) ise uyarı bandı.
  * `poor_air_quality`: 30 günlük EAQI `> 50` (Hassas/Kirli) ise uyarı bandı.
  * `nightlife_noise`: 500 m içinde `>= 3` bar/pub/gece kulübü varsa uyarı bandı.

---

## 6. Faz Bazlı Uygulama Yol Haritası

Her fazın sonunda sistem **bağımsız olarak çalışır, test edilir ve demo yapılabilir** durumda olur.

### Faz 1 — Çekirdek Kişiselleştirme Motoru ve `M5 · Sana Özel` Arayüzü *(Tamamlandı)*
> *Hedef: Login olmadan `localStorage` profiliyle uçtan uca çalışan kişisel anket, genişletilmiş POI havuzu, kişisel skorlama ve rapor sekmesi.*

**Backend Görevleri:**
- [x] `backend/app/services/place_geography.py`: Yeni OSM POI etiketlerini (veteriner, dog_park, pet, kindergarten, childcare, hospital, parking, charging_station, coworking, swimming_pool, pitch), okul kademesi sınıflandırıcısını ve `distance_m` alanını ekle.
- [x] `backend/app/api/routes/places.py`: Eski/pilot cache raporları için tek seferlik `_ensure_lifestyle_pois` backfill mekanizması ekle.
- [x] `backend/app/schemas/personal.py`: `PersonalProfile` ve `PersonalizedAssessmentResponse` Pydantic v2 şemalarını tanımla.
- [x] `backend/app/services/personal_scoring.py`: Dinamik ağırlık, bütçe hassasiyeti/üst segment kuralı, kriter kartları, günlük hedef hat eşleştirmesi, kırmızı çizgi uyarıları ve bütünleşik skor hesabını yaz.
- [x] `backend/app/api/routes/places.py`: `POST /api/v1/places/{identity}/personalized` endpoint'ini ekle (cache'li temel raporu alıp anında kişisel değerlendirme döner).
- [x] `backend/tests/test_personal_scoring.py`: Köpekli kullanıcı, okul kademeleri, bütçe esnek/prestijli mahalle, eksik OSM verisi (cezasız nötr), kırmızı çizgi uyarıları ve günlük hedef eşleştirmesi için kapsamlı unit + API testleri yaz.

**Frontend Görevleri:**
- [x] `frontend/src/personalProfile.mjs`: `PersonalProfile` varsayılanları, `localStorage` saklama/okuma, 4 hazır demo şablonu ve profil özeti yardımcılarını yaz.
- [x] `frontend/src/components/PersonalSurveyModal.jsx`: 6 adımlı koşullu anket sihirbazı + üstte tek tıkla 4 hazır şablon + profili düzenle/sıfırla akışı.
- [x] `frontend/src/components/report/PersonalizedPanel.jsx`: `M5 · Sana Özel` paneli (kişisel puan göstergesi, kırmızı çizgi uyarı bantları, ağırlık dağılımı kıyaslaması, kanıtlı kriter kartları ve mesafeli mekân listesi, profili düzenle butonu).
- [x] `frontend/src/components/report/NeighborhoodGuide.jsx` & `AssessedReport.jsx`: `MODE_DEFS` içine **`M5 · Sana Özel`** sekmesini ekle; profil yoksa anketi açtır, varsa `POST /places/{id}/personalized` ile sonucu göster.
- [x] `frontend/src/services/places.js`: `fetchPersonalizedReport(identity, profile)` API istemcisini ekle.

---

### Faz 2 — AI Kişisel Brifing, Karşılaştırma ve Profilini Bilen Asistan
> *Hedef: Kişiselleştirmeyi uygulamanın tüm akıllı yüzeylerine (AI özet, Karşılaştırma, Chat) yaymak.*

**Görevler:**
- [ ] **Kişiye Özel Gemini Brifingi:** `backend/app/services/personal_briefing.py` — Mahalle özeti + `PersonalProfile` + bulunan kriter kartları/uyarılarla Gemini'den 1 paragraflık **"Senin için karar özeti"** ve 3–4 maddelik **"Taşınmadan önce mutlaka kontrol et"** listesi üret; mevcut `validate_narrative` benzeri halüsinasyon kontrolünden geçir ve `(place_id, profile_hash)` anahtarıyla `ReportCache`'te sakla (API müsait değilse deterministik kural tabanlı Türkçe özet fallback'i dönsün).
- [ ] **Karşılaştırma Ekranı (`ComparisonView.jsx` & `CompareOverview.jsx`):** Mevcut profil seçeneklerine **`Sana Özel`** modunu ekle; iki mahalleyi kullanıcının profiline göre yan yana puanlayıp *"Senin profiline göre A mahallesi B'den +X puan daha uygun"* özetini ve kriter bazlı farklarını göster.
- [ ] **Kişiselleştirilmiş Rapor Asistanı (`ReportChat.jsx` & `backend/app/services/report_chat.py`):** Sohbet isteğine opsiyonel `personal_profile` nesnesi ekle; asistan kullanıcının köpeğini, çocuk yaşını, bütçesini ve kırmızı çizgilerini bağlam olarak bilip kişiselleştirilmiş, kaynaklı cevaplar versin.
- [ ] Faz 2 için backend + frontend otomatik testlerini ekle.

---

### Faz 3 — Kullanıcı Hesabı ve Gerçek `MahallEN Plus` Katmanı
> *Hedef: Gerçek Authentication + Authorization (`free` vs `plus`), profilin DB'de kalıcı saklanması ve sunumda 1 saniyede çalışan Demo Hesapları.*

**Görevler:**
- [ ] **Veritabanı Modelleri:** `backend/app/models/user.py` — `User` (`id`, `email`, `name`, `password_hash`, `plan: free | plus`, `personal_profile_json`, `free_personal_uses`, `created_at`) ve `UserSession` (`token_hash`, `user_id`, `expires_at`) tabloları (SQLite + PostgreSQL uyumlu, harici ağır bağımlılık gerektirmez).
- [ ] **Auth & Plan API (`backend/app/api/routes/auth.py`):**
  * `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
  * `PUT /api/v1/me/profile` (anket profilini DB'ye kaydet & `localStorage` ile senkronize et)
  * `POST /api/v1/me/upgrade` (simüle edilmiş **MahallEN Plus** yükseltme / demo plan geçişi)
- [ ] **Sunum İçin Tek Tıkla Demo Hesapları:** Uygulama başlarken (`seed_service.py`, dev/demo ortamında) iki hazır hesap seed edilir:
  * `demo-free@mahallen.app` (`plan: "free"`, anket boş)
  * `demo-plus@mahallen.app` (`plan: "plus"`, örnek profil kayıtlı)
  * Login modalında tek tıkla **`Demo Free ile Gir`** ve **`Demo Plus ile Gir`** butonları bulunur (gerçek login endpoint'ini çağırır, sunumda şifre yazma derdini sıfırlar).
- [ ] **Gerçek Backend Yetki Kontrolü:** `POST /api/v1/places/{identity}/personalized` endpoint'i kullanıcının `plan` değerini ve ücretsiz deneme hakkını (`free_personal_uses < 1`) kontrol eder; hak dolduysa kilitli önizleme + `MahallEN Plus` yükseltme ekranı gösterir.
- [ ] **Frontend Auth & Paywall UI:** Üst barda kullanıcı menüsü (`Free` / `Plus` rozeti), sade Login/Register modalı + Demo hızlı giriş butonları ve şık **MahallEN Plus** yükseltme kartı.
- [ ] Auth, yetki kontrolü (403/preview), demo hesap seed ve profil senkronizasyon testlerini yaz.

---

## 7. Kabul Kriterleri (Definition of Done) ve Final Demo Akışı

### Teknik Doğrulama
1. **Backend:** `cd backend && python -m pytest -q` → Tüm mevcut testler + yeni kişiselleştirme, AI fallback ve auth testleri hatasız geçer.
2. **Frontend:** `cd frontend && npm run build` ve mevcut `node scripts/test-*.mjs` testleri hatasız geçer.
3. **Regresyon:** Misafir kullanıcı akışında `M1 Genel`, `M2 Öğrenci`, `M3 Aile`, `M4 Çalışan` skorları ve rapor ekranı tek bir piksel/puan kaybı olmadan çalışmaya devam eder.

### 90 Saniyelik Final Sunumu Demo Senaryosu
1. **Free Katman (0–15 sn):** Bir mahalle raporu misafir olarak açılır; mevcut 4 standart mod (`M1–M4`) gösterilir.
2. **Tek Tıkla Giriş & Anket (15–45 sn):** `M5 · Sana Özel` sekmesine tıklanır → `Demo Free` ile 1 saniyede giriş yapılır → Hazır şablondan *"Köpekli Remote Çalışan"* seçilip 1–2 tercih jüri önünde değiştirilir → İlk ücretsiz hakla kişisel skor, veteriner/park mesafe kartları ve kişisel AI brifingi gösterilir.
3. **Bütçe Esnekliği Farkı (45–65 sn):** Tek tıkla *"Konfor & Prestij Odaklı"* şablonuna geçilir; pahalı bir mahallenin standart raporda kira yüzünden düşük kalırken, bütçesi esnek kullanıcıda nasıl hak ettiği yüksek puanı aldığı canlı kanıtlanır.
4. **MahallEN Plus Yükseltme & Karşılaştırma (65–90 sn):** İkinci mahallede / Karşılaştırma ekranında `MahallEN Plus` kilidi görülür → Tek tıkla **"Plus'a Geç (Demo)"** denir → İki mahalle kişisel profile göre kıyaslanır ve `ReportChat`'te asistanın kullanıcı profilini tanıyarak cevap verdiği gösterilir.
