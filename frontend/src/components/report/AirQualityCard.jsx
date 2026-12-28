import React, { useState } from 'react';
import { ArrowUpRight, ChevronDown, Wind } from 'lucide-react';
import { safeHref } from './reportDetails';

const MODE_LABELS = {
  general: { label: 'Genel puan', key: null },
  student: { label: 'Öğrenci uyumu', key: 'students' },
  family: { label: 'Aile uyumu', key: 'families' },
  professional: { label: 'Çalışan uyumu', key: 'professionals' },
};

function fmtNum(value, decimals = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtDelta(delta) {
  if (typeof delta !== 'number' || !Number.isFinite(delta) || delta === 0) return '0 puan';
  return `${delta > 0 ? '+' : ''}${delta} puan`;
}

export function statusTone(level) {
  if (level === 'very_good' || level === 'good') return 'is-good';
  if (level === 'moderate') return 'is-mid';
  return 'is-poor';
}

export function activeAirImpact(impact, activeMode = 'general') {
  if (!impact) return null;
  const def = MODE_LABELS[activeMode] || MODE_LABELS.general;
  if (!def.key) {
    return {
      label: def.label,
      pct: impact.general_pct,
      pctLabel: impact.general_pct_label,
      base: impact.general_base,
      delta: impact.general_delta,
      final: impact.general_final,
    };
  }
  const prof = impact.profiles?.[def.key];
  if (!prof) return null;
  return {
    label: def.label,
    pct: prof.pct,
    pctLabel: prof.pct_label,
    base: prof.base,
    delta: prof.delta,
    final: prof.final,
  };
}

function buildShortTakeaway(airQuality) {
  const pm25 = airQuality.pm2_5_avg;
  const limit = airQuality.who_pm2_5_daily_limit || 15;
  const pmNote =
    typeof pm25 === 'number'
      ? pm25 <= limit
        ? `İnce partikül (PM2.5) ${fmtNum(pm25, 1)} µg/m³ ile DSÖ günlük sınırının altında.`
        : `İnce partikül (PM2.5) ${fmtNum(pm25, 1)} µg/m³ ile DSÖ günlük sınırının (${limit}) üzerinde.`
      : '';
  if (airQuality.status_level === 'very_good' || airQuality.status_level === 'good') {
    return `Son ${airQuality.window_days || 30} günde bölge havası genel olarak temiz ve ferah seyretti. ${pmNote}`.trim();
  }
  if (airQuality.status_level === 'moderate') {
    return `Son ${airQuality.window_days || 30} günde bölge havası orta seviyede seyretti. ${pmNote}`.trim();
  }
  return `Son ${airQuality.window_days || 30} günde bölgede hissedilir hava kirliliği gözlendi. ${pmNote}`.trim();
}

export default function AirQualityCard({
  airQuality,
  impact,
  personalImpact = null,
  activeMode = 'general',
  expanded: controlledExpanded,
  onToggle,
}) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = typeof controlledExpanded === 'boolean' ? controlledExpanded : localExpanded;
  const toggleExpanded = onToggle || (() => setLocalExpanded((prev) => !prev));

  if (!airQuality || typeof airQuality.eaqi_avg !== 'number') return null;

  const tone = statusTone(airQuality.status_level);
  const modeImpact =
    activeMode === 'personal' && personalImpact
      ? {
          label: 'Sana özel uyum',
          pct: personalImpact.pct,
          pctLabel: personalImpact.pct_label,
          base: personalImpact.base,
          delta: personalImpact.delta,
          final: personalImpact.final,
        }
      : activeAirImpact(impact, activeMode);
  const docsHref = safeHref(airQuality.url);

  const metrics = [
    {
      code: 'PM2.5',
      name: 'İnce Partikül',
      value: airQuality.pm2_5_avg,
      max: airQuality.pm2_5_max,
      unit: 'µg/m³',
      ref: airQuality.who_pm2_5_daily_limit ? `DSÖ 24s sınır: ${airQuality.who_pm2_5_daily_limit}` : null,
      overLimit:
        typeof airQuality.pm2_5_avg === 'number' &&
        typeof airQuality.who_pm2_5_daily_limit === 'number' &&
        airQuality.pm2_5_avg > airQuality.who_pm2_5_daily_limit,
    },
    {
      code: 'PM10',
      name: 'Kaba Partikül',
      value: airQuality.pm10_avg,
      max: airQuality.pm10_max,
      unit: 'µg/m³',
      ref: airQuality.who_pm10_daily_limit ? `DSÖ 24s sınır: ${airQuality.who_pm10_daily_limit}` : null,
      overLimit:
        typeof airQuality.pm10_avg === 'number' &&
        typeof airQuality.who_pm10_daily_limit === 'number' &&
        airQuality.pm10_avg > airQuality.who_pm10_daily_limit,
    },
    {
      code: 'NO₂',
      name: 'Azot Dioksit',
      value: airQuality.no2_avg,
      max: airQuality.no2_max,
      unit: 'µg/m³',
      ref: 'Trafik & yanma',
    },
    {
      code: 'O₃',
      name: 'Yer Seviyesi Ozon',
      value: airQuality.o3_avg,
      max: airQuality.o3_max,
      unit: 'µg/m³',
      ref: 'Fotokimyasal ozon',
    },
    {
      code: 'SO₂',
      name: 'Kükürt Dioksit',
      value: airQuality.so2_avg,
      unit: 'µg/m³',
      ref: 'Yakıt / sanayi',
    },
    {
      code: 'CO',
      name: 'Karbon Monoksit',
      value: airQuality.co_avg,
      unit: 'µg/m³',
      ref: '30g saatlik ort.',
    },
  ].filter((m) => typeof m.value === 'number' && Number.isFinite(m.value));

  return (
    <section
      id="air-quality-section"
      className="report-air-rack"
      aria-label="Hava kalitesi ve atmosfer ölçümü"
    >
      <div className="report-air-summary">
        <div className="report-air-summary-copy">
          <small>
            <Wind size={12} aria-hidden="true" />
            <span>ATMOSFER &amp; HAVA KALİTESİ · SON {airQuality.window_days || 30} GÜN</span>
          </small>
          <div className="report-air-heading-row">
            <h2>Hava kalitesi.</h2>
            <span className={`te-aq-pill ${tone}`}>{airQuality.status_label || 'Ölçüldü'}</span>
          </div>
          <p className="report-air-takeaway">{buildShortTakeaway(airQuality)}</p>
        </div>

        <div className="report-air-summary-right">
          <div className="report-air-compact-readout">
            <div className="report-air-compact-metric">
              <strong>{fmtNum(airQuality.eaqi_avg, 1)}</strong>
              <span>EAQI · 30g ort.</span>
            </div>

            {modeImpact && (
              <div className="report-air-compact-impact">
                <span>{modeImpact.label}</span>
                <strong className={modeImpact.pct > 0 ? 'is-pos' : modeImpact.pct < 0 ? 'is-neg' : ''}>
                  {modeImpact.pctLabel} ({fmtDelta(modeImpact.delta)})
                </strong>
              </div>
            )}
          </div>

          <button
            type="button"
            className="report-air-toggle no-print"
            aria-expanded={expanded}
            aria-controls="air-quality-details"
            onClick={toggleExpanded}
          >
            <span>{expanded ? 'Ölçüm detaylarını gizle' : 'Ölçüm detaylarını gör'}</span>
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={`report-air-chevron ${expanded ? 'is-open' : ''}`}
            />
          </button>
        </div>
      </div>

      {expanded && (
        <div id="air-quality-details" className="report-air-drawer">
          <div className="report-air-drawer-bar">
            <div className="report-air-drawer-chips">
              {typeof airQuality.eaqi_max === 'number' && (
                <span>30g Tepe: <b>{fmtNum(airQuality.eaqi_max, 0)} EAQI</b></span>
              )}
              {typeof airQuality.current?.eaqi === 'number' && (
                <span>Anlık: <b>{fmtNum(airQuality.current.eaqi, 0)} EAQI</b></span>
              )}
              {modeImpact && modeImpact.base != null && modeImpact.final != null && (
                <span>
                  {modeImpact.label}: <b>{modeImpact.base} → {modeImpact.final}/100</b>
                </span>
              )}
            </div>
          </div>

          <dl className="report-air-grid">
            {metrics.map((metric) => (
              <div key={metric.code} className="report-air-cell">
                <dt>
                  <span>{metric.code}</span>
                  <small>{metric.name}</small>
                </dt>
                <dd>
                  <strong>
                    {fmtNum(metric.value, metric.code === 'CO' ? 0 : 1)} <small>{metric.unit}</small>
                  </strong>
                  <span className={metric.overLimit ? 'is-warn' : ''}>
                    {metric.ref}
                    {typeof metric.max === 'number' ? ` · maks ${fmtNum(metric.max, 0)}` : ''}
                  </span>
                </dd>
              </div>
            ))}
          </dl>

          <div className="report-air-foot">
            <p>
              {airQuality.method ||
                'CAMS Copernicus ~11 km atmosfer modeli · son 30 gün saatlik ortalama; mahalle içi mikro-sensör ölçümü değildir.'}
              {airQuality.hours_sampled ? ` (${airQuality.hours_sampled} saatlik örneklem)` : ''}
            </p>
            {docsHref && (
              <a href={docsHref} target="_blank" rel="noopener noreferrer" className="report-air-source">
                <span>{airQuality.title || 'Open-Meteo Air Quality'}</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
