import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut } from 'lucide-react';
import { navigate } from '../navigation.mjs';
import { useAuth } from '../AuthContext';

export default function AppShell({ children, activeRoute, headerExtra }) {
  const auth = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  function followLink(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const href = event.currentTarget.getAttribute('href');
    if (href === window.location.pathname && !window.location.search) {
      window.scrollTo({ top: 0 });
      return;
    }
    navigate(href);
  }

  return (
    <div className="station">
      <a className="skip" href="#main-content">İçeriğe geç</a>
      <header className="topline no-print">
        <a className="brand" href="/" onClick={followLink} aria-label="MahallEN ana sayfa">MahallEN.</a>
        <nav aria-label="Ana menü">
          <a href="/" onClick={followLink} aria-current={activeRoute === 'home' ? 'page' : undefined}>Keşfet</a>
          <a href="/karsilastir" onClick={followLink} aria-current={activeRoute === 'compare' ? 'page' : undefined}>Karşılaştır</a>
          {headerExtra}
          {auth && (
            auth.user ? (
              <div className="nav-account" ref={menuRef}>
                <button
                  type="button"
                  className="nav-account-btn"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  data-testid="nav-account-btn"
                  onClick={() => setMenuOpen((v) => !v)}
                >
                  <span>{auth.user.name}</span>
                  <small>{auth.isPlus ? 'Plus' : 'Free'}</small>
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
                {menuOpen && (
                  <div className="nav-account-menu" role="menu">
                    <div className="nav-account-info">
                      <strong>{auth.user.name}</strong>
                      <span>{auth.user.email}</span>
                      <small>
                        {auth.isPlus
                          ? 'MahallEN Plus · Sınırsız M5'
                          : `Free plan · ${auth.user.free_trials_remaining ?? 0} deneme hakkı`}
                      </small>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        auth.openUpgradeModal();
                      }}
                    >
                      {auth.isPlus ? 'Planı yönet (Plus)' : "MahallEN Plus'a geç"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setMenuOpen(false);
                        await auth.logout();
                      }}
                    >
                      <LogOut size={13} aria-hidden="true" />
                      <span>Çıkış yap</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="nav-login-btn"
                data-testid="nav-login-btn"
                onClick={() => auth.openAuthModal('login')}
              >
                Giriş yap
              </button>
            )
          )}
        </nav>
      </header>
      <div id="main-content" tabIndex={-1}>{children}</div>
      <footer className="foot no-print">
        <b>MahallEN.</b>
        <a href="#main-content">Başa dön ↑</a>
      </footer>
    </div>
  );
}
