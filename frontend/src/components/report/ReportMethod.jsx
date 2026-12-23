import React from 'react';
import { ArrowUpRight, ExternalLink, Plus } from 'lucide-react';
import { CATEGORIES, safeHref, safeHostname } from './reportDetails';

export default function ReportMethod({
  assessment,
  date,
  openCategory,
  rationale,
  report,
  evidence,
}) {
  return (
    <details id="report-method" className="print-card group">
      <summary>
        <span>Kaynaklar, kapsam ve puanlama yöntemi</span>
        <Plus size={16} className="transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
      </summary>

      <div className="space-y-5 text-xs leading-relaxed text-[#4a4e40]">
        <div className="rounded-[3px] border border-[#b5b5a8] border-l-4 border-l-[#20221e] bg-[#fbfaf2] p-4">
          <p className="text-[#242720]">{assessment.methodology}</p>
          <p className="mt-2 font-mono text-[11px] text-[#55594d]">
            KAYNAK DÖNEMİ: <strong className="text-[#20221e]">{date}</strong> · HABER GÖSTERGESİ SUÇ
            ORANI, PGA GÖSTERGESİ BİNA DAYANIKLILIĞI DEĞİLDİR.
          </p>
        </div>

        {/* 2-Column Hairline Category Rationale Matrix */}
        <div className="grid border-t border-l border-[#b5b5a8] md:grid-cols-2">
          {CATEGORIES.map((category, idx) => (
            <div
              key={category.key}
              className="flex flex-col justify-between gap-2 border-r border-b border-[#b5b5a8] bg-[#fbfaf2] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
                    0{idx + 1} // {category.title}
                  </strong>
                  <button
                    type="button"
                    onClick={() => openCategory(category.key)}
                    className="no-print inline-flex items-center gap-1 rounded-[2px] border border-[#96988a] bg-[#f4f2ea] px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
                  >
                    <span>İncele</span>
                    <ArrowUpRight size={11} />
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#4a4e40]">
                  {rationale(category.key) || 'Kategori gerekçesi mevcut değil.'}
                </p>
              </div>
            </div>
          ))}
        </div>

        {assessment.air_quality_impact && (
          <div className="rounded-[3px] border border-[#b5b5a8] bg-[#fbfaf2] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
                06 // Hava Kalitesi Yüzdelik Puan Düzeltmesi
              </strong>
              <span className="font-mono text-[11px] font-semibold text-[#20221e]">
                EAQI {Number(assessment.air_quality_impact.eaqi_avg).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ·{' '}
                {assessment.air_quality_impact.status_label}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#4a4e40]">
              {assessment.air_quality_impact.summary}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#d8d8cc] pt-2.5 font-mono text-[11px] text-[#2c3027] sm:grid-cols-4">
              <div>
                <span className="block text-[10px] text-[#686b5f]">GENEL</span>
                <strong>
                  {assessment.air_quality_impact.general_pct_label} ({assessment.air_quality_impact.general_delta >= 0 ? '+' : ''}
                  {assessment.air_quality_impact.general_delta})
                </strong>
              </div>
              {assessment.air_quality_impact.profiles?.students && (
                <div>
                  <span className="block text-[10px] text-[#686b5f]">ÖĞRENCİ</span>
                  <strong>
                    {assessment.air_quality_impact.profiles.students.pct_label} (
                    {assessment.air_quality_impact.profiles.students.delta >= 0 ? '+' : ''}
                    {assessment.air_quality_impact.profiles.students.delta})
                  </strong>
                </div>
              )}
              {assessment.air_quality_impact.profiles?.families && (
                <div>
                  <span className="block text-[10px] text-[#686b5f]">AİLE</span>
                  <strong>
                    {assessment.air_quality_impact.profiles.families.pct_label} (
                    {assessment.air_quality_impact.profiles.families.delta >= 0 ? '+' : ''}
                    {assessment.air_quality_impact.profiles.families.delta})
                  </strong>
                </div>
              )}
              {assessment.air_quality_impact.profiles?.professionals && (
                <div>
                  <span className="block text-[10px] text-[#686b5f]">ÇALIŞAN</span>
                  <strong>
                    {assessment.air_quality_impact.profiles.professionals.pct_label} (
                    {assessment.air_quality_impact.profiles.professionals.delta >= 0 ? '+' : ''}
                    {assessment.air_quality_impact.profiles.professionals.delta})
                  </strong>
                </div>
              )}
            </div>
          </div>
        )}

        {report.data_sources?.length > 0 && (
          <div>
            <h4 className="mb-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#20221e]">
              DOĞRULANMIŞ KAYNAK BAĞLANTILARI ({report.data_sources.length})
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {report.data_sources.map((src, idx) => {
                const href = safeHref(src);
                return href ? (
                  <a
                    key={idx}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-[2px] border border-[#b5b5a8] bg-[#fbfaf2] px-2.5 py-1 font-mono text-[11px] text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
                  >
                    <span>{safeHostname(src)}</span>
                    <ExternalLink size={10} />
                  </a>
                ) : null;
              })}
            </div>
          </div>
        )}

        {evidence.limitations?.length > 0 && (
          <div className="rounded-[3px] border border-[#b5b5a8] bg-[#ecebe0] p-4">
            <strong className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#20221e]">
              VERİ SINIRLARI VE KAPSAM NOTLARI
            </strong>
            <ul className="mt-2 space-y-1.5 text-xs text-[#3b3f35]">
              {evidence.limitations.map((limitation, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[#a3401d]">—</span>
                  <span>{limitation}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}
