import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { DestinationList } from './NeighborhoodGuide';
import { atPlace } from './reportDetails';

export default function ReportNarrative({
  report,
  paragraphs,
  narrative,
  routes = [],
  openCategory,
}) {
  const pros = (narrative.pros || []).slice(0, 4);
  const cons = (narrative.cons || []).slice(0, 4);

  return (
    <>
      <section className="report-editorial" aria-label="Mahalle değerlendirmesi">
        <div className="report-editorial-lead">
          <small>Saha değerlendirmesi</small>
          <h2>{atPlace(report.name)} yaşam.</h2>

          {(pros.length > 0 || cons.length > 0) && (
            <div className="report-notes" aria-label="Öne çıkanlar ve dikkat noktaları">
              {pros.map((text, i) => (
                <div key={`p-${i}`} className="report-note-row">
                  <span className="report-note-mark" aria-hidden="true">+</span>
                  <span>{text}</span>
                </div>
              ))}
              {cons.map((text, i) => (
                <div key={`c-${i}`} className="report-note-row">
                  <span className="report-note-mark is-warn" aria-hidden="true">—</span>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="report-prose">
          {paragraphs.length > 0 ? (
            paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)
          ) : (
            <p>
              Bu mahalle için kaynaklı metin özeti henüz oluşturulmadı; üst şeritteki beş başlıktan
              doğrulanmış kayıtları doğrudan açabilirsin.
            </p>
          )}
        </div>
      </section>

      {routes.length > 0 && (
        <section className="report-transit-rack" aria-label="Ulaşım bağlantıları">
          <div>
            <small>Ulaşım ağı · {routes.length} hat</small>
            <h2>Buradan nereye gidilir.</h2>
            <p>
              Solda kayda geçen varış noktaları, sağda oradan geçen hat kodları yer alır. Sefer
              saatleri için ulaşım çekmecesini aç.
            </p>
            <button
              type="button"
              className="report-transit-btn no-print"
              onClick={() => openCategory('transportation')}
            >
              Tüm güzergâhlar ve saatler <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </div>

          <div>
            <DestinationList routes={routes} limit={6} />
          </div>
        </section>
      )}
    </>
  );
}
