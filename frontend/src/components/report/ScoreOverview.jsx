import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { RadarComparisonChart } from '../AnalyticsCharts';
import { ScoreBarChart } from '../ScoreCard';

export default function ScoreOverview({
  report,
  assessment,
  chartMode,
  setChartMode,
  openCategory,
}) {
  return (
    <section
      className="rounded-[3px] border border-[#b5b5a8] bg-[#fbfaf2]"
      aria-label="Genel puan ve kategori özeti"
    >
      {/* Top TE Spec Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#b5b5a8] bg-[#ecebe0] px-4 py-3 sm:px-5">
        <div>
          <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#55594d]">
            BEŞ BOYUT ÖLÇÜM CETVELİ // {assessment.coverage}/5 KAPSAMA
          </span>
          <h3 className="mt-0.5 text-base font-bold tracking-tight text-[#20221e]">
            Kategori puanları ve güven kapsamı
          </h3>
        </div>

        <div
          className="no-print inline-flex rounded-[2px] border border-[#96988a] bg-[#f8f7ef] p-0.5"
          role="group"
          aria-label="Grafik görünümü"
        >
          {[
            ['bars', 'ÇUBUKLAR'],
            ['radar', 'RADAR'],
          ].map(([modeKey, label]) => {
            const active = chartMode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                aria-pressed={active}
                onClick={() => setChartMode(modeKey)}
                className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 font-mono text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#20221e] text-[#f4f2ea]'
                    : 'text-[#4c5044] hover:text-[#20221e]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? 'bg-[#fd642d]' : 'bg-[#b5b6a8]'
                  }`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Chart Body */}
      <div className="p-4 sm:p-5">
        {chartMode === 'bars' ? (
          <ScoreBarChart
            scores={report.scores}
            categoryMeta={report.category_meta}
            rentMode={assessment?.calculation?.rent_mode}
            onSelectCategory={openCategory}
            idPrefix="report"
          />
        ) : (
          <div className="py-2">
            <RadarComparisonChart
              primary={{ label: report.name, scores: report.scores }}
              size={260}
            />
          </div>
        )}
      </div>

      {/* Footer Note + Method Jump */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#c6c7ba] bg-[#f4f2ea] px-4 py-2.5 sm:px-5">
        <p className="font-mono text-[11px] text-[#55594d]">
          Eksik kategoriler sıfır (0) sayılmaz. Kanıt dosyasını açmak için satıra tıkla.
        </p>

        <a
          href="#report-method"
          onClick={(event) => {
            event.preventDefault();
            const method = document.getElementById('report-method');
            if (method) {
              method.open = true;
              method.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }}
          className="no-print inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#a3401d] transition hover:text-[#20221e]"
        >
          <span>Puan nasıl hesaplandı?</span>
          <ArrowUpRight size={12} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
