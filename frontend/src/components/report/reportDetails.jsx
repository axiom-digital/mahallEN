import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowUpRight, Bus, ChevronDown, ShieldCheck, Users, Wallet } from 'lucide-react';

export const CATEGORIES = [
  { key: 'rent_cost', score: 'cost_affordability', title: 'Maliyet', shortTitle: 'Maliyet', Icon: Wallet },
  { key: 'social_life', score: 'social_life', title: 'Sosyal yaşam', shortTitle: 'Sosyal', Icon: Users },
  { key: 'transportation', score: 'transportation', title: 'Ulaşım', shortTitle: 'Ulaşım', Icon: Bus },
  { key: 'earthquake_hazard', score: 'disaster_resilience', title: 'Deprem ve ev seçimi', shortTitle: 'Deprem', Icon: Activity },
  { key: 'safety_news', score: 'safety', title: 'Güvenlik ve yerel haberler', shortTitle: 'Güvenlik', Icon: ShieldCheck },
];

const DAY_LABELS = {
  weekday: 'Hafta içi',
  saturday: 'Cumartesi',
  sunday: 'Pazar',
};

export function atPlace(name) {
  const vowels = name.toLocaleLowerCase('tr-TR').match(/[aeıioöuü]/g) || ['e'];
  const suffix = `${/[fstkçşhp]$/i.test(name) ? 't' : 'd'}${/[aıou]/.test(vowels.at(-1)) ? 'a' : 'e'}`;
  return `${name}’${suffix}`;
}

export function currency(value) {
  if (value == null) return 'Karşılaştırma yok';
  return `${Number(value).toLocaleString('tr-TR')} TL`;
}

export function safeHostname(rawUrl) {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return rawUrl;
  }
}

export function safeHref(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function Sources({ item }) {
  const unique = [...new Map((item.sources || []).map((source) => [source.url, source])).values()].filter(
    (source) => safeHref(source.url)
  );
  if (!unique.length) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      {unique.slice(0, 2).map((source) => {
        const href = safeHref(source.url);
        const label =
          source.title && !source.title.startsWith('http')
            ? source.title
            : safeHostname(source.url);
        return (
          <a
            key={source.url}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-[2px] border border-[#b5b5a8] bg-[#f4f2ea] px-2 py-0.5 font-mono text-[11px] font-medium text-[#20221e] transition hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
          >
            <span className="max-w-[200px] truncate">{label}</span>
            <ArrowUpRight size={11} aria-hidden="true" />
          </a>
        );
      })}
      {unique.length > 2 && (
        <details className="inline-block font-mono text-[11px] text-[#56564c]">
          <summary className="cursor-pointer rounded-[2px] border border-transparent px-1.5 py-0.5 font-semibold hover:border-[#b5b5a8] hover:bg-[#ecebe0] hover:text-[#20221e]">
            +{unique.length - 2} kaynak
          </summary>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {unique.slice(2).map((source) => (
              <a
                key={source.url}
                href={safeHref(source.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#b5b5a8] bg-[#fbfaf2] px-2 py-0.5 font-mono text-[11px] font-medium text-[#20221e] hover:border-[#20221e] hover:bg-[#20221e] hover:text-[#f4f2ea]"
              >
                <span>{source.title || safeHostname(source.url)}</span>
                <ArrowUpRight size={11} aria-hidden="true" />
              </a>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function RouteTimetableTabs({ schedule }) {
  const availableDays = Object.keys(schedule.days || {});
  const [activeDay, setActiveDay] = useState(availableDays[0] || 'weekday');
  const currentService = schedule.days?.[activeDay];

  if (!availableDays.length) return null;

  return (
    <details className="mt-3 rounded-[3px] border border-[#b5b5a8] bg-[#f4f2ea]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 font-mono text-xs font-semibold text-[#20221e] hover:bg-[#e8e7da]">
        <span>{schedule.direction} · SEFER SAATLERİ</span>
        <ChevronDown size={14} className="shrink-0 text-[#56564c]" />
      </summary>
      <div className="border-t border-[#b5b5a8] bg-[#fbfaf2] p-3.5">
        <p className="mb-3 text-[11px] text-[#56564c]">
          Uç duraktan hareket saatleridir; mahalleden geçiş veya canlı bekleme süresi değildir.
        </p>
        <div className="mb-3 inline-flex rounded-[2px] border border-[#9e9f91] bg-[#ecebe0] p-0.5" role="tablist">
          {availableDays.map((day) => (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={activeDay === day}
              onClick={() => setActiveDay(day)}
              className={`rounded-[2px] px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                activeDay === day
                  ? 'bg-[#20221e] text-[#f4f2ea]'
                  : 'text-[#4a4e40] hover:text-[#20221e]'
              }`}
            >
              {DAY_LABELS[day] || day}
            </button>
          ))}
        </div>

        {currentService && (
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono font-bold tabular-nums text-[#20221e]">
                {currentService.first} – {currentService.last}
              </span>
              <span className="rounded-[2px] border border-[#c6c7ba] bg-[#f4f2ea] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#4a4e40]">
                {currentService.count} HAREKET
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(currentService.times || []).map((time, idx) => (
                <span
                  key={idx}
                  className="rounded-[2px] border border-[#c6c7ba] bg-[#f4f2ea] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#20221e]"
                >
                  {time}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}

export function SlideOverDrawer({ open, title, onClose, children }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-[#171a16]/55 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="guide-drawer flex h-full w-full max-w-2xl flex-col border-l-2 border-[#7c7f72] bg-[#f4f2ea] text-[#20221e] outline-none animate-slide-in-right"
      >
        {children}
      </aside>
    </div>
  );
}
