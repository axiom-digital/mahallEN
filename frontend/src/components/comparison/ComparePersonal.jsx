import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import '../report/personalMode.css';

function renderCheckChips(card) {
  if (!card) return <span className="cmp-m5-muted">Veri yok</span>;
  const checks = card.checks || [];
  if (!checks.length) {
    return <span className="cmp-m5-muted">{card.summary}</span>;
  }
  return (
    <div className="cmp-m5-checks">
      {checks.map((ch, idx) => (
        <span key={idx} className={`cmp-m5-chk ${ch.found ? 'is-found' : 'is-missing'}`}>
          {ch.label}: <b>{ch.status_label || (ch.found ? 'Var' : 'Bulunamadı')}</b>
        </span>
      ))}
    </div>
  );
}

export default function ComparePersonal({
  data1,
  data2,
  personalProfile,
  personal1,
  personal2,
  loading,
  gateCode = null,
  gateMessage = '',
  onOpenSurvey,
  onOpenAuth,
  onDemoSignIn,
  onOpenUpgrade,
}) {
  if (!personalProfile) {
    return (
      <section className="cmp-m5-bar" aria-label="Sana özel karşılaştırma daveti" data-testid="comp-personal-empty">
        <div>
          <span className="m5-eyebrow">Sana özel karşılaştırma · Plus</span>
          <p className="cmp-m5-bar-copy">
            İki mahalleyi kendi yaşam profiline (evcil hayvan, okul kademesi, bütçe esnekliği, sakinlik) göre yan yana kıyasla.
          </p>
        </div>
        <button type="button" className="m5-btn is-primary" onClick={onOpenSurvey}>
          <SlidersHorizontal size={13} aria-hidden="true" />
          <span>Profilini oluştur</span>
        </button>
      </section>
    );
  }

  const name1 = data1?.name || '1. Mahalle';
  const name2 = data2?.name || '2. Mahalle';
  const s1 = personal1?.overall_score ?? null;
  const s2 = personal2?.overall_score ?? null;
  const diff = s1 !== null && s2 !== null ? s1 - s2 : null;

  const cardOrder = [];
  const seen = new Set();
  for (const source of [personal1, personal2]) {
    for (const card of source?.criteria_cards || []) {
      if (!seen.has(card.id)) {
        seen.add(card.id);
        cardOrder.push({ id: card.id, title: card.title });
      }
    }
  }
  const map1 = Object.fromEntries((personal1?.criteria_cards || []).map((c) => [c.id, c]));
  const map2 = Object.fromEntries((personal2?.criteria_cards || []).map((c) => [c.id, c]));

  let verdictLine = 'Kişisel profilin iki mahalle için karşılaştırılıyor…';
  if (!loading) {
    if (gateCode) {
      verdictLine = '';
    } else if (diff !== null) {
      if (diff > 0) {
        verdictLine = `Profiline göre ${name1} (${s1}), ${name2} mahallesinden (${s2}) +${diff} puan daha uyumlu.`;
      } else if (diff < 0) {
        verdictLine = `Profiline göre ${name2} (${s2}), ${name1} mahallesinden (${s1}) +${Math.abs(diff)} puan daha uyumlu.`;
      } else {
        verdictLine = `İki mahalle de profiline eşit uyumda (${s1}/100). Kriter farklarına aşağıdan bakabilirsin.`;
      }
    } else if (s1 !== null || s2 !== null) {
      verdictLine = 'Karşılaştırma için her iki mahallenin de raporu hazır olmalı.';
    } else {
      verdictLine = 'Kişisel karşılaştırmayı görmek için yukarıdaki konsoldan Sana Özel modunu seç.';
    }
  }

  return (
    <section className="cmp-m5-panel" aria-label="Sana özel mahalle karşılaştırması" data-testid="comp-personal-panel">
      <div className="cmp-m5-head">
        <div>
          <span className="m5-eyebrow">Sana özel karşılaştırma · Plus</span>
          <h2>{personal1?.profile_label || personal2?.profile_label || personalProfile.label || 'Kişisel Profilim'}.</h2>
          <p className="cmp-m5-summary">
            {personal1?.profile_summary || personal2?.profile_summary || ''}
          </p>
        </div>
        <button type="button" className="m5-btn" onClick={onOpenSurvey}>
          <SlidersHorizontal size={13} aria-hidden="true" />
          <span>Profili düzenle</span>
        </button>
      </div>

      {gateCode === 'auth_required' && (
        <div className="m5-gate-box" style={{ margin: 0, border: 0, borderBottom: '1px solid #c6c7ba' }}>
          <div className="m5-gate-copy">
            <h3>Sana özel karşılaştırma için giriş yap.</h3>
            <p>{gateMessage || 'İki mahalleyi kişisel profiline göre yan yana kıyaslamak için giriş yap veya Demo Plus ile aç.'}</p>
          </div>
          <div className="m5-gate-actions">
            <button type="button" className="m5-btn is-primary" onClick={onOpenAuth}>
              Giriş yap
            </button>
            <button type="button" className="m5-btn" onClick={() => onDemoSignIn?.('plus')}>
              Demo Plus ile aç
            </button>
          </div>
        </div>
      )}

      {gateCode === 'plus_required' && (
        <div className="m5-gate-box" style={{ margin: 0, border: 0, borderBottom: '1px solid #c6c7ba' }}>
          <div className="m5-gate-copy">
            <h3>İki mahalleyi sınırsız kıyaslamak için MahallEN Plus gerekir.</h3>
            <p>{gateMessage || 'Ücretsiz planda 1 mahalle deneme hakkı bulunur. Sınırsız karşılaştırma için Plus planına geç.'}</p>
          </div>
          <div className="m5-gate-actions">
            <button type="button" className="m5-btn is-primary" onClick={onOpenUpgrade}>
              MahallEN Plus'a geç (Demo)
            </button>
          </div>
        </div>
      )}

      <div className="cmp-m5-verdict">
        <p>{verdictLine}</p>
        <div className="cmp-m5-scorepair">
          <div className="cmp-m5-scorebox is-left">
            <small>{name1}</small>
            <strong>{s1 ?? '—'}<span>/100</span></strong>
            {personal1 && (
              <em>Temel {personal1.base_weighted_score ?? '—'} · Kriter {personal1.criteria_total_delta_label}</em>
            )}
          </div>
          <div className="cmp-m5-scorebox is-right">
            <small>{name2}</small>
            <strong>{s2 ?? '—'}<span>/100</span></strong>
            {personal2 && (
              <em>Temel {personal2.base_weighted_score ?? '—'} · Kriter {personal2.criteria_total_delta_label}</em>
            )}
          </div>
        </div>
      </div>

      {!loading && (personal1 || personal2) && (
        <div className="cmp-m5-table" role="table" aria-label="Kriter bazlı kişisel karşılaştırma">
          <div className="cmp-m5-row is-header" role="row">
            <span role="columnheader">Kriter</span>
            <span role="columnheader">{name1}</span>
            <span role="columnheader">{name2}</span>
          </div>

          <div className="cmp-m5-row" role="row">
            <div className="cmp-m5-col-label" role="cell">
              <strong>Bütçe &amp; Kira Uyumu</strong>
              <small>Kişisel maliyet puanı</small>
            </div>
            {[personal1, personal2].map((p, i) => (
              <div key={i} className="cmp-m5-col-val" role="cell">
                <div className="cmp-m5-impact-line">
                  <b>{p?.rent_context?.personal_rent_score != null ? `${p.rent_context.personal_rent_score}/100` : '—'}</b>
                  {p?.rent_context?.reference_rent_tl != null && (
                    <small>{Number(p.rent_context.reference_rent_tl).toLocaleString('tr-TR')} TL</small>
                  )}
                </div>
                <p className="cmp-m5-note">{p?.rent_context?.explanation || 'Kira verisi sınırlı.'}</p>
              </div>
            ))}
          </div>

          {cardOrder.map((item) => {
            const c1 = map1[item.id];
            const c2 = map2[item.id];
            return (
              <div key={item.id} className="cmp-m5-row" role="row">
                <div className="cmp-m5-col-label" role="cell">
                  <strong>{item.title}</strong>
                </div>
                {[c1, c2].map((card, idx) => (
                  <div key={idx} className="cmp-m5-col-val" role="cell">
                    {card ? (
                      <>
                        <div className="cmp-m5-impact-line">
                          <span className={`m5-status-dot is-${card.status}`} aria-hidden="true" />
                          <b className={card.point_impact > 0 ? 'is-pos' : card.point_impact < 0 ? 'is-neg' : ''}>
                            {card.point_impact !== 0 ? card.point_impact_label : 'Etki yok'}
                          </b>
                        </div>
                        {renderCheckChips(card)}
                      </>
                    ) : (
                      <span className="cmp-m5-muted">Rapor hazır değil</span>
                    )}
                  </div>
                ))}
              </div>
            );
          })}

          {((personal1?.warnings?.length || 0) > 0 || (personal2?.warnings?.length || 0) > 0) && (
            <div className="cmp-m5-row" role="row">
              <div className="cmp-m5-col-label" role="cell">
                <strong>Kırmızı Çizgiler</strong>
                <small>İhlal uyarıları</small>
              </div>
              {[personal1, personal2].map((p, idx) => (
                <div key={idx} className="cmp-m5-col-val" role="cell">
                  {p?.warnings?.length ? (
                    <div className="cmp-m5-checks">
                      {p.warnings.map((w) => (
                        <span key={w.id} className="cmp-m5-chk is-missing">
                          <b>{w.title}</b>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="cmp-m5-chk is-found"><b>İhlal yok</b></span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
