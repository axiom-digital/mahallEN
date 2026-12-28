import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import './report/personalMode.css';

const FREE_ITEMS = [
  'Standart 4 rapor modu (Genel, Öğrenci, Aile, Çalışan)',
  'Türkiye geneli mahalle arama, harita ve hava kalitesi',
  '1 mahallede tam Sana Özel (M5) deneme hakkı',
  'Kişisel profilin hesapta kalıcı saklanması',
];

const PLUS_ITEMS = [
  'Tüm mahallelerde sınırsız Sana Özel (M5) değerlendirme',
  'Veteriner, okul kademesi, bütçe esnekliği ve kırmızı çizgi taraması',
  'Kişiye özel kaynaklı AI karar özeti ve kontrol listesi',
  'Karşılaştırmada Sana Özel tablosu ve profilini bilen sohbet',
];

export default function PlusUpgradeModal({
  open,
  user,
  onClose,
  onSwitchPlan,
  onOpenAuth,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setBusy(false);
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isPlus = user?.plan === 'plus';

  async function handlePlanChange(nextPlan, resetTrial = false) {
    if (!user) {
      onClose?.();
      onOpenAuth?.('login');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSwitchPlan(nextPlan, { resetTrial });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Plan güncellenemedi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="pro-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="pro-plus-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plus-modal-title"
        data-testid="plus-upgrade-modal"
      >
        <header className="pro-plus-hero">
          <div className="pro-plus-hero-top">
            <span className="pro-plus-eyebrow">
              <i className="pro-signal-dot" aria-hidden="true" />
              MahallEN Plus
            </span>
            <button
              type="button"
              className="pro-close-btn is-dark"
              onClick={onClose}
              aria-label="Kapat"
            >
              <X size={16} />
            </button>
          </div>
          <h2 id="plus-modal-title">
            {isPlus ? 'MahallEN Plus hesabında aktif.' : 'Tüm mahallelerde Sana Özel.'}
          </h2>
          <p>
            Standart mahalle raporları her zaman ücretsiz kalır. Plus, kişisel karar motorunu baktığın her mahallede sınırsız açar.
          </p>
        </header>

        <div className="pro-plus-grid">
          <div className={`pro-tier-col ${!isPlus ? 'is-current' : ''}`}>
            <div className="pro-tier-head">
              <strong>Free</strong>
              <span>{!isPlus ? 'Mevcut plan' : 'Temel'}</span>
            </div>
            <ul className="pro-tier-list">
              {FREE_ITEMS.map((item) => (
                <li key={item}>
                  <Check size={13} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={`pro-tier-col is-featured ${isPlus ? 'is-current' : ''}`}>
            <div className="pro-tier-head">
              <strong>MahallEN Plus</strong>
              <span>{isPlus ? 'Aktif plan' : 'Önerilen'}</span>
            </div>
            <ul className="pro-tier-list">
              {PLUS_ITEMS.map((item) => (
                <li key={item}>
                  <Check size={13} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {error && (
          <div className="pro-plus-error-wrap">
            <p className="pro-error" role="alert">{error}</p>
          </div>
        )}

        <footer className="pro-plus-foot">
          <span className="pro-plus-note">
            Proje demosu · ödeme bilgisi alınmaz, plan değişikliği anında uygulanır.
          </span>
          <div className="pro-plus-actions">
            {isPlus ? (
              <button
                type="button"
                disabled={busy}
                className="pro-ghost-btn"
                data-testid="downgrade-free-btn"
                onClick={() => handlePlanChange('free', true)}
              >
                {busy ? 'Güncelleniyor…' : 'Free plana dön (denemeyi sıfırla)'}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                className="pro-submit-btn is-compact"
                data-testid="upgrade-plus-btn"
                onClick={() => handlePlanChange('plus', false)}
              >
                <span>{busy ? 'Aktifleştiriliyor…' : "MahallEN Plus'a geç"}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
