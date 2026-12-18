import React, { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './lib/api';
import type { AuthSession, BootstrapInfo, PortalState } from './shared/portalTypes';
import { AuthPortal } from './components/AuthPortal';
import { TeacherWorkspace } from './components/TeacherWorkspace';
import { AdminWorkspace } from './components/AdminWorkspace';

interface ToastItem {
  id: number;
  message: string;
  isError: boolean;
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [portalState, setPortalState] = useState<PortalState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('dcp_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    window.localStorage.setItem('dcp_theme', dark ? 'dark' : 'light');
  }, [dark]);

  const notify = useCallback((message: string, isError = false) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, isError ? 5000 : 2800);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const info = await api.bootstrap();
      setBootstrap(info);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to portal server.');
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  // Live background sync while signed in (every 6 seconds)
  useEffect(() => {
    if (!session || !portalState) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.fetchState(session.token, portalState.version);
        if (!res.unchanged && res.state) {
          setPortalState(res.state);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setSession(null);
          setPortalState(null);
          refreshBootstrap();
          notify('Session expired. Please sign in again.', true);
        }
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [session, portalState, refreshBootstrap, notify]);

  function handleAuthenticated(nextSession: AuthSession, nextState: PortalState) {
    setSession(nextSession);
    setPortalState(nextState);
  }

  function handleLogout() {
    setSession(null);
    setPortalState(null);
    refreshBootstrap();
  }

  return (
    <>
      {!bootstrap ? (
        <div className="min-h-screen flex items-center justify-center px-4">
          {loadError ? (
            <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 text-center space-y-3">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Connection issue
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
              <button
                type="button"
                onClick={refreshBootstrap}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 text-white"
              >
                Retry
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading portal…</p>
          )}
        </div>
      ) : !session || !portalState ? (
        <AuthPortal
          bootstrap={bootstrap}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onAuthenticated={handleAuthenticated}
          notify={notify}
        />
      ) : session.role === 'admin' ? (
        <AdminWorkspace
          session={session}
          state={portalState}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onLogout={handleLogout}
          onStateUpdated={setPortalState}
          notify={notify}
        />
      ) : (
        <TeacherWorkspace
          session={session}
          state={portalState}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onLogout={handleLogout}
          onStateUpdated={setPortalState}
          notify={notify}
        />
      )}

      {/* Toast stack */}
      <div
        role="status"
        aria-live="polite"
        className="fixed left-1/2 -translate-x-1/2 bottom-16 z-50 flex flex-col items-center gap-2 pointer-events-none max-w-[92vw]"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold shadow-lg ${
              t.isError
                ? 'bg-rose-700 text-white'
                : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
