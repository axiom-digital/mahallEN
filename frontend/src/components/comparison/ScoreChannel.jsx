import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { navigate, reportPath } from '../../navigation.mjs';
import { normalizeScoreValue } from '../../scoring.mjs';

const MODE_LABELS = {
  general: 'Genel puan / 100',
  student: 'Öğrenci puanı / 100',
  family: 'Aile puanı / 100',
  professional: 'Çalışan puanı / 100',
  personal: 'Sana özel puan / 100',
};

export default function ScoreChannel({
  report,
  side,
  activeMode = 'general',
  personalScore = null,
}) {
  const modeScoreMap = {
    general: report.scores?.overall_livability,
    student: report.suitability?.students,
    family: report.suitability?.families,
    professional: report.suitability?.professionals,
    personal: personalScore,
  };
  const score = normalizeScoreValue(modeScoreMap[activeMode]);
  const modeSubtitle = MODE_LABELS[activeMode] || MODE_LABELS.general;
  const place = { id: report.placeId, name: report.name, district: report.district, city: report.city };

  function openReport(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(reportPath(place.id), {
      place,
      returnTo: '/karsilastir',
      search: activeMode !== 'general' ? { profileFilter: activeMode } : undefined,
    });
  }

  return (
    <article className="score-channel" data-side={side} data-testid={`comp-card-${side}`}>
      <div className="channel-location">
        <small>{place.city} / {place.district}</small>
        <h2>{place.name}</h2>
      </div>
      <div className="channel-reading">
        <div>
          <strong data-testid={`comp-${side}-overall`}>{score ?? '—'}</strong>
          <small>{score === null ? 'Veri yetersiz' : modeSubtitle}</small>
        </div>
        {score !== null && (
          <div className="channel-meter" aria-hidden="true">
            <span style={{ width: score + '%' }} />
          </div>
        )}
      </div>
      {place.id && <a href={reportPath(place.id)} onClick={openReport}>Kaynaklı raporu aç <ArrowUpRight size={14} /></a>}
    </article>
  );
}
