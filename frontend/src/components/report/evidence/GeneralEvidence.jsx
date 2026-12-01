import React from 'react';
import { safetyStories } from '../reportReading.mjs';
import { PgaHazardGauge } from '../../AnalyticsCharts';
import { Sources } from '../reportDetails';

export default function GeneralEvidence({
  activeCategory,
  briefing,
  findings,
  showAllFindings,
  setShowAllFindings,
}) {
  const stories = activeCategory === 'safety_news' ? safetyStories(findings) : [];
  const ordered = [...stories, ...findings.filter((item) => !stories.includes(item))];

  return (
    <>
      {activeCategory === 'earthquake_hazard' && (
        <section className="space-y-3 rounded-[3px] border border-[#b5b5a8] border-l-4 border-l-[#fd642d] bg-[#fbfaf2] p-4">
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
            SİSMİK BAĞLAM // EV SEÇERKEN NE İŞE YARAR?
          </h4>
          <p className="text-xs leading-relaxed text-[#2c3027]">
            {briefing.hazard?.value != null
              ? 'Bölgesel tehlike modelinde bu konumun kuvvetli bir depremde ne kadar sarsılabileceği (PGA) tahmin edilmiştir. Puan düştükçe modelde beklenen yer ivmesi artar; bu değer bir deprem olasılığı yüzdesi değildir.'
              : 'Bu konum için karşılaştırılabilir bir sarsıntı gridi bulunamadı.'}{' '}
            Bir binanın nasıl dayanacağını öğrenmek için o binanın mühendislik incelemesini sor.
          </p>
          {briefing.hazard?.value != null && <PgaHazardGauge pgaValue={briefing.hazard.value} />}
        </section>
      )}

      {activeCategory === 'safety_news' && (
        <section className="rounded-[3px] border border-[#b5b5a8] border-l-4 border-l-[#20221e] bg-[#fbfaf2] p-4">
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
            YEREL GÜNDEM KAPSAMI // GÜVENLİK HAKKINDA NE BİLİYORUZ?
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-[#2c3027]">
            {stories.length
              ? 'Önce güvenlikle ilgili olay kayıtları, ardından diğer yerel gelişmeler sıralanır.'
              : 'Bu raporda tarihli haberlerden güvenlikle doğrudan ilişkili olumsuz bir olay ayırt edilemedi.'}{' '}
            Haber kayıtları sokak bazında resmî suç istatistiği değildir.
          </p>
        </section>
      )}

      <div className="divide-y divide-[#c6c7ba] border-y border-[#b5b5a8] bg-[#fbfaf2]">
        {findings.length ? (
          (showAllFindings ? ordered : ordered.slice(0, 4)).map((item, index) => {
            const isIncident = activeCategory === 'safety_news' && stories.includes(item);
            return (
              <article key={index} className="p-4">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  {activeCategory === 'safety_news' && (
                    <span
                      className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                        isIncident
                          ? 'border-[#a3401d] bg-[#fff0e6] text-[#a3401d]'
                          : 'border-[#b5b5a8] bg-[#ecebe0] text-[#4c5044]'
                      }`}
                    >
                      {isIncident ? 'GÜVENLİK KAYDI' : 'YEREL GELİŞME'}
                    </span>
                  )}
                  {item.date && (
                    <time
                      dateTime={item.date}
                      className="font-mono text-[10.5px] font-semibold text-[#66695d]"
                    >
                      {item.date}
                    </time>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-[#20221e]">{item.text}</p>
                <Sources item={item} />

                {item.note && (
                  <details className="mt-2.5 text-[11px] text-[#55594d]">
                    <summary className="cursor-pointer font-mono text-[10.5px] font-semibold uppercase tracking-wider hover:text-[#20221e]">
                      KAYIT KAPSAMI
                    </summary>
                    <p className="mt-1.5 rounded-[2px] border border-[#c6c7ba] bg-[#f4f2ea] p-2.5 text-xs text-[#4a4e40]">
                      {item.note}
                    </p>
                  </details>
                )}
              </article>
            );
          })
        ) : (
          <p className="p-4 font-mono text-xs text-[#55594d]">
            Bu kategori için doğrulanmış tekil kayıt bulunmuyor.
          </p>
        )}
      </div>

      {findings.length > 4 && (
        <button
          type="button"
          onClick={() => setShowAllFindings(!showAllFindings)}
          className="rounded-[2px] border border-[#96988a] bg-[#fbfaf2] px-3.5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
        >
          {showAllFindings ? 'Daha az göster' : `${findings.length} kaydın tamamını göster`}
        </button>
      )}
    </>
  );
}
