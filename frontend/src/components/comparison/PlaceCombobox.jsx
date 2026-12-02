import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, Search } from 'lucide-react';
import { suggestPlaces } from '../../services/places';
import { pilotPlaces } from '../../station/pilotPlaces';
import { sameSelection } from './comparisonData';

export default function PlaceCombobox({ id, label, accent, value, oppositeValue, resolvedData, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onEsc = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      suggestPlaces(query, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setResults(res?.results || []);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const displayTitle = resolvedData?.name || value.name;
  const displaySub =
    resolvedData?.district && resolvedData?.city
      ? `${resolvedData.district} / ${resolvedData.city}`
      : value.district && value.city
        ? `${value.district} / ${value.city}`
        : 'Mahalle seç';

  const dotClass = accent === 'emerald' ? 'bg-emerald-600' : 'bg-blue-600';

  return (
    <div ref={containerRef} className="relative flex-1">
      <label htmlFor={id} className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-slate-700">
        <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} aria-hidden="true" />
        <span>{label}</span>
      </label>

      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
          setTimeout(() => inputRef.current?.focus(), 20);
        }}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-card transition hover:border-slate-300"
      >
        <div className="min-w-0">
          <strong className="block truncate text-sm font-semibold text-slate-900">
            {displayTitle}
          </strong>
          <span className="block truncate text-xs text-slate-500">{displaySub}</span>
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className="combo-popover"
          data-channel={accent === 'emerald' ? 'left' : 'right'}
        >
          <div className="combo-search-bar">
            <div className="combo-search-box">
              <Search size={14} className="combo-search-icon" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Türkiye’den mahalle ara (en az 2 harf)…"
                className="combo-search-input"
              />
            </div>
          </div>

          <div className="combo-list" role="listbox" aria-label={`${label} seçenekleri`}>
            {query.trim().length < 2 ? (
              <>
                <div className="combo-section-head">
                  <span>HAZIR PİLOT RAPORLAR</span>
                  <span>{String(pilotPlaces.length).padStart(2, '0')}</span>
                </div>
                {pilotPlaces.map((pilot) => {
                  const disabled = sameSelection(pilot, oppositeValue);
                  const selected = sameSelection(pilot, value);
                  return (
                    <button
                      key={pilot.slug}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onChange(pilot);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`combo-option${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
                    >
                      <div className="combo-option-text">
                        <strong>{pilot.name}</strong>
                        <span>{pilot.district} / {pilot.city}</span>
                      </div>
                      <span className="combo-tag is-ready">HAZIR</span>
                    </button>
                  );
                })}
              </>
            ) : searching ? (
              <div className="combo-state">
                <RefreshCw size={13} className="animate-spin" aria-hidden="true" />
                <span>Mahalleler aranıyor…</span>
              </div>
            ) : results.length === 0 ? (
              <p className="combo-state">
                Eşleşen mahalle bulunamadı. İlçe veya şehir eklemeyi dene.
              </p>
            ) : (
              results.map((place) => {
                const candidate = {
                  kind: 'place',
                  id: place.id,
                  name: place.name,
                  district: place.district,
                  city: place.city,
                  report_available: place.report_available,
                };
                const disabled = sameSelection(candidate, oppositeValue);
                return (
                  <button
                    key={place.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onChange(candidate);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`combo-option${disabled ? ' is-disabled' : ''}`}
                  >
                    <div className="combo-option-text">
                      <strong>{place.name}</strong>
                      <span>{place.district} / {place.city}</span>
                    </div>
                    <span className={`combo-tag ${place.report_available ? 'is-ready' : 'is-pending'}`}>
                      {place.report_available ? 'RAPOR HAZIR' : 'ARAŞTIRMA'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
