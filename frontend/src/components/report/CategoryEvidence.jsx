import React from 'react';
import { Plus, X } from 'lucide-react';
import { SlideOverDrawer, CATEGORIES, Sources } from './reportDetails';
import RentEvidence from './evidence/RentEvidence';
import SocialEvidence from './evidence/SocialEvidence';
import TransportEvidence from './evidence/TransportEvidence';
import GeneralEvidence from './evidence/GeneralEvidence';

function formatDrawerMeta(meta, categoryKey, rentMode) {
  if (!meta) return null;
  const count = meta.sample_count;
  const label = meta.confidence_label || '';
  if (categoryKey === 'rent_cost' && count > 0) {
    const unit = rentMode === 'market_index' ? 'endeks' : 'ilan';
    return `${count} ${unit}${label ? ` · ${label}` : ''}`;
  }
  if (categoryKey === 'transportation' && count > 0) {
    return `${count} hat${label ? ` · ${label}` : ''}`;
  }
  if (categoryKey === 'social_life' && count > 0) {
    return `${count} nokta${label ? ` · ${label}` : ''}`;
  }
  if (categoryKey === 'safety_news' && count > 0) {
    return `${count} haber${label ? ` · ${label}` : ''}`;
  }
  if (categoryKey === 'earthquake_hazard' && count > 0) {
    return 'PGA gridi';
  }
  return label || null;
}

export default function CategoryEvidence({
  selectedCategoryDef,
  report,
  setActiveCategory,
  activeCategoryScore,
  activeCategoryMeta,
  assessment,
  activeCategory,
  openCategory,
  roomGroups,
  briefing,
  setRoom,
  roomGroup,
  roomPriceExtents,
  validBudget,
  activeRoomMedian,
  personalBudgetInput,
  setPersonalBudgetInput,
  personalFitScore,
  setVenueKind,
  setSelectedVenue,
  setShowAllFindings,
  venueKind,
  venues,
  selectedVenue,
  showAllFindings,
  findings,
  archivedNews,
  rationale,
}) {
  const metaText = selectedCategoryDef
    ? formatDrawerMeta(activeCategoryMeta, selectedCategoryDef.key, assessment?.calculation?.rent_mode)
    : null;

  return (
    <SlideOverDrawer
      open={Boolean(selectedCategoryDef)}
      title={selectedCategoryDef ? `${selectedCategoryDef.title} · ${report.name}` : ''}
      onClose={() => setActiveCategory(null)}
    >
      {selectedCategoryDef && (
        <>
          {/* TE Field Dossier Header + Edge-to-Edge Mechanical Tab Strip */}
          <header className="border-b border-[#a8a99b] bg-[#ecebe0]">
            <div className="flex items-center justify-between gap-3 border-b border-[#cecfc2] px-5 py-2.5 sm:px-6">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#55594d]">
                SAHA KANIT DOSYASI // {report.name.toLocaleUpperCase('tr-TR')}
              </span>
              <button
                type="button"
                onClick={() => setActiveCategory(null)}
                aria-label="Kategori ayrıntılarını kapat"
                className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#96988a] bg-[#fbfaf2] text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-2xl font-bold tracking-tight text-[#20221e]">
                  {selectedCategoryDef.title}
                </h3>
                {metaText && (
                  <span className="mt-1 inline-block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#55594d]">
                    {metaText}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1 rounded-[3px] border border-[#2d312a] bg-[#171a16] px-3 py-1.5 font-mono text-[#f6f7ee]">
                <strong className="text-2xl font-semibold leading-none tabular-nums">
                  {activeCategoryScore !== null ? activeCategoryScore : '—'}
                </strong>
                {activeCategoryScore !== null && (
                  <small className="text-[11px] text-[#8f9688]">/100</small>
                )}
              </div>
            </div>

            {/* 5-Tab TE Hairline Switcher */}
            <div
              className="grid grid-cols-5 border-t border-[#b5b5a8]"
              role="tablist"
              aria-label="Kategori geçişi"
            >
              {CATEGORIES.map((cat, idx) => {
                const active = cat.key === activeCategory;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => openCategory(cat.key)}
                    className={`flex items-center justify-center gap-1.5 border-r border-[#b5b5a8] px-2 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition last:border-r-0 ${
                      active
                        ? 'bg-[#20221e] text-[#f4f2ea]'
                        : 'bg-[#f8f7ef] text-[#4c5044] hover:bg-[#e3e4d7] hover:text-[#20221e]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-[#fd642d]' : 'bg-[#b5b6a8]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      <span className="hidden sm:inline">0{idx + 1} </span>
                      {cat.shortTitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </header>

          {/* Scrollable TE Dossier Body */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6" id="category-evidence">
            {activeCategory === 'rent_cost' &&
            (roomGroups.length > 0 || briefing.rent_benchmarks?.length > 0) ? (
              <RentEvidence
                roomGroups={roomGroups}
                setRoom={setRoom}
                roomGroup={roomGroup}
                roomPriceExtents={roomPriceExtents}
                validBudget={validBudget}
                activeRoomMedian={activeRoomMedian}
                personalBudgetInput={personalBudgetInput}
                setPersonalBudgetInput={setPersonalBudgetInput}
                personalFitScore={personalFitScore}
                assessment={assessment}
                briefing={briefing}
              />
            ) : activeCategory === 'social_life' && briefing.venues?.length > 0 ? (
              <SocialEvidence
                briefing={briefing}
                setVenueKind={setVenueKind}
                setSelectedVenue={setSelectedVenue}
                setShowAllFindings={setShowAllFindings}
                venueKind={venueKind}
                venues={venues}
                selectedVenue={selectedVenue}
                showAllFindings={showAllFindings}
              />
            ) : activeCategory === 'transportation' && briefing.routes?.length > 0 ? (
              <TransportEvidence briefing={briefing} />
            ) : (
              <GeneralEvidence
                activeCategory={activeCategory}
                briefing={briefing}
                findings={findings}
                showAllFindings={showAllFindings}
                setShowAllFindings={setShowAllFindings}
              />
            )}

            {activeCategory === 'safety_news' && archivedNews.length > 0 && (
              <details className="group border-t border-[#a8a99b] pt-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#20221e]">
                  <span>ESKİ VEYA TARİHSİZ KAYITLAR · {archivedNews.length}</span>
                  <Plus size={14} className="transition-transform group-open:rotate-45" />
                </summary>
                <div className="mt-3 space-y-2.5">
                  {archivedNews.map((item, i) => (
                    <article
                      key={i}
                      className="rounded-[3px] border border-[#b5b5a8] bg-[#fbfaf2] p-3.5"
                    >
                      <time className="font-mono text-[10.5px] font-semibold uppercase text-[#66695d]">
                        {item.date || 'TARİH DOĞRULANMADI'}
                      </time>
                      <p className="mt-1 text-xs leading-relaxed text-[#242720]">{item.text}</p>
                      <Sources item={item} />
                    </article>
                  ))}
                </div>
              </details>
            )}

            <details className="group border-t border-[#a8a99b] pt-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#20221e]">
                <span>PUANLAMA DAYANAĞI</span>
                <Plus size={14} className="transition-transform group-open:rotate-45" />
              </summary>
              <p className="mt-2 text-xs leading-relaxed text-[#4a4e40]">
                {rationale(activeCategory) || 'Kategori değerlendirme gerekçesi mevcut değil.'}
              </p>
            </details>
          </div>
        </>
      )}
    </SlideOverDrawer>
  );
}
