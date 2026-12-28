import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, X } from 'lucide-react';
import './report/personalMode.css';

export default function AuthModal({
  open,
  initialTab = 'login',
  onClose,
  onLogin,
  onRegister,
  onDemoSignIn,
}) {
  const [tab, setTab] = useState(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyDemo, setBusyDemo] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError('');
      setBusy(false);
      setBusyDemo('');
      setShowPassword(false);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (tab === 'register') {
        await onRegister(name.trim(), email.trim(), password);
      } else {
        await onLogin(email.trim(), password);
      }
      setPassword('');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Giriş yapılamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo(tier) {
    setError('');
    setBusy(true);
    setBusyDemo(tier);
    try {
      await onDemoSignIn(tier, { resetTrial: tier === 'free' });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Demo girişi yapılamadı.');
    } finally {
      setBusy(false);
      setBusyDemo('');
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
        className="pro-auth-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        data-testid="auth-modal"
      >
        {/* Left Anodized Dark Panel — MahallEN Signature Hardware Aesthetic */}
        <aside className="pro-auth-side">
          <div>
            <div className="pro-brand">
              MahallEN<span>.</span>
            </div>
            <h2 className="pro-side-headline">
              Sana özel mahalle rehberi.
            </h2>
            <ul className="pro-side-specs">
              <li>
                <span>01</span>
                <p>Tek profil, baktığın her mahallede kayıtlı</p>
              </li>
              <li>
                <span>02</span>
                <p>Veteriner, okul, bütçe ve kırmızı çizgi taraması</p>
              </li>
              <li>
                <span>03</span>
                <p>Kişisel karşılaştırma ve seni tanıyan sohbet</p>
              </li>
            </ul>
          </div>

          <div className="pro-demo-dock">
            <span className="pro-demo-label">Hızlı demo girişi</span>
            <div className="pro-demo-buttons">
              <button
                type="button"
                disabled={busy}
                className="pro-demo-btn"
                data-testid="demo-free-btn"
                onClick={() => handleDemo('free')}
              >
                <span className="pro-demo-row">
                  <strong>{busyDemo === 'free' ? 'Bağlanıyor…' : 'Demo Free'}</strong>
                  <small>1 hak</small>
                </span>
                <em>Ücretsiz plan denemesi</em>
              </button>

              <button
                type="button"
                disabled={busy}
                className="pro-demo-btn is-plus"
                data-testid="demo-plus-btn"
                onClick={() => handleDemo('plus')}
              >
                <span className="pro-demo-row">
                  <strong>
                    <i className="pro-signal-dot" aria-hidden="true" />
                    {busyDemo === 'plus' ? 'Bağlanıyor…' : 'Demo Plus'}
                  </strong>
                  <small>Sınırsız</small>
                </span>
                <em>Hazır profille tüm özellikler açık</em>
              </button>
            </div>
          </div>
        </aside>

        {/* Right Warm Paper Form Column */}
        <div className="pro-auth-main">
          <div className="pro-auth-bar">
            <nav className="pro-seg-tabs" aria-label="Hesap sekmeleri">
              <button
                type="button"
                className={tab === 'login' ? 'is-active' : ''}
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
              >
                Giriş yap
              </button>
              <button
                type="button"
                className={tab === 'register' ? 'is-active' : ''}
                onClick={() => {
                  setTab('register');
                  setError('');
                }}
              >
                Kayıt ol
              </button>
            </nav>

            <button
              type="button"
              className="pro-close-btn"
              onClick={onClose}
              aria-label="Kapat"
            >
              <X size={16} />
            </button>
          </div>

          <div className="pro-auth-content">
            <div className="pro-auth-intro">
              <h3 id="auth-modal-title">
                {tab === 'login' ? 'Tekrar hoş geldin.' : 'Hesabını oluştur.'}
              </h3>
              <p>
                {tab === 'login'
                  ? 'Kayıtlı yaşam profilin ve kişisel mahalle analizlerinle devam et.'
                  : 'Profilini kaydet, 1 mahallede Sana Özel raporunu ücretsiz dene.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="pro-form">
              {tab === 'register' && (
                <div className="pro-field">
                  <label htmlFor="auth-name">Ad soyad</label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="name"
                    placeholder="Osman Kalkan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}

              <div className="pro-field">
                <label htmlFor="auth-email">E-posta</label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="ad@ornek.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="pro-field">
                <label htmlFor="auth-password">Şifre</label>
                <div className="pro-password-wrap">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                    placeholder="En az 6 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="pro-eye-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="pro-error" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="pro-submit-btn"
                data-testid="auth-submit"
              >
                <span>
                  {busy && !busyDemo
                    ? 'İşleniyor…'
                    : tab === 'register'
                      ? 'Hesap oluştur'
                      : 'Giriş yap'}
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </form>

            <p className="pro-auth-footnote">
              Standart 4 rapor modu (Genel, Öğrenci, Aile, Çalışan) giriş yapmadan herkese açıktır.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
