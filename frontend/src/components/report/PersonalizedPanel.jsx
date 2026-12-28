import React from 'react';
import { ArrowUpRight, RefreshCw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { PROFILE_PRESETS } from '../../personalProfile.mjs';
import { safeHref } from './reportDetails';
import './personalMode.css';

const STATUS_LABELS = {
  strong: 'Uyumlu',
  moderate: 'Orta',
  weak: 'Zayıf',
  warning: 'Dikkat',
  no_data: 'Kayıt yok',
};

const WEIGHT_LABELS = [
  ['rent_cost', 'Kira'],
  ['social_life', 'Yaşam'],
  ['safety_news', 'Gündem'],
  ['transportation', 'Ulaşım'],
  ['earthquake_hazard', 'Deprem'],
];

function formatDistance(distM) {
  if (typeof distM !== 'number' || !Number.isFinite(distM)) return 'yakında';
  if (distM < 1000) return `${distM} m`;
  return `${(distM / 1000).toFixed(1).replace('.', ',')} km`;
}

export default function PersonalizedPanel({
  placeName,
  profile,
  data,
  briefing = null,
  briefingLoading = false,
  loading,
  error,
  gateCode = null,
  user = null,
  onOpenSurvey,
  onSelectPreset,
  onClearProfile,
  onRetry,
  onOpenAuth,
  onDemoSignIn,
  onOpenUpgrade,
}) {
  if (!profile) {
    return (
      <section className="m5-rack" aria-label="Kişisel profil oluşturma" data-testid="m5-empty-panel">
        <div className="m5-rack-head">
          <div>
            <span className="m5-eyebrow">Sana özel değerlendirme · Plus</span>
            <h2 className="m5-heading">{placeName} senin düzenine ne kadar uyuyor.</h2>
            <p className="m5-profile-line">
              Altı kısa soruyu bir kez yanıtla; veteriner, park, yaş grubuna uygun okul, bütçe esnekliği ve kırmızı çizgilerin baktığın her mahallede otomatik hesaplansın.
            </p>
          </div>
          <div className="m5-head-actions no-print">
            <button
              type="button"
              className="m5-btn is-primary"
              onClick={onOpenSurvey}
              data-testid="m5-start-survey"
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              <span>Profilini oluştur</span>
            </button>
          </div>
        </div>

        <div className="m5-criteria-head">
          <span>Hazır senaryo ile hemen dene</span>
          <span>4 profil</span>
        </div>

        <div className="m5-empty-presets no-print">
          {PROFILE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="m5-preset-tile"
              onClick={() => onSelectPreset?.(preset.profile)}
            >
              <div>
                <strong>{preset.name}</strong>
                <small>{preset.tag}</small>
              </div>
              <ArrowUpRight size={14} aria-hidden="true" style={{ color: '#63665a' }} />
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      id="m5-personal-section"
      className="m5-rack"
      aria-label="Sana özel mahalle değerlendirmesi"
      data-testid="m5-panel"
    >
      <div className="m5-rack-head">
        <div>
          <span className="m5-eyebrow">Sana özel değerlendirme · Plus</span>
          <h2 className="m5-heading">{data?.profile_label || profile.label || 'Kişisel Profilim'}.</h2>
          <p className="m5-profile-line">
            {data?.profile_summary || 'Kayıtlı kişisel profiline göre değerlendiriliyor…'}
          </p>
        </div>

        <div className="m5-head-right no-print">
          <div className="m5-head-actions">
            <button
              type="button"
              className="m5-btn is-primary"
              onClick={onOpenSurvey}
              data-testid="m5-edit-profile"
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              <span>Profili düzenle</span>
            </button>
            {onClearProfile && (
              <button
                type="button"
                className="m5-btn"
                onClick={onClearProfile}
                title="Kayıtlı profili temizle"
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>Temizle</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <div className="m5-cal-strip" role="status">
          <div className="m5-cal-cell" style={{ gridColumn: '1 / -1' }}>
            <span className="m5-cal-label">Hesaplanıyor</span>
            <p className="m5-cal-copy">
              Mahalle kayıtları ve yakın noktalar profiline göre eşleştiriliyor…
            </p>
          </div>
        </div>
      )}

      {!loading && error && gateCode === 'auth_required' && (
        <div className="m5-gate-box" data-testid="m5-auth-gate">
          <div className="m5-gate-copy">
            <h3>Sana özel değerlendirme için giriş yap.</h3>
            <p>
              Profilin hazır — hesabınla giriş yap veya sunum/test için tek tıkla Demo hesabıyla hemen dene.
            </p>
          </div>
          <div className="m5-gate-actions">
            <button type="button" className="m5-btn is-primary" onClick={onOpenAuth}>
              Giriş yap / Kayıt ol
            </button>
            <button type="button" className="m5-btn" onClick={() => onDemoSignIn?.('free')}>
              Demo Free (1 hak)
            </button>
            <button type="button" className="m5-btn" onClick={() => onDemoSignIn?.('plus')}>
              Demo Plus
            </button>
          </div>
        </div>
      )}

      {!loading && error && gateCode === 'plus_required' && (
        <div className="m5-gate-box" data-testid="m5-plus-gate">
          <div className="m5-gate-copy">
            <h3>Ücretsiz 1 mahalle deneme hakkın doldu.</h3>
            <p>{error}</p>
          </div>
          <div className="m5-gate-actions">
            <button type="button" className="m5-btn is-primary" onClick={onOpenUpgrade}>
              MahallEN Plus'a geç (Demo)
            </button>
          </div>
        </div>
      )}

      {!loading && error && !gateCode && (
        <div className="m5-warnings">
          <div className="m5-warning-row">
            <div>
              <strong>Kişisel değerlendirme alınamadı</strong>
              <p>{error}</p>
            </div>
            {onRetry && (
              <button type="button" className="m5-btn" onClick={onRetry}>
                <RefreshCw size={12} aria-hidden="true" />
                <span>Tekrar dene</span>
              </button>
            )}
          </div>
        </div>
      )}

      {!loading && data && (
        <>
          {Array.isArray(data.warnings) && data.warnings.length > 0 && (
            <div className="m5-warnings" role="alert" data-testid="m5-warnings">
              {data.warnings.map((w) => (
                <div
                  key={w.id}
                  className={`m5-warning-row ${w.severity === 'medium' ? 'is-medium' : ''}`}
                >
                  <div>
                    <strong>Dikkat · {w.title}</strong>
                    <p>{w.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="m5-cal-strip">
            <div className="m5-cal-cell">
              <span className="m5-cal-label">Bütçe ve kira etkisi</span>
              <p className="m5-cal-copy">{data.rent_context?.explanation}</p>
            </div>
            <div className="m5-cal-cell">
              <span className="m5-cal-label">Kişisel ağırlık dağılımı</span>
              <div className="m5-weight-row">
                {WEIGHT_LABELS.map(([key, label]) => {
                  const nextW = data.weights?.[key] ?? 0;
                  const baseW = data.base_weights?.[key] ?? 0;
                  const shifted = Math.abs(nextW - baseW) >= 5;
                  return (
                    <span key={key} className={`m5-weight-item ${shifted ? 'is-shifted' : ''}`}>
                      <span>{label}</span>
                      <b>%{nextW}</b>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {Array.isArray(data.criteria_cards) && data.criteria_cards.length > 0 && (
            <>
              <div className="m5-criteria-head">
                <span>Profiline göre tarama sonuçları ve puan etkileri</span>
                <span>
                  Toplam kriter etkisi: {data.criteria_total_delta_label || '0 puan'}
                </span>
              </div>

              <div className="m5-criteria-grid" data-testid="m5-criteria-grid">
                {data.criteria_cards.map((card) => (
                  <article key={card.id} className="m5-criterion-cell">
                    <div>
                      <div className="m5-criterion-top">
                        <h3 className="m5-criterion-title">{card.title}</h3>
                        <div className="m5-criterion-meta">
                          <span className={`m5-status-dot is-${card.status}`} aria-hidden="true" />
                          <span
                            className={
                              card.point_impact > 0
                                ? 'is-pos'
                                : card.point_impact < 0
                                  ? 'is-neg'
                                  : ''
                            }
                          >
                            {card.point_impact !== 0
                              ? card.point_impact_label
                              : STATUS_LABELS[card.status]}
                          </span>
                        </div>
                      </div>

                      {Array.isArray(card.checks) && card.checks.length > 0 && (
                        <ul className="m5-check-list">
                          {card.checks.map((ch, idx) => (
                            <li key={`${card.id}-chk-${idx}`}>
                              <span className="m5-check-label">{ch.label}</span>
                              <span className={`m5-check-val ${ch.found ? 'is-found' : 'is-missing'}`}>
                                <b>{ch.status_label || (ch.found ? 'Var' : 'Bulunamadı')}</b>
                                {ch.detail && ch.detail !== 'Kayıt bulunamadı' ? ` · ${ch.detail}` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <p className="m5-criterion-summary">{card.summary}</p>
                    </div>

                    {Array.isArray(card.evidence) && card.evidence.length > 0 && (
                      <ul className="m5-evidence-list">
                        {card.evidence.map((ev, idx) => {
                          const href = safeHref(ev.url);
                          return (
                            <li key={`${card.id}-ev-${idx}`}>
                              <span className="m5-ev-name">
                                {href ? (
                                  <a href={href} target="_blank" rel="noopener noreferrer">
                                    <span>{ev.name}</span>
                                    <ArrowUpRight size={11} aria-hidden="true" />
                                  </a>
                                ) : (
                                  ev.name
                                )}
                              </span>
                              <span className="m5-ev-meta">
                                {ev.kind}
                                {ev.distance_m != null ? ` · ${formatDistance(ev.distance_m)}` : ''}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {card.note && <p className="m5-criterion-note">{card.note}</p>}
                  </article>
                ))}
              </div>
            </>
          )}

          {(briefing || data.briefing) && (
            <div className="m5-briefing-grid" data-testid="m5-personal-briefing">
              <div className="m5-briefing-cell">
                <div className="m5-briefing-head">
                  <span className="m5-cal-label">Senin için karar özeti</span>
                  <span className="m5-briefing-source">
                    {briefingLoading
                      ? 'Özet güncelleniyor…'
                      : (briefing || data.briefing).mode === 'ai'
                        ? 'Kaynaklı AI özeti'
                        : 'Kural tabanlı özet'}
                  </span>
                </div>
                <p className="m5-briefing-prose">
                  {(briefing || data.briefing).decision_summary}
                </p>
              </div>

              <div className="m5-briefing-cell">
                <span className="m5-cal-label">Taşınmadan önce kontrol et</span>
                <ol className="m5-checklist">
                  {((briefing || data.briefing).before_moving_checklist || []).map((item, idx) => (
                    <li key={`chk-${idx}`}>
                      <span className="m5-checklist-num">0{idx + 1}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          <div className="m5-foot">
            <span>
              Hesap: Dinamik 5 kategori ({data.base_weighted_score ?? '—'}) · Kişisel kriterler (
              {data.criteria_total_delta_label || '0 puan'})
              {data.air_quality_impact && data.air_quality_impact.pct !== 0
                ? ` · Hava kalitesi (${data.air_quality_impact.pct_label})`
                : ''}
              .
            </span>
            <span>
              {data.access?.mode === 'trial'
                ? 'Free plan · 1 mahalle deneme hakkı kullanıldı'
                : user?.plan === 'plus'
                  ? 'MahallEN Plus · Sınırsız erişim'
                  : 'Haritada hiç kaydı olmayan başlık 0 puanla cezalandırılmaz'}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
