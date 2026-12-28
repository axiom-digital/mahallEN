import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_PERSONAL_PROFILE,
  PROFILE_PRESETS,
  sanitizePersonalProfile,
} from '../personalProfile.mjs';
import './report/personalMode.css';

const STEPS = [
  { num: '01', short: 'Hane' },
  { num: '02', short: 'Evcil' },
  { num: '03', short: 'Ulaşım' },
  { num: '04', short: 'Bütçe' },
  { num: '05', short: 'Atmosfer' },
  { num: '06', short: 'Öncelik' },
];

const HOUSEHOLD_OPTIONS = [
  { value: 'solo', title: 'Yalnız yaşıyorum', desc: 'Tek kişilik günlük düzen ve pratik yaşam.' },
  { value: 'couple', title: 'Çift olarak', desc: 'İki kişilik denge, sosyal çevre ve konfor.' },
  { value: 'roommates', title: 'Ev arkadaşıyla', desc: 'Paylaşımlı bütçe ve ulaşım / sosyal erişim.' },
  { value: 'family_with_kids', title: 'Çocuklu aile', desc: 'Yaş grubuna göre okul/kreş, park, güvenlik ve deprem.' },
];

const CHILD_AGE_OPTIONS = [
  { value: 'preschool', label: '0–5 yaş (Kreş / Anaokulu)' },
  { value: 'primary_middle', label: '6–14 yaş (İlkokul / Ortaokul)' },
  { value: 'high_school', label: '15–18 yaş (Lise)' },
];

const PET_OPTIONS = [
  { value: 'none', title: 'Evcil hayvanım yok', desc: 'Park/veteriner kriteri eklenmez.' },
  { value: 'dog', title: 'Köpeğim var', desc: 'Yakın park, köpek parkı ve veteriner aranır.' },
  { value: 'cat', title: 'Kedim var', desc: 'Yakın veteriner kliniği ve petshop aranır.' },
];

const COMMUTE_OPTIONS = [
  { value: 'remote_hybrid', title: 'Evden / Hibrit çalışıyorum', desc: 'Ulaşım ağırlığı düşer; kafe, kütüphane ve ortak çalışma alanları öne çıkar.' },
  { value: 'public_transit', title: 'Toplu taşımayla gidiyorum', desc: 'Ulaşım bağlantıları ve hat sayısı yüksek ağırlık alır.' },
  { value: 'private_car', title: 'Özel aracım var', desc: 'Toplu taşıma ağırlığı düşer; otopark ve EV şarj noktaları kontrol edilir.' },
];

const BUDGET_SENSITIVITY_OPTIONS = [
  { value: 'strict', title: 'Bütçem öncelikli', desc: 'Kira ağırlığı artar; bütçeni aşan mahallelerde puan keskin düşer.' },
  { value: 'balanced', title: 'Dengeli', desc: 'Kira tavanınla yaşam kalitesi arasında dengeli puanlama yapılır.' },
  { value: 'flexible_quality', title: 'Bütçem esnek · Kalite önceliğim', desc: 'Pahalı mahalleler ceza almaz; sosyal çevre, güvenlik ve afet öne çıkar.' },
];

const ROOM_OPTIONS = ['any', '1+0', '1+1', '2+1', '3+1', '4+1'];

const ATMOSPHERE_OPTIONS = [
  { value: 'quiet', title: 'Sakin & Sessiz', desc: 'Yoğun bar/gece hayatı senin için uyarı sinyali olarak işlenir.' },
  { value: 'balanced', title: 'Dengeli', desc: 'Ne aşırı kalabalık ne tamamen sessiz; standart denge.' },
  { value: 'lively', title: 'Canlı & Sosyal', desc: 'Kafe, restoran, kültür-sanat ve akşam mekânları artı puan getirir.' },
  { value: 'upscale', title: 'Üst Segment / Nitelikli Çevre', desc: 'Kültür-sanat, spor, yeşil alan, güvenlik ve yüksek talep segmenti öne çıkar.' },
];

const PRIORITY_OPTIONS = [
  { value: 'earthquake', title: 'Deprem güvenliği', desc: 'Sismik PGA ağırlığı artırılır.' },
  { value: 'air_quality', title: 'Hava kalitesi / Alerji', desc: '30 günlük EAQI etkisi güçlendirilir.' },
  { value: 'healthcare_elderly', title: 'Sağlık & Yaşlı erişimi', desc: 'Hastane, klinik, eczane yakınlığı eklenir.' },
  { value: 'sports_outdoors', title: 'Spor & Açık hava', desc: 'Spor salonu, park ve spor tesisleri aranır.' },
  { value: 'walkable_daily', title: 'Yürüme mesafesi ihtiyaç', desc: 'Market, fırın, pazar ve eczane yoğunluğu.' },
];

