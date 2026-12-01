import React, { useEffect, useState } from 'react';
import { Check, FileText, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import './reportLoading.css';

const stages = [
  {
    id: 'checking',
    code: 'DURAK 01',
    short: 'Kayıt kontrolü',
    title: 'Rapor kontrol ediliyor',
    text: 'Önce hazırlanmış kayıtlı rapor kontrol ediliyor.',
    Icon: MapPin,
  },
  {
    id: 'research',
    code: 'DURAK 02',
    short: 'Kaynak taraması',
    title: 'Mahallenin izi sürülüyor',
    text: 'Konut, ulaşım, yerel gündem ve sosyal yaşam kaynakları taranıyor.',
    Icon: Search,
  },
  {
    id: 'extraction',
    code: 'DURAK 03',
    short: 'Bulgu doğrulama',
    title: 'Bulgular ayrıştırılıyor',
    text: 'Kaynaklardaki ilanlar, hatlar, mekânlar ve tarihler doğrulanıyor.',
    Icon: SlidersHorizontal,
  },
  {
    id: 'writing',
    code: 'DURAK 04',
    short: 'Rehber sentezi',
    title: 'Mahalle raporu hazırlanıyor',
    text: 'Kaynaklı bulgular okunabilir bir değerlendirme raporuna dönüştürülüyor.',
    Icon: FileText,
  },
];

function formatElapsed(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function ReportLoading({ place, phase = 'checking' }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const index = phase === 'ready' ? 3 : Math.max(0, stages.findIndex((stage) => stage.id === phase));
  const current = stages[index];
  // Rail spans from center of stop 1 (12.5%) to center of stop 4 (87.5%) = 75% total width
  const litRailWidth = `${(index / (stages.length - 1)) * 75}%`;
  const locationLabel = [place?.district, place?.city].filter(Boolean).join(' / ') || 'Mahalle araştırması';

  return (
    <section
      className="tram-loader"
      data-testid="report-loading"
      aria-busy="true"
      aria-label="Mahalle raporu hazırlanıyor"
    >
      <div className="tram-board">
        {/* Top transit destination sign */}
        <header className="tram-sign">
          <div className="tram-sign-route">
            <div className="tram-sign-meta">
              <span className="tram-line-badge">HAT 04</span>
              <span>{locationLabel}</span>
            </div>
            <h2 id="report-title" className="tram-sign-title">
              {place?.name || 'Mahalle'} <span>raporu hazırlanıyor</span>
            </h2>
          </div>

          <div className="tram-sign-telemetry">
            <div className="tram-lcd">
              <span className="tram-lcd-label">SÜRE</span>
              <span className="tram-lcd-value">{formatElapsed(elapsed)}</span>
            </div>
          </div>
        </header>

        {/* Illuminated tramway station strip */}
        <div className="tram-route-stage">
          <div className="tram-track-shell">
            <div className="tram-rail-base" aria-hidden="true" />
            <div className="tram-rail-lit" style={{ width: litRailWidth }} aria-hidden="true" />

            <ol className="tram-stops" aria-label="Rapor hazırlama aşamaları">
              {stages.map(({ id, code, title, Icon }, i) => {
                const isDone = i < index;
                const isActive = i === index;
                const stateClass = isDone ? 'is-done' : isActive ? 'is-active' : 'is-pending';
                const stateLabel = isDone ? 'Geçildi' : isActive ? 'Şu an' : 'Sırada';

                return (
                  <li
                    key={id}
                    aria-current={isActive ? 'step' : undefined}
                    className={`tram-stop ${stateClass}`}
                  >
                    <span className="tram-lamp" aria-hidden="true">
                      {isDone ? <Check size={17} strokeWidth={2.5} /> : <Icon size={16} />}
                    </span>
                    <div className="tram-stop-body">
                      <span className="tram-stop-code">{code}</span>
                      <div className="tram-stop-name">{title}</div>
                    </div>
                    <span className="tram-stop-state">{stateLabel}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* Live station announcement footer */}
        <div className="tram-announcement">
          <div
            className="tram-announcement-live"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="tram-signal-dot" aria-hidden="true" />
            <div>
              <strong>{current.title}</strong>
              <p>{current.text}</p>
            </div>
          </div>

          <p className="tram-announcement-note">
            {elapsed >= 45
              ? 'Kaynakların yanıt süresine bağlı olarak tarama biraz daha sürebilir.'
              : 'Hazırlandığında sonraki ziyaretinde önbellekten anında açılır.'}
          </p>
        </div>
      </div>
    </section>
  );
}
