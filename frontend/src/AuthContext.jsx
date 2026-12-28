import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  clearPersonalProfile as clearLocalProfile,
  loadSavedProfile,
  profilePayloadForApi,
  sanitizePersonalProfile,
  savePersonalProfile as saveLocalProfile,
} from './personalProfile.mjs';
import {
  clearRemoteProfile,
  demoLogin,
  fetchMe,
  getAuthToken,
  loginAccount,
  logoutAccount,
  registerAccount,
  saveRemoteProfile,
  setAuthToken,
  updateAccountPlan,
} from './services/auth';
import AuthModal from './components/AuthModal';
import PlusUpgradeModal from './components/PlusUpgradeModal';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(getAuthToken()));
  const [personalProfile, setPersonalProfile] = useState(() => loadSavedProfile());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState('login');
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const applyAuthenticatedUser = useCallback(async (nextUser, { syncLocalIfRemoteEmpty = true } = {}) => {
    setUser(nextUser);
    const remoteProfile = sanitizePersonalProfile(nextUser?.personal_profile);
    if (remoteProfile) {
      saveLocalProfile(remoteProfile);
      setPersonalProfile(remoteProfile);
      return nextUser;
    }
    const localProfile = loadSavedProfile();
    if (syncLocalIfRemoteEmpty && localProfile) {
      try {
        const res = await saveRemoteProfile(profilePayloadForApi(localProfile));
        if (res?.user) {
          setUser(res.user);
          return res.user;
        }
      } catch {
        /* keep local profile */
      }
    }
    return nextUser;
  }, []);

  useEffect(() => {
    if (!getAuthToken()) {
      setAuthLoading(false);
      return undefined;
    }
    let cancelled = false;
    fetchMe()
      .then((res) => {
        if (!cancelled && res?.user) {
          applyAuthenticatedUser(res.user, { syncLocalIfRemoteEmpty: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthToken('');
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyAuthenticatedUser]);

  const openAuthModal = useCallback((tab = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const openUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(true);
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await loginAccount(email, password);
    setAuthToken(res.token);
    return applyAuthenticatedUser(res.user);
  }, [applyAuthenticatedUser]);

  const register = useCallback(async (name, email, password) => {
    const res = await registerAccount(name, email, password);
    setAuthToken(res.token);
    return applyAuthenticatedUser(res.user);
  }, [applyAuthenticatedUser]);

  const demoSignIn = useCallback(async (tier, opts = {}) => {
    const res = await demoLogin(tier, opts);
    setAuthToken(res.token);
    if (tier === 'free') {
      // Demo Free starts clean if its remote profile is empty
      const remote = sanitizePersonalProfile(res.user?.personal_profile);
      if (!remote) {
        clearLocalProfile();
        setPersonalProfile(null);
      }
    }
    return applyAuthenticatedUser(res.user, { syncLocalIfRemoteEmpty: tier !== 'free' });
  }, [applyAuthenticatedUser]);

  const logout = useCallback(async () => {
    await logoutAccount();
    setAuthToken('');
    setUser(null);
  }, []);

  const saveProfile = useCallback(async (nextProfile) => {
    const saved = saveLocalProfile(nextProfile);
    if (!saved) return null;
    setPersonalProfile(saved);
    if (getAuthToken()) {
      try {
        const res = await saveRemoteProfile(profilePayloadForApi(saved));
        if (res?.user) setUser(res.user);
      } catch {
        /* local profile already saved */
      }
    }
    return saved;
  }, []);

  const clearProfile = useCallback(async () => {
    clearLocalProfile();
    setPersonalProfile(null);
    if (getAuthToken()) {
      try {
        const res = await clearRemoteProfile();
        if (res?.user) setUser(res.user);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const switchPlan = useCallback(async (plan, opts = {}) => {
    const res = await updateAccountPlan(plan, opts);
    if (res?.user) setUser(res.user);
    return res?.user || null;
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getAuthToken()) return null;
    try {
      const res = await fetchMe();
      if (res?.user) setUser(res.user);
      return res?.user || null;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      authLoading,
      isPlus: user?.plan === 'plus',
      personalProfile,
      openAuthModal,
      openUpgradeModal,
      login,
      register,
      demoSignIn,
      logout,
      saveProfile,
      clearProfile,
      switchPlan,
      refreshMe,
    }),
    [
      user,
      authLoading,
      personalProfile,
      openAuthModal,
      openUpgradeModal,
      login,
      register,
      demoSignIn,
      logout,
      saveProfile,
      clearProfile,
      switchPlan,
      refreshMe,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
        onLogin={login}
        onRegister={register}
        onDemoSignIn={demoSignIn}
      />
      <PlusUpgradeModal
        open={upgradeModalOpen}
        user={user}
        onClose={() => setUpgradeModalOpen(false)}
        onSwitchPlan={switchPlan}
        onOpenAuth={openAuthModal}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