const DEALBREAKER_OPTIONS = [
  { value: 'over_budget', title: 'Bütçemi %15+ aşmasın', desc: 'Kira tavanını aşarsa kırmızı uyarı verir.' },
  { value: 'high_earthquake_risk', title: 'Yüksek deprem riski olmasın', desc: 'Afet göstergesi düşükse uyarı verir.' },
  { value: 'poor_air_quality', title: 'Hava kalitesi kirli olmasın', desc: 'EAQI 50 üzerindeyse uyarı verir.' },
  { value: 'nightlife_noise', title: 'Gece bar gürültüsü olmasın', desc: '600 m çevrede yoğun bar varsa uyarır.' },
];

export default function PersonalSurveyModal({ open, initialProfile, onClose, onSave }) {
  const [step, setStep] = useState(0);
  const [activePresetId, setActivePresetId] = useState(null);
  const [draft, setDraft] = useState(() => sanitizePersonalProfile(initialProfile) || DEFAULT_PERSONAL_PROFILE);

  useEffect(() => {
    if (open) {
      setDraft(sanitizePersonalProfile(initialProfile) || DEFAULT_PERSONAL_PROFILE);
      setStep(0);
      setActivePresetId(null);
    }
  }, [open, initialProfile]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  function applyPreset(preset) {
    setDraft(sanitizePersonalProfile(preset.profile));
    setActivePresetId(preset.id);
  }

  function toggleArrayValue(field, value, maxItems) {
    setActivePresetId(null);
    setDraft((prev) => {
      const current = prev[field] || [];
      if (current.includes(value)) {
        return { ...prev, label: 'Kişisel Profilim', [field]: current.filter((v) => v !== value) };
      }
      if (maxItems && current.length >= maxItems) {
        return { ...prev, label: 'Kişisel Profilim', [field]: [...current.slice(1), value] };
      }
      return { ...prev, label: 'Kişisel Profilim', [field]: [...current, value] };
    });
  }

  function togglePet(value) {
    setActivePresetId(null);
    setDraft((prev) => {
      if (value === 'none') return { ...prev, label: 'Kişisel Profilim', pets: [] };
      const current = (prev.pets || []).filter((p) => p !== 'none');
      const next = current.includes(value) ? current.filter((p) => p !== value) : [...current, value];
      return { ...prev, label: 'Kişisel Profilim', pets: next };
    });
  }

  function handleSubmit() {
    const clean = sanitizePersonalProfile(draft);
    if (clean) onSave?.(clean);
  }

  return (
    <div
      className="m5-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="m5-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="m5-survey-title"
        data-testid="personal-survey-modal"
      >
        <header className="m5-modal-top">
          <span id="m5-survey-title" className="m5-modal-top-title">
            Kişisel profil · Plus
          </span>
          <button
            type="button"
            className="m5-modal-close"
            onClick={onClose}
            aria-label="Anketi kapat"
          >
            <X size={15} />
          </button>
        </header>

        <div className="m5-modal-presets">
          <span>Hazır senaryo:</span>
          {PROFILE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`m5-preset-pill ${activePresetId === preset.id ? 'is-active' : ''}`}
              onClick={() => applyPreset(preset)}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <nav className="m5-step-rail" aria-label="Anket adımları">
          {STEPS.map((s, idx) => (
            <button
              key={s.num}
              type="button"
              className={`m5-step-tab ${step === idx ? 'is-active' : ''}`}
              onClick={() => setStep(idx)}
            >
              {idx + 1}. {s.short}
            </button>
          ))}
        </nav>

        <div className="m5-modal-body">
          {step === 0 && (
            <>
              <div className="m5-step-heading">
                <h3>Hane yapın nasıl?</h3>
                <p>Evdeki kişi düzeni güvenlik, deprem, okul ve alan önceliklerini kalibre eder.</p>
              </div>
              <div className="m5-opt-grid">
                {HOUSEHOLD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="m5-opt-btn"
                    aria-pressed={draft.household === opt.value}
                    onClick={() => {
                      setActivePresetId(null);
                      setDraft((prev) => ({
                        ...prev,
                        label: 'Kişisel Profilim',
                        household: opt.value,
                        child_ages: opt.value === 'family_with_kids' ? prev.child_ages : [],
                      }));
                    }}
                  >
                    <div className="m5-opt-top">
                      <strong>{opt.title}</strong>
                      <span className="m5-opt-check" aria-hidden="true" />
                    </div>
                    <small>{opt.desc}</small>
                  </button>
                ))}
              </div>

              {draft.household === 'family_with_kids' && (
                <div className="m5-subbox">
                  <span className="m5-subbox-label">Çocuk yaş grubu (birden fazla seçebilirsin)</span>
                  <div className="m5-room-row">
                    {CHILD_AGE_OPTIONS.map((age) => (
                      <button
                        key={age.value}
                        type="button"
                        className="m5-chip-btn"
                        aria-pressed={(draft.child_ages || []).includes(age.value)}
                        onClick={() => toggleArrayValue('child_ages', age.value)}
                      >
                        {age.label}
                      </button>
                    ))}
                  </div>
                  <p className="m5-field-hint">
                    Yakın kreş, ilkokul, ortaokul veya lise kayıtları mesafe bilgisiyle kontrol edilir; akademik başarı iddiası yapılmaz.
                  </p>
                </div>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <div className="m5-step-heading">
                <h3>Evcil hayvanın var mı?</h3>
                <p>Köpek için yakın park, köpek parkı ve veteriner; kedi için veteriner ve petshop taranır.</p>
              </div>
              <div className="m5-opt-grid is-three">
                {PET_OPTIONS.map((opt) => {
                  const pressed =
                    opt.value === 'none'
                      ? (draft.pets || []).length === 0
                      : (draft.pets || []).includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="m5-opt-btn"
                      aria-pressed={pressed}
                      onClick={() => togglePet(opt.value)}
                    >
                      <div className="m5-opt-top">
                        <strong>{opt.title}</strong>
                        <span className="m5-opt-check" aria-hidden="true" />
                      </div>
                      <small>{opt.desc}</small>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="m5-step-heading">
                <h3>Çalışma ve ulaşım düzenin nasıl?</h3>
                <p>Ulaşım ağırlığını ve çevrede aranacak çalışma/otopark noktalarını belirler.</p>
              </div>
              <div className="m5-opt-grid is-three">
                {COMMUTE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="m5-opt-btn"
                    aria-pressed={draft.commute_mode === opt.value}
                    onClick={() => {
                      setActivePresetId(null);
                      setDraft((prev) => ({ ...prev, label: 'Kişisel Profilim', commute_mode: opt.value }));
                    }}
                  >
                    <div className="m5-opt-top">
                      <strong>{opt.title}</strong>
                      <span className="m5-opt-check" aria-hidden="true" />
                    </div>
                    <small>{opt.desc}</small>
                  </button>
                ))}
              </div>

              <div className="m5-subbox">
                <label htmlFor="m5-daily-dest" className="m5-subbox-label">
                  Her gün düzenli gittiğin bir hedef var mı? (İsteğe bağlı)
                </label>
                <input
                  id="m5-daily-dest"
                  type="text"
                  className="m5-input"
                  maxLength={80}
                  placeholder="Örn: Kampüs, Merkez, Otogar, Hastane, Beşiktaş..."
                  value={draft.daily_destination || ''}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setDraft((prev) => ({ ...prev, daily_destination: e.target.value }));
                  }}
                />
                <p className="m5-field-hint">
                  Mahallenin doğrulanmış ulaşım hatları içinde bu hedefin geçip geçmediği kontrol edilir.
                </p>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="m5-step-heading">
                <h3>Konut tipi ve bütçe hassasiyetin</h3>
                <p>
                  Standart raporda yüksek kira her zaman puanı düşürür. Burada kira senin bütçene ve esnekliğine göre değerlendirilir.
                </p>
              </div>
              <div className="m5-opt-grid is-three">
                {BUDGET_SENSITIVITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="m5-opt-btn"
                    aria-pressed={draft.housing.budget_sensitivity === opt.value}
                    onClick={() => {
                      setActivePresetId(null);
                      setDraft((prev) => ({
                        ...prev,
                        label: 'Kişisel Profilim',
                        housing: { ...prev.housing, budget_sensitivity: opt.value },
                      }));
                    }}
                  >
                    <div className="m5-opt-top">
                      <strong>{opt.title}</strong>
                      <span className="m5-opt-check" aria-hidden="true" />
                    </div>
                    <small>{opt.desc}</small>
                  </button>
                ))}
              </div>

              <div className="m5-subbox">
                <span className="m5-subbox-label">Aradığın oda sayısı</span>
                <div className="m5-room-row">
                  {ROOM_OPTIONS.map((rm) => (
                    <button
                      key={rm}
                      type="button"
                      className="m5-chip-btn"
                      aria-pressed={draft.housing.room_type === rm}
                      onClick={() => {
                        setActivePresetId(null);
                        setDraft((prev) => ({
                          ...prev,
                          housing: { ...prev.housing, room_type: rm },
                        }));
                      }}
                    >
                      {rm === 'any' ? 'Fark etmez' : rm}
                    </button>
                  ))}
                </div>

                <label htmlFor="m5-budget-input" className="m5-subbox-label" style={{ marginTop: 4 }}>
                  Aylık kira tavanı · TL (İsteğe bağlı)
                </label>
                <input
                  id="m5-budget-input"
                  type="number"
                  min={1000}
                  max={2000000}
                  step={1000}
                  className="m5-input"
                  placeholder={
                    draft.housing.budget_sensitivity === 'flexible_quality'
                      ? 'Boş bırakabilirsin — yüksek kira ceza olarak yansıtılmaz'
                      : 'Örn: 30000'
                  }
                  value={draft.housing.monthly_budget_tl ?? ''}
                  onChange={(e) => {
                    setActivePresetId(null);
                    const raw = e.target.value;
                    setDraft((prev) => ({
                      ...prev,
                      housing: {
                        ...prev.housing,
                        monthly_budget_tl: raw === '' ? null : Number(raw),
                      },
                    }));
                  }}
                />
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div className="m5-step-heading">
                <h3>Nasıl bir mahalle atmosferi arıyorsun?</h3>
                <p>Aynı mekân verisi (ör. gece hayatı veya yüksek kira segmenti) tercihine göre farklı yorumlanır.</p>
              </div>
              <div className="m5-opt-grid">
                {ATMOSPHERE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="m5-opt-btn"
                    aria-pressed={draft.atmosphere === opt.value}
                    onClick={() => {
                      setActivePresetId(null);
                      setDraft((prev) => ({ ...prev, label: 'Kişisel Profilim', atmosphere: opt.value }));
                    }}
                  >
                    <div className="m5-opt-top">
                      <strong>{opt.title}</strong>
                      <span className="m5-opt-check" aria-hidden="true" />
                    </div>
                    <small>{opt.desc}</small>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <div className="m5-step-heading">
                <h3>Özel öncelikler ve kırmızı çizgiler</h3>
                <p>En fazla 3 öncelik ve ihlal edildiğinde raporun tepesinde uyarı verecek en fazla 2 kırmızı çizgi seç.</p>
              </div>

              <div className="m5-subbox">
                <span className="m5-subbox-label">
                  Özel öncelikler ({(draft.priorities || []).length}/3)
                </span>
                <div className="m5-opt-grid">
                  {PRIORITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="m5-opt-btn"
                      aria-pressed={(draft.priorities || []).includes(opt.value)}
                      onClick={() => toggleArrayValue('priorities', opt.value, 3)}
                    >
                      <div className="m5-opt-top">
                        <strong>{opt.title}</strong>
                        <span className="m5-opt-check" aria-hidden="true" />
                      </div>
                      <small>{opt.desc}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="m5-subbox">
                <span className="m5-subbox-label">
                  Kırmızı çizgilerim — ihlalde uyarı bandı çıkar ({(draft.dealbreakers || []).length}/2)
                </span>
                <div className="m5-opt-grid">
                  {DEALBREAKER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="m5-opt-btn"
                      aria-pressed={(draft.dealbreakers || []).includes(opt.value)}
                      onClick={() => toggleArrayValue('dealbreakers', opt.value, 2)}
                    >
                      <div className="m5-opt-top">
                        <strong>{opt.title}</strong>
                        <span className="m5-opt-check" aria-hidden="true" />
                      </div>
                      <small>{opt.desc}</small>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <footer className="m5-modal-foot">
          <button
            type="button"
            className="m5-btn"
            onClick={() => {
              setDraft(DEFAULT_PERSONAL_PROFILE);
              setActivePresetId(null);
            }}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Sıfırla</span>
          </button>

          <div className="m5-modal-foot-right">
            {step > 0 && (
              <button type="button" className="m5-btn" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft size={13} aria-hidden="true" />
                <span>Önceki</span>
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button type="button" className="m5-btn is-primary" onClick={() => setStep((s) => s + 1)}>
                <span>Sonraki</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="m5-btn is-primary"
                onClick={handleSubmit}
                data-testid="personal-survey-submit"
              >
                <Check size={13} aria-hidden="true" />
                <span>Profili kaydet</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
