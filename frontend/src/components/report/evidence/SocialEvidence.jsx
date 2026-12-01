import React from 'react';
import { MapPin } from 'lucide-react';
import VenueMap from '../../VenueMap';
import { Sources } from '../reportDetails';

export default function SocialEvidence({
  briefing,
  setVenueKind,
  setSelectedVenue,
  setShowAllFindings,
  venueKind,
  venues,
  selectedVenue,
  showAllFindings,
}) {
  return (
    <>
      {briefing.social_diversity && (
        <div className="space-y-3">
          {briefing.social_diversity.monoculture_warning && (
            <p className="rounded-[3px] border border-[#c9b487] border-l-4 border-l-[#fd642d] bg-[#f6eedb] px-3.5 py-2.5 text-xs font-medium text-[#4f3610]">
              {briefing.social_diversity.monoculture_warning}
            </p>
          )}

          {/* 6-Cell Hairline Diversity Matrix */}
          <div className="grid grid-cols-3 border-t border-l border-[#b5b5a8] sm:grid-cols-6">
            {[
              ['yeme_icme', 'YEME-İÇME'],
              ['kafe', 'KAFE'],
              ['gece', 'GECE'],
              ['gunluk', 'GÜNLÜK'],
              ['park_spor', 'PARK/SPOR'],
              ['kultur_sanat', 'KÜLTÜR'],
            ].map(([gkey, glabel]) => {
              const cnt = briefing.social_diversity.groups?.[gkey] ?? 0;
              return (
                <div
                  key={gkey}
                  className={`border-r border-b border-[#b5b5a8] p-2.5 ${
                    cnt > 0 ? 'bg-[#fbfaf2]' : 'bg-[#ecebe0]/70 opacity-70'
                  }`}
                >
                  <span className="block truncate font-mono text-[9.5px] font-semibold tracking-wider text-[#66695d]">
                    {glabel}
                  </span>
                  <strong className="mt-0.5 block font-mono text-base font-bold tabular-nums text-[#20221e]">
                    {cnt}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="font-mono text-[11px] leading-relaxed text-[#55594d]">
        Adres bağlamı kaynakta eşleşen örneklerdir; aramanın bulduğu kayıt sayısı mahalledeki tüm
        işletmelerin tam sayımı değildir.
      </p>

      {/* Square Mechanical Filter Keys */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mekân türü">
        {['Tümü', ...new Set(briefing.venues.map((venue) => venue.kind))].map((kind) => {
          const active = venueKind === kind;
          return (
            <button
              type="button"
              key={kind}
              onClick={() => {
                setVenueKind(kind);
                setSelectedVenue(null);
                setShowAllFindings(false);
              }}
              className={`rounded-[2px] border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                active
                  ? 'border-[#20221e] bg-[#20221e] text-[#f4f2ea]'
                  : 'border-[#96988a] bg-[#fbfaf2] text-[#20221e] hover:bg-[#e7e8dc]'
              }`}
            >
              {kind}
            </button>
          );
        })}
      </div>

      {venues.some((v) => Number.isFinite(v.lat) && Number.isFinite(v.lon)) && (
        <div className="overflow-hidden rounded-[3px] border border-[#96988a]">
          <VenueMap venues={venues} selected={selectedVenue} onSelect={setSelectedVenue} />
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {(showAllFindings ? venues : venues.slice(0, 6)).map((venue) => {
          const isSel = venue.id === selectedVenue;
          return (
            <article
              key={venue.id}
              className={`flex flex-col justify-between rounded-[3px] border p-3.5 transition ${
                isSel
                  ? 'border-[#fd642d] border-l-4 bg-[#fff9f2]'
                  : 'border-[#b5b5a8] bg-[#fbfaf2]'
              }`}
            >
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#66695d]">
                  {venue.kind}
                </span>
                <h4 className="mt-0.5 text-sm font-bold tracking-tight text-[#20221e]">
                  {venue.name}
                </h4>
                <p className="mt-1 text-xs text-[#4a4e40]">
                  {venue.address || 'Açık adres için kaynağı incele.'}
                </p>
                {venue.scope === 'reference_radius' && (
                  <small className="mt-1 block font-mono text-[10px] text-[#66695d]">
                    REFERANS NOKTASININ 1 KM ÇEVRESİ
                  </small>
                )}
                <Sources item={venue} />
              </div>

              {Number.isFinite(venue.lat) && Number.isFinite(venue.lon) && (
                <button
                  type="button"
                  onClick={() => setSelectedVenue(venue.id)}
                  className="mt-3 inline-flex w-fit items-center gap-1 rounded-[2px] border border-[#96988a] bg-[#ecebe0] px-2.5 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
                >
                  <MapPin size={11} aria-hidden="true" />
                  <span>Haritada göster</span>
                </button>
              )}
            </article>
          );
        })}
      </div>

      {venues.length > 6 && (
        <button
          type="button"
          onClick={() => setShowAllFindings(!showAllFindings)}
          className="rounded-[2px] border border-[#96988a] bg-[#fbfaf2] px-3.5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
        >
          {showAllFindings ? 'Daha az göster' : `${venues.length} mekânın tamamını göster`}
        </button>
      )}
    </>
  );
}
