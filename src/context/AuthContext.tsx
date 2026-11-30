import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { UserProfile } from '../types.ts';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  reauthToken: string;
  isLoading: boolean;
  inactivityMinutes: number;
  idleWarningSecondsLeft: number | null;
  sessionNotice: string;
  clearSessionNotice: () => void;
  setReauthToken: (tok: string) => void;
  updateLocalUser: (patch: Partial<UserProfile>) => void;
  signInWithGoogle: () => Promise<void>;
  setSession: (token: string, user: UserProfile, rememberSession?: boolean) => void;
  extendSession: () => Promise<void>;
  logout: (allDevices?: boolean, notice?: string) => Promise<void>;
  revalidateSession: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory; HttpOnly session cookie maintains browser refresh securely
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [reauthToken, setReauthToken] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [inactivityMinutes, setInactivityMinutes] = useState(10);
  const [warningBeforeSeconds, setWarningBeforeSeconds] = useState(60);
  const [idleWarningSecondsLeft, setIdleWarningSecondsLeft] = useState<number | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');
  const [terminateOnBrowserClose, setTerminateOnBrowserClose] = useState(false);

  const lastActiveRef = useRef<number>(Date.now());
  const loggingOutRef = useRef<boolean>(false);

  const buildHeaders = useCallback(
    (options: RequestInit = {}, overrideToken?: string | null) => {
      const headers = new Headers(options.headers || {});
      const activeTok = overrideToken !== undefined ? overrideToken : token;
      if (activeTok) {
        headers.set('Authorization', `Bearer ${activeTok}`);
      }
      if (reauthToken && !headers.has('x-reauth-token')) {
        headers.set('x-reauth-token', reauthToken);
      }
      const csrf = readCookie('sp_csrf');
      if (csrf && !headers.has('x-csrf-token')) {
        headers.set('x-csrf-token', csrf);
      }
      if (options.body && !headers.has('Content-Type') && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }
      return headers;
    },
    [token, reauthToken]
  );

  const updateLocalUser = useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const clearClientSession = useCallback(async (notice = '') => {
    setToken(null);
    setUser(null);
    setIdleWarningSecondsLeft(null);
    setTerminateOnBrowserClose(false);
    if (notice) setSessionNotice(notice);
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // Ignore Firebase signOut errors
    }
  }, []);

  const logout = useCallback(
    async (allDevices = false, notice = '') => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      try {
        const endpoint = allDevices ? '/api/auth/logout-all' : '/api/auth/logout';
        await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders({ method: 'POST' }),
        }).catch(() => {});
      } finally {
        await clearClientSession(notice);
        loggingOutRef.current = false;
      }
    },
    [buildHeaders, clearClientSession]
  );

  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const res = await fetch(url, {
        ...options,
        credentials: 'include',
        headers: buildHeaders(options),
      });
      if (res.status === 401) {
        try {
          const clone = res.clone();
          const body = await clone.json();
          if (body?.sessionExpired) {
            await clearClientSession(body.error || 'Your session expired. Please sign in again.');
          }
        } catch {
          // Ignore JSON parse errors
        }
      }
      return res;
    },
    [buildHeaders, clearClientSession]
  );

  const syncPolicyFromHeartbeat = useCallback(async (overrideToken?: string | null) => {
    try {
      const res = await fetch('/api/auth/heartbeat?passive=1', {
        credentials: 'include',
        cache: 'no-store',
        headers: buildHeaders({}, overrideToken),
      });
      if (res.status === 401) {
        await clearClientSession('Session revoked or expired. Please authenticate again.');
        return false;
      }
      if (res.ok) {
        const data = await res.json();
        if (typeof data.inactivityTimeoutMinutes === 'number') {
          setInactivityMinutes(data.inactivityTimeoutMinutes);
        }
        return true;
      }
    } catch {
      // Ignore transient network drops
    }
    return true;
  }, [buildHeaders, clearClientSession]);

  const revalidateSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        cache: 'no-store',
        headers: buildHeaders({}),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        await syncPolicyFromHeartbeat();
      } else if (res.status === 401) {
        await clearClientSession();
      }
    } catch {
      // Ignore network errors
    }
  }, [buildHeaders, clearClientSession, syncPolicyFromHeartbeat]);

  // Initial session hydration: check HttpOnly sp_session cookie first, then Firebase state
  useEffect(() => {
    let active = true;
    async function bootstrapSession() {
      try {
        const cookieRes = await fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (cookieRes.ok && active) {
          const data = await cookieRes.json();
          setUser(data.user);
          lastActiveRef.current = Date.now();
          await syncPolicyFromHeartbeat();
          if (active) setIsLoading(false);
          return;
        }
      } catch {
        // Fallback to Firebase observer
      }

      const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        if (fbUser) {
          try {
            const idToken = await fbUser.getIdToken();
            const res = await fetch('/api/auth/me', {
              credentials: 'include',
              cache: 'no-store',
              headers: { Authorization: `Bearer ${idToken}` },
            });
            if (res.ok && active) {
              const data = await res.json();
              setToken(idToken);
              setUser(data.user);
              lastActiveRef.current = Date.now();
              await syncPolicyFromHeartbeat(idToken);
            }
          } catch (err) {
            console.error('Failed to sync Firebase auth session:', err);
          }
        }
        if (active) setIsLoading(false);
      });

      return () => unsubscribe();
    }

    const cleanupPromise = bootstrapSession();
    return () => {
      active = false;
      cleanupPromise.then((fn) => {
        if (typeof fn === 'function') fn();
      });
    };
  }, [syncPolicyFromHeartbeat]);

  // Activity listener + automatic inactivity logout timer + passive server revocation check
  useEffect(() => {
    if (!user) {
      setIdleWarningSecondsLeft(null);
      return;
    }

    let lastRecorded = Date.now();
    const markActive = () => {
      const now = Date.now();
      // Do not silently dismiss the warning modal if countdown has already started; user must click Continue
      if (idleWarningSecondsLeft !== null) return;
      if (now - lastRecorded > 1000) {
        lastActiveRef.current = now;
        lastRecorded = now;
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'] as const;
    for (const ev of events) {
      window.addEventListener(ev, markActive, { passive: true });
    }

    const tickInterval = window.setInterval(() => {
      const timeoutMs = inactivityMinutes * 60_000;
      const warnMs = Math.min(timeoutMs - 10_000, warningBeforeSeconds * 1000);
      const idleMs = Date.now() - lastActiveRef.current;
      const remainingMs = timeoutMs - idleMs;

      if (remainingMs <= 0) {
        setIdleWarningSecondsLeft(0);
        void logout(false, `Automatically signed out after ${inactivityMinutes} minutes of inactivity.`);
      } else if (remainingMs <= warnMs) {
        setIdleWarningSecondsLeft(Math.ceil(remainingMs / 1000));
      } else if (idleWarningSecondsLeft !== null) {
        setIdleWarningSecondsLeft(null);
      }
    }, 1000);

    // Passive poll every 25s to catch server-side "Terminate All Active Sessions" or remote device logout
    const serverPollInterval = window.setInterval(() => {
      void syncPolicyFromHeartbeat();
    }, 25_000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, markActive);
      }
      window.clearInterval(tickInterval);
      window.clearInterval(serverPollInterval);
    };
  }, [user, inactivityMinutes, warningBeforeSeconds, idleWarningSecondsLeft, logout, syncPolicyFromHeartbeat]);

  // Back-button / bfcache guard: verify server session when navigating back or restoring cached history
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted || user) {
        void revalidateSession();
      }
    };
    const onPopState = () => {
      if (user) {
        void revalidateSession();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('popstate', onPopState);
    };
  }, [user, revalidateSession]);

  // Optional browser/tab exit session termination when rememberSession=false
  useEffect(() => {
    if (!user || !terminateOnBrowserClose) return;
    const handleUnload = () => {
      const csrf = readCookie('sp_csrf');
      void fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(csrf ? { 'x-csrf-token': csrf } : {}),
        },
      }).catch(() => {});
    };
    window.addEventListener('pagehide', handleUnload);
    return () => window.removeEventListener('pagehide', handleUnload);
  }, [user, terminateOnBrowserClose, token]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      throw new Error('Unable to verify Google Sign-In on server.');
    }
    const data = await res.json();
    setToken(idToken);
    setUser(data.user);
    setSessionNotice('');
    lastActiveRef.current = Date.now();
    await syncPolicyFromHeartbeat(idToken);
  }, [syncPolicyFromHeartbeat]);

  const setSession = useCallback(
    (newToken: string, newUser: UserProfile, rememberSession = true) => {
      setToken(newToken);
      setUser(newUser);
      setSessionNotice('');
      setIdleWarningSecondsLeft(null);
      setTerminateOnBrowserClose(!rememberSession);
      lastActiveRef.current = Date.now();
      void syncPolicyFromHeartbeat(newToken);
    },
    [syncPolicyFromHeartbeat]
  );

  const extendSession = useCallback(async () => {
    lastActiveRef.current = Date.now();
    setIdleWarningSecondsLeft(null);
    const res = await authFetch('/api/auth/extend-session', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.inactivityTimeoutMinutes === 'number') {
        setInactivityMinutes(data.inactivityTimeoutMinutes);
      }
      setWarningBeforeSeconds(60);
    }
  }, [authFetch]);

  const clearSessionNotice = useCallback(() => setSessionNotice(''), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        reauthToken,
        isLoading,
        inactivityMinutes,
        idleWarningSecondsLeft,
        sessionNotice,
        clearSessionNotice,
        setReauthToken,
        updateLocalUser,
        signInWithGoogle,
        setSession,
        extendSession,
        logout,
        revalidateSession,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
