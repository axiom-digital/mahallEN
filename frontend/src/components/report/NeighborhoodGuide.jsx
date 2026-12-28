import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Link2,
  Printer,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { comparePath, navigate, reportPath } from '../../navigation.mjs';
import { profiles } from '../../scoring.mjs';
import { connections, prettyDate, safetyStories } from './reportReading.mjs';
import { activeAirImpact, statusTone } from './AirQualityCard';
import './neighborhoodGuide.css';
import './personalMode.css';

export function DestinationList({ routes, limit }) {
  const stops = connections(routes);
  const visible = limit ? stops.slice(0, limit) : stops;
  if (!visible.length) {
    return (
      <p>
        {routes.length
          ? 'Hat kayıtları var; durak sırası için tüm güzergâhları aç.'
          : 'Bu mahalle için doğrulanmış bir hat güzergâhı bulunamadı.'}
      </p>
    );
  }
  return (
    <ul className="guide-stops">
      {visible.map((stop) => (
        <li key={stop.name}>
          <span>{stop.name}</span>
          <small>{stop.lines.join(' · ')}</small>
        </li>
      ))}
    </ul>
  );
}

/** Smoothly rolls integer numbers on the OLED readout */
function useAnimatedScore(target) {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    if (target == null || !Number.isFinite(target)) {
      prevRef.current = target;
      setDisplay(null);
      return undefined;
    }
    const startVal = Number.isFinite(prevRef.current) ? prevRef.current : 0;
    prevRef.current = target;
    if (startVal === target) {
      setDisplay(target);
      return undefined;
    }
    const duration = 360;
    const startTime = performance.now();
    let frameId;
    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + (target - startVal) * eased));
      if (t < 1) frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target]);

  return display;
}

const CHANNELS = [
  { id: 'rent_cost', weightKey: 'rent', code: '01', short: 'KİR', label: 'Kira', title: 'Maliyet & Kira' },
  { id: 'social_life', weightKey: 'social', code: '02', short: 'YAŞ', label: 'Yaşam', title: 'Sosyal Yaşam' },
  { id: 'safety_news', weightKey: 'news', code: '03', short: 'GÜN', label: 'Gündem', title: 'Yerel Gündem' },
  { id: 'transportation', weightKey: 'transport', code: '04', short: 'ULA', label: 'Ulaşım', title: 'Ulaşım' },
  { id: 'earthquake_hazard', weightKey: 'hazard', code: '05', short: 'DEP', label: 'Deprem', title: 'Deprem Verisi' },
];

const MODE_DEFS = [
  { key: 'general', code: 'M1', label: 'Genel', title: 'Genel Yaşam Puanı', verdictKey: null },
  { key: 'student', code: 'M2', label: 'Öğrenci', title: 'Öğrenci Uyumu', verdictKey: 'student_verdict' },
  { key: 'family', code: 'M3', label: 'Aile', title: 'Aile Uyumu', verdictKey: 'family_verdict' },
  { key: 'professional', code: 'M4', label: 'Çalışan', title: 'Çalışan Uyumu', verdictKey: 'professional_verdict' },
  { key: 'personal', code: 'M5', label: 'Sana Özel', title: 'Sana Özel Uyum', verdictKey: null, isPlus: true },
];

