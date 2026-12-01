import React from 'react';
import { RentRangeBar } from '../../AnalyticsCharts';
import { currency, Sources } from '../reportDetails';

export default function RentEvidence({
  roomGroups,
  setRoom,
  roomGroup,
  roomPriceExtents,
  validBudget,
  activeRoomMedian,
  personalBudgetInput,
  setPersonalBudgetInput,
  personalFitScore,
  assessment,
  briefing,
}) {
  return (
    <>
      {roomGroups.length > 0 && (
        <>
          {/* Mechanical Room-Type Selector Keys */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Konut tipi">
            {roomGroups.map((group) => {
              const active = roomGroup?.rooms === group.rooms;
              return (
                <button
                  type="button"
                  key={group.rooms}
                  onClick={() => setRoom(group.rooms)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                    active
                      ? 'border-[#20221e] bg-[#20221e] text-[#f4f2ea]'
                      : 'border-[#96988a] bg-[#fbfaf2] text-[#20221e] hover:bg-[#e7e8dc]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? 'bg-[#fd642d]' : 'bg-[#b5b6a8]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{group.rooms}</span>
                </button>
              );
            })}
          </div>

          {/* Hairline Telemetry Summary */}
          {roomGroup.sample_count > 0 ? (
            <div className="grid grid-cols-3 border-t border-l border-[#b5b5a8]">
              <div className="border-r border-b border-[#b5b5a8] bg-[#fbfaf2] p-3">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#66695d]">
                  İLAN MEDYANI
                </span>
                <strong className="mt-1 block font-mono text-sm font-bold tabular-nums text-[#20221e]">
                  {currency(roomGroup.median)}
                </strong>
              </div>
              <div className="border-r border-b border-[#b5b5a8] bg-[#fbfaf2] p-3">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#66695d]">
                  ÖRNEKLEM
                </span>
                <strong className="mt-1 block font-mono text-sm font-bold tabular-nums text-[#20221e]">
                  {roomGroup.sample_count} İLAN
                </strong>
              </div>
              <div className="border-r border-b border-[#b5b5a8] bg-[#fbfaf2] p-3">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#66695d]">
                  ARALIK
                </span>
                <strong className="mt-1 block font-mono text-xs font-bold tabular-nums text-[#20221e]">
                  {roomGroup.min === roomGroup.max
                    ? currency(roomGroup.min)
                    : `${currency(roomGroup.min)} – ${currency(roomGroup.max)}`}
                </strong>
              </div>
            </div>
          ) : (
            <div className="rounded-[3px] border border-[#b5b5a8] border-l-4 border-l-[#20221e] bg-[#fbfaf2] p-4">
              <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
                {roomGroup.rooms} // {roomGroup.listings.length} KAYNAKLI İLAN
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4a4e40]">
                İstenen bedelleri ve ilan tarihlerini aşağıda inceleyebilirsin. 1+1 dışında kalan
                oda tipleri puanlamada standart katsayıyla 1+1 eşdeğerine normalize edilir.
              </p>
            </div>
          )}

          {roomPriceExtents && (
            <RentRangeBar
              min={roomPriceExtents.min}
              median={roomPriceExtents.median}
              max={roomPriceExtents.max}
              userBudget={validBudget}
            />
          )}

          {/* TE Personal Budget Simulator Module */}
          {activeRoomMedian != null && (
            <div className="rounded-[3px] border border-[#9e9f91] bg-[#ecebe0] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#20221e]">
                    BÜTÇE SİMÜLATÖRÜ // KİŞİSEL UYUM
                  </span>
                  <p className="mt-0.5 text-xs text-[#4c5044]">
                    {roomGroup.rooms} medyanı ({currency(activeRoomMedian)}) ile aylık bütçeni
                    karşılaştır.
                  </p>
                </div>
                <span className="rounded-[2px] border border-[#b5b5a8] bg-[#f8f7ef] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#55594d]">
                  YEREL HESAP · PUANI DEĞİŞTİRMEZ
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[180px] flex-1">
                  <input
                    type="number"
                    min="1000"
                    max="1000000"
                    step="500"
                    value={personalBudgetInput}
                    onChange={(e) => setPersonalBudgetInput(e.target.value)}
                    placeholder="Aylık bütçen (örn. 25000)"
                    aria-label="Aylık kira bütçen TL"
                    className="w-full rounded-[2px] border border-[#8f9183] bg-[#fffef8] py-2 pl-3 pr-14 font-mono text-xs text-[#20221e] placeholder:font-sans placeholder:text-[#7c7f72] focus:border-[#20221e] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10.5px] font-semibold text-[#55594d]">
                    TL/AY
                  </span>
                </div>

                {personalFitScore !== null && (
                  <div className="flex items-baseline gap-1.5 rounded-[2px] border border-[#2d312a] bg-[#171a16] px-3 py-1.5 font-mono text-[#f6f7ee]">
                    <span className="text-[10px] uppercase tracking-wider text-[#989f90]">UYUM</span>
                    <strong className="text-sm font-bold tabular-nums text-[#fd642d]">
                      {personalFitScore}
                    </strong>
                    <small className="text-[10px] text-[#8f9688]">/100</small>
                  </div>
                )}
              </div>
            </div>
          )}

          <p className="font-mono text-[11px] leading-relaxed text-[#55594d]">
            {assessment?.calculation?.rent_mode === 'strict_1+1'
              ? 'İlanlardaki istenen bedeller gerçekleşmiş kira değildir. Maliyet puanında karşılaştırmaya uygun 1+1 örnekleri baz alınır.'
              : '1+1 ilanı az olan mahallelerde farklı oda tipleri standart katsayılarla 1+1 eşdeğerine normalize edilir ve varsa kira endeksiyle birlikte medyan hesaplanır.'}
          </p>

          {/* Listing Ledger Rows */}
          <div className="divide-y divide-[#c6c7ba] border-y border-[#b5b5a8] bg-[#fbfaf2]">
            {roomGroup.listings.map((listing, i) => (
              <article key={i} className="p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <strong className="font-mono text-base font-bold tabular-nums text-[#20221e]">
                      {currency(listing.amount)}
                    </strong>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#55594d]">
                      {listing.rooms} · {listing.date || 'TARİH BELİRSİZ'}
                    </span>
                  </div>
                  <span
                    className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                      listing.comparable
                        ? 'border-[#23392e] bg-[#23392e] text-[#f4f2ea]'
                        : 'border-[#b5b5a8] bg-[#ecebe0] text-[#4a4e40]'
                    }`}
                  >
                    {listing.comparable ? 'TARİHLİ ÖRNEK' : 'ODA / ENDEKS HAVUZU'}
                  </span>
                </div>
                <Sources item={listing} />
              </article>
            ))}
          </div>
        </>
      )}

      {briefing.rent_benchmarks?.length > 0 && (
        <div className="border-t border-[#a8a99b] pt-4">
          <h4 className="mb-3 font-mono text-xs font-bold uppercase tracking-wider text-[#20221e]">
            PİYASA KİRA ENDEKSİ
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {briefing.rent_benchmarks.map((b, i) => (
              <article
                key={i}
                className="rounded-[3px] border border-[#b5b5a8] bg-[#fbfaf2] p-3.5"
              >
                <strong className="block font-mono text-base font-bold text-[#20221e]">
                  {b.label || currency(b.amount)}
                </strong>
                <span className="mt-0.5 block font-mono text-[10.5px] uppercase text-[#66695d]">
                  {b.rooms || 'GENEL'} · {b.date || 'GÜNCEL ENDEKS'}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-[#2c3027]">{b.description}</p>
                <Sources item={b} />
              </article>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
