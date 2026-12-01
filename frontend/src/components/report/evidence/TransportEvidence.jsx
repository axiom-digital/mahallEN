import React from 'react';
import { DestinationList } from '../NeighborhoodGuide';
import { Sources, RouteTimetableTabs } from '../reportDetails';

export default function TransportEvidence({ briefing }) {
  return (
    <>
      <section className="rounded-[3px] border border-[#b5b5a8] border-l-4 border-l-[#fd642d] bg-[#fbfaf2] p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
            GÜZERGÂH MATRİSİ // HANGİ HAT NEREYE GİDİYOR?
          </h4>
          <span className="font-mono text-[10.5px] text-[#66695d]">
            {briefing.routes.length} HAT
          </span>
        </div>

        <div className="guide-explainer !border-0 !bg-transparent !p-0">
          <DestinationList routes={briefing.routes} />
        </div>

        <p className="mt-3 font-mono text-[11px] leading-relaxed text-[#55594d]">
          Kayıtlı hatların geçtiği noktalar listelenir. Yolculuktan önce yönü, durağı ve kalkış
          saatini aşağıdan kontrol et.
        </p>
      </section>

      <div className="divide-y divide-[#c6c7ba] border-y border-[#b5b5a8] bg-[#fbfaf2]">
        {briefing.routes.map((route, i) => (
          <article key={i} className="p-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex shrink-0 items-center rounded-[2px] border border-[#171a16] border-l-[3px] border-l-[#fd642d] bg-[#20221e] px-2.5 py-1 font-mono text-xs font-bold text-[#f4f2ea]">
                {route.code || 'HAT'}
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-bold tracking-tight text-[#20221e]">{route.route}</h4>
                <p className="mt-1 text-xs leading-relaxed text-[#4a4e40]">
                  {route.local_evidence}
                </p>
                {route.timetable?.map((schedule, j) => (
                  <RouteTimetableTabs key={j} schedule={schedule} />
                ))}
                <Sources item={route} />
              </div>
            </div>
          </article>
        ))}
      </div>

      {briefing.transport_notices?.length > 0 && (
        <div className="space-y-2 border-t border-[#a8a99b] pt-4">
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
            ULAŞIM VE YOL BİLDİRİMLERİ
          </h4>
          {briefing.transport_notices.map((notice, i) => (
            <article
              key={i}
              className="rounded-[3px] border border-[#b5b5a8] border-l-4 border-l-[#a3401d] bg-[#fbfaf2] p-3.5"
            >
              {notice.date && (
                <time className="block font-mono text-[10.5px] font-semibold uppercase text-[#66695d]">
                  {notice.date}
                </time>
              )}
              <p className="mt-1 text-xs leading-relaxed text-[#242720]">{notice.text}</p>
              <Sources item={notice} />
            </article>
          ))}
        </div>
      )}
    </>
  );
}