export default function NeighborhoodGuide({
  report,
  date,
  activeMode = 'general',
  setActiveMode,
  onBack,
  openCategory,
  handleShareLink,
  copiedLink,
  onReloadReport,
  refreshing,
  onOpenAirQuality,
  personalProfile = null,
  personalizedData = null,
  onSelectPersonalMode,
}) {
  const [focusedChannel, setFocusedChannel] = useState(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const { assessment, evidence_report: evidence } = report;
  const briefing = assessment.briefing || {};
  const narrative = report.ai_report || {};
  const news = evidence.categories.find((c) => c.id === 'safety_news')?.items || [];
  const safety = safetyStories(news);
  const latest = safety[0];
  const routes = briefing.routes || [];
  const venues = briefing.venues || [];
  const hazardVal = briefing.hazard?.value;
  const airQuality = briefing.air_quality?.eaqi_avg != null ? briefing.air_quality : report.air_quality;
  const airImpact = assessment.air_quality_impact || report.air_quality_impact || null;
  const activeAqImpact =
    activeMode === 'personal' && personalizedData?.air_quality_impact
      ? {
          label: 'Sana özel uyum',
          pct: personalizedData.air_quality_impact.pct,
          pctLabel: personalizedData.air_quality_impact.pct_label,
          base: personalizedData.air_quality_impact.base,
          delta: personalizedData.air_quality_impact.delta,
          final: personalizedData.air_quality_impact.final,
        }
      : activeAirImpact(airImpact, activeMode);
  const score = (key) => {
    if (activeMode === 'personal' && personalizedData?.effective_category_scores) {
      const val = personalizedData.effective_category_scores[key];
      if (val !== undefined) return val;
    }
    return assessment.categories.find((c) => c.category === key)?.score ?? null;
  };

  const rentGroups = (briefing.rent_types || [])
    .filter((g) => g.median != null)
    .sort((a, b) => b.sample_count - a.sample_count);
  const primaryRent = rentGroups[0];

  const modeScores = {
    general: assessment.overall_score ?? null,
    student: report.suitability?.students ?? null,
    family: report.suitability?.families ?? null,
    professional: report.suitability?.professionals ?? null,
    personal: personalizedData?.overall_score ?? null,
  };

  const currentModeDef = MODE_DEFS.find((m) => m.key === activeMode) || MODE_DEFS[0];
  const currentWeights =
    currentModeDef.key === 'personal' && personalizedData?.weights
      ? {
          rent: personalizedData.weights.rent_cost ?? 0,
          social: personalizedData.weights.social_life ?? 0,
          news: personalizedData.weights.safety_news ?? 0,
          hazard: personalizedData.weights.earthquake_hazard ?? 0,
          transport: personalizedData.weights.transportation ?? 0,
        }
      : profiles[currentModeDef.key]?.weights || profiles.general.weights;
  const focusedDef = CHANNELS.find((ch) => ch.id === focusedChannel) || null;

  const targetReadout = focusedDef ? score(focusedDef.id) : modeScores[currentModeDef.key];
  const animatedReadout = useAnimatedScore(targetReadout);

  const generalBase = modeScores.general;
  const modeDelta =
    !focusedDef &&
    currentModeDef.key !== 'general' &&
    targetReadout != null &&
    generalBase != null
      ? targetReadout - generalBase
      : null;

  const activeVerdictText =
    currentModeDef.key === 'personal'
      ? personalizedData?.verdict_summary ||
        (personalProfile
          ? 'Kişisel profilin bu mahallenin verileriyle eşleştiriliyor...'
          : 'M5 · Sana Özel profilini oluşturduğunda mahalle senin bütçene, hane düzenine ve yakın nokta ihtiyaçlarına göre yeniden puanlanır.')
      : currentModeDef.key === 'general'
        ? assessment.score_explanation ||
          `${assessment.coverage}/5 başlıkta doğrulanmış kaynaklarla hesaplanan mahalle özeti.`
        : narrative[currentModeDef.verdictKey] ||
          assessment.score_explanation ||
          'Bu profil için kaynaklı değerlendirme özeti.';

  const ledgerFacts = {
    rent_cost: primaryRent
      ? `${primaryRent.rooms} ortanca ${Number(primaryRent.median).toLocaleString('tr-TR')} TL · ${primaryRent.sample_count} ilan`
      : 'Karşılaştırılabilir ilan sınırlı',
    social_life: venues.length
      ? `${venues.length} doğrulanmış mekân ve günlük nokta`
      : 'Konumu doğrulanmış mekân kaydı yok',
    safety_news: latest
      ? `${prettyDate(latest.date)} tarihli yerel olay kaydı`
      : news.length
        ? `${news.length} yerel başlık · asayiş olayı yok`
        : 'Olumsuz asayiş haberi kayda geçmedi',
    transportation: routes.length
      ? `${routes.length} doğrulanmış hat bağlantısı`
      : 'Resmî hat çizelgesi bulunamadı',
    earthquake_hazard:
      hazardVal != null
        ? `Bölgesel grid ${hazardVal} g PGA tahmini`
        : 'Yakın PGA grid kaydı bulunamadı',
  };

  const specSpecs = [
    ['KİRA ORTANCA', primaryRent ? `${Number(primaryRent.median).toLocaleString('tr-TR')} TL (${primaryRent.rooms})` : 'Veri sınırlı'],
    ['KAYITLI MEKÂN', venues.length ? `${venues.length} nokta` : 'Kayıt yok'],
    ['TOPLU TAŞIMA', routes.length ? `${routes.length} hat` : 'Hat yok'],
    ['SİSMİK PGA', hazardVal != null ? `${hazardVal} g` : 'Grid yok'],
  ];

  return (
    <div className="neighborhood-guide">
      {/* TEENAGE ENGINEERING INSPIRED TECHNICAL SPEC BAR */}
      <div className="te-specbar">
        <div className="te-specbar-left">
          {onBack && (
            <a href="/" onClick={onBack} className="te-back no-print">
              <ArrowLeft size={13} aria-hidden="true" />
              <span>ARAMAYA DÖN</span>
            </a>
          )}
          <span className="te-spec-tag">SAHA RAPORU // {report.city.toLocaleUpperCase('tr-TR')}</span>
        </div>
        <div className="te-specbar-right">
          <span>İLÇE: {report.district.toLocaleUpperCase('tr-TR')}</span>
          <span className="te-dot" aria-hidden="true" />
          <span>KAYNAK: {date.toLocaleUpperCase('tr-TR')}</span>
          <span className="te-dot is-live" aria-hidden="true" />
          <span>KAPSAM: {assessment.coverage}/5</span>
        </div>
      </div>

      {/* ARCHITECTURAL SPLIT HERO: TE FIELD SHEET LEFT + TE TX/OP FIELD ANALYZER RIGHT */}
      <section className="te-hero">
        <div className="te-hero-sheet">
          <div>
            <div className="te-index-row">
              <span>BÖLGE KİMLİĞİ</span>
              <span>NO. {String(report.slug || '').slice(0, 6).toUpperCase()}</span>
            </div>

            <h1 className="te-title">
              {report.name}
              <span>.</span>
            </h1>

            {/* Crisp 4-cell technical telemetry micro-table (+ full-width air quality telemetry when present) */}
            <dl className="te-telemetry">
              {specSpecs.map(([k, v]) => (
                <div key={k} className="te-telemetry-cell">
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              {airQuality?.eaqi_avg != null && (
                <div className="te-telemetry-cell is-wide" data-testid="air-quality-telemetry">
                  <dt>HAVA KALİTESİ</dt>
                  <dd className="te-aq-row">
                    <span className="te-aq-main">
                      <span className={`te-aq-dot ${statusTone(airQuality.status_level)}`} aria-hidden="true" />
                      {airQuality.status_label}
                      {activeAqImpact && activeAqImpact.pct !== 0 ? ` (${activeAqImpact.pctLabel})` : ''}
                    </span>
                    {onOpenAirQuality && (
                      <button
                        type="button"
                        className="te-aq-open no-print"
                        onClick={onOpenAirQuality}
                      >
                        <span>Detay</span>
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </button>
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="te-verdict-block" key={currentModeDef.key}>
            <div className="te-verdict-label">
              <span className="te-pip" aria-hidden="true" />
              <span>{currentModeDef.code} // {currentModeDef.title}</span>
            </div>
            <p>{activeVerdictText}</p>
            {currentModeDef.key === 'personal' &&
              Array.isArray(personalizedData?.criteria_cards) &&
              personalizedData.criteria_cards.length > 0 && (
                <div className="m5-hero-summary">
                  <ul className="m5-hero-checks" aria-label="Kişisel kriter etkileri">
                    {personalizedData.criteria_cards.slice(0, 5).map((card) => (
                      <li key={card.id}>
                        <span className={`m5-status-dot is-${card.status}`} aria-hidden="true" />
                        <span className="m5-hero-check-name">{card.title}</span>
                        <b
                          className={
                            card.point_impact > 0
                              ? 'is-pos'
                              : card.point_impact < 0
                                ? 'is-neg'
                                : ''
                          }
                        >
                          {card.point_impact !== 0
                            ? `${card.point_impact > 0 ? '+' : ''}${card.point_impact}`
                            : '—'}
                        </b>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="m5-hero-jump no-print"
                    onClick={() => {
                      document.getElementById('m5-personal-section')?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                  >
                    <span>Kriter dökümü ve yakın noktalar</span>
                    <ArrowUpRight size={12} aria-hidden="true" />
                  </button>
                </div>
              )}
          </div>

          <div className="te-actions no-print">
            <button
              type="button"
              onClick={() => navigate(comparePath(report.slug), { returnTo: reportPath(report.slug) })}
            >
              <Scale size={13} aria-hidden="true" />
              <span>Karşılaştır</span>
            </button>
            <button type="button" onClick={handleShareLink}>
              <Link2 size={13} aria-hidden="true" />
              <span>{copiedLink ? 'Kopyalandı' : 'Paylaş'}</span>
            </button>
            <button type="button" onClick={() => window.print()}>
              <Printer size={13} aria-hidden="true" />
              <span>Yazdır</span>
            </button>
            {onReloadReport && (
              <button
                type="button"
                onClick={onReloadReport}
                disabled={refreshing}
                title="Önbelleği atlayıp raporu sıfırdan yeniden analiz et"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Yenile</span>
              </button>
            )}
          </div>
        </div>

        {/* RIGHT: TE FIELD ANALYZER DECK (OLED Spectrum Faders + 4 Mechanical Keycaps) */}
        <section className="te-analyzer" aria-label="Mahalle profil ve spektrum analizörü">
          <div className="te-analyzer-head">
            <div className="te-analyzer-brand">
              <span className="te-led-live" aria-hidden="true" />
              <b>FIELD ANALYZER</b>
              <small>M-05</small>
            </div>
            <span className="te-analyzer-serial">
              {focusedDef
                ? `KANAL ${focusedDef.code} // AĞIRLIK %${currentWeights[focusedDef.weightKey]}`
                : `MOD ${currentModeDef.code} // ${currentModeDef.label.toLocaleUpperCase('tr-TR')}`}
            </span>
          </div>

          {/* Pitch-Black TE OLED Display with Live Numeric Readout + 5 Motorized Spectrum Faders */}
          <div className="te-oled" aria-live="polite">
            <div className="te-oled-readout-pane">
              <div>
                <span className="te-oled-tag">
                  {focusedDef ? `KANAL ${focusedDef.code} · ÖLÇÜM` : `${currentModeDef.code} · AKTİF SKOR`}
                </span>
                <strong className="te-oled-name">
                  {focusedDef ? focusedDef.title : currentModeDef.title}
                </strong>
              </div>

              <div className="te-oled-digits-row">
                <div
                  className="te-oled-digits"
                  data-testid={focusedDef ? undefined : 'overall-score'}
                >
                  {animatedReadout ?? '—'}
                  <small>/100</small>
                </div>

                {modeDelta !== null && modeDelta !== 0 && (
                  <span className={`te-oled-delta ${modeDelta > 0 ? 'is-pos' : 'is-neg'}`}>
                    {modeDelta > 0 ? `+${modeDelta}` : modeDelta} GENEL
                  </span>
                )}
              </div>

              <div className="te-oled-foot">
                <span>
                  {focusedDef
                    ? `${currentModeDef.label} profilinde ağırlık: %${currentWeights[focusedDef.weightKey]}`
                    : currentModeDef.key === 'personal' && personalizedData
                      ? `Temel ${personalizedData.base_weighted_score ?? '—'} · Kriterler ${personalizedData.criteria_total_delta_label || '0 puan'}${
                          activeAqImpact && activeAqImpact.pct !== 0 ? ` · Hava ${activeAqImpact.pctLabel}` : ''
                        }`
                      : `Yaşam %${currentWeights.social} · Kira %${currentWeights.rent} · Ulaşım %${currentWeights.transport}${
                          activeAqImpact && activeAqImpact.pct !== 0 ? ` · Hava ${activeAqImpact.pctLabel}` : ''
                        }`}
                </span>
                {focusedDef && (
                  <button
                    type="button"
                    className="te-oled-inspect no-print"
                    onClick={() => openCategory(focusedDef.id)}
                  >
                    Kanıtları aç <ArrowUpRight size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* 5 Vertical Motorized Fader / Spectrum Columns inside OLED */}
            <div className="te-spectrum" role="group" aria-label="Kategori spektrum sütunları">
              {CHANNELS.map((ch, idx) => {
                const cScore = score(ch.id);
                const weightPct = currentWeights[ch.weightKey] || 0;
                const isSelected = focusedChannel === ch.id;
                const barHeight = mounted && cScore != null ? `${Math.max(6, cScore)}%` : '0%';
                // Weight marker position shows how heavily the active profile weighs this channel
                const weightMarkerBottom = mounted ? `${Math.min(94, Math.max(8, weightPct * 2.1))}%` : '8%';

                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`te-fader-col ${isSelected ? 'is-selected' : ''}`}
                    aria-pressed={isSelected}
                    title={`${ch.title}: ${cScore ?? 'Veri yok'}/100 (${currentModeDef.label} ağırlığı %${weightPct})`}
                    onClick={() => setFocusedChannel((cur) => (cur === ch.id ? null : ch.id))}
                    onDoubleClick={() => openCategory(ch.id)}
                  >
                    <span className="te-fader-val">{cScore ?? '—'}</span>
                    <div className="te-fader-track">
                      <span
                        className="te-fader-bar"
                        style={{
                          height: barHeight,
                          transitionDelay: `${idx * 45}ms`,
                        }}
                      />
                      <span
                        className="te-fader-weight-cap"
                        style={{ bottom: weightMarkerBottom }}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="te-fader-lbl">{ch.short}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 Sculpted TE Mechanical Keyswitches — M1..M4 + M5 Personal */}
          <div className="te-keybank has-five" role="group" aria-label="Yaşam profili tuş takımı">
            {MODE_DEFS.map((m) => {
              const mScore = modeScores[m.key];
              const isActive = activeMode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`te-keycap ${m.isPlus ? 'is-plus' : ''}`}
                  aria-pressed={isActive}
                  data-testid={`mode-key-${m.key}`}
                  onClick={() => {
                    setFocusedChannel(null);
                    if (m.key === 'personal' && onSelectPersonalMode) {
                      onSelectPersonalMode();
                    } else {
                      setActiveMode?.(m.key);
                    }
                  }}
                >
                  <div className="te-keycap-top">
                    <span className="te-key-led" aria-hidden="true" />
                    <span className="te-key-code">{m.isPlus ? 'M5+' : m.code}</span>
                  </div>
                  <strong className="te-key-score">{mScore ?? '—'}</strong>
                  <div className="te-keycap-foot">
                    <span className="te-key-label">{m.label}</span>
                    <span className="te-key-mini-bar" aria-hidden="true">
                      <span style={{ width: mScore != null ? `${Math.max(8, mScore)}%` : '0%' }} />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </section>

      {/* 2. ZERO-RADIUS 5-COLUMN SWISS HAIRLINE STRIP (kept intact!) */}
      <section className="report-ledger" aria-label="Beş boyut özet şeridi">
        {CHANNELS.map((ch) => {
          const cScore = score(ch.id);
          return (
            <button
              key={ch.id}
              type="button"
              className="report-ledger-cell"
              onClick={() => openCategory(ch.id)}
            >
              <div className="report-ledger-top">
                <small>{ch.code} / {ch.label}</small>
                <ArrowUpRight size={17} className="report-ledger-arrow" aria-hidden="true" />
              </div>

              <div className="report-ledger-score">
                {cScore ?? '—'}
                {cScore != null && <span>/100</span>}
              </div>

              <div>
                <strong className="report-ledger-title">{ch.title}</strong>
                <span className="report-ledger-fact">{ledgerFacts[ch.id]}</span>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
