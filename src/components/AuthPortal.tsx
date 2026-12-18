import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { api } from '../lib/api';
import {
  DEFAULT_COLLEGE,
  type AuthSession,
  type BootstrapInfo,
  type PortalState,
} from '../shared/portalTypes';

export function AuthPortal({
  bootstrap,
  dark,
  onToggleDark,
  onAuthenticated,
  notify,
}: {
  bootstrap: BootstrapInfo;
  dark: boolean;
  onToggleDark: () => void;
  onAuthenticated: (session: AuthSession, state: PortalState) => void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  // Teacher Login
  const [tlCollege, setTlCollege] = useState('');
  const [tlId, setTlId] = useState('');
  const [tlPw, setTlPw] = useState('');

  // Teacher Registration
  const [rgCollege, setRgCollege] = useState('');
  const [rgName, setRgName] = useState('');
  const [rgCpw, setRgCpw] = useState('');
  const [rgNpw, setRgNpw] = useState('');

  // Admin Login / First-time Setup
  const [adPw, setAdPw] = useState('');
  const [suCollege, setSuCollege] = useState(DEFAULT_COLLEGE);
  const [suAdminPw, setSuAdminPw] = useState('');
  const [suCollegePw, setSuCollegePw] = useState('');

  const [busy, setBusy] = useState<'login' | 'register' | 'admin' | 'setup' | null>(null);

  function jumpTo(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = el.querySelector<HTMLElement>('input, select');
      if (input) setTimeout(() => input.focus(), 250);
    }
  }

  async function handleTeacherLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy('login');
    try {
      const res = await api.teacherLogin({
        college: tlCollege,
        teacherId: tlId,
        password: tlPw,
      });
      onAuthenticated(res.session, res.state);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Login failed.', true);
    } finally {
      setBusy(null);
    }
  }

  async function handleTeacherRegister(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy('register');
    try {
      const res = await api.teacherRegister({
        college: rgCollege,
        name: rgName,
        collegePassword: rgCpw,
        password: rgNpw,
      });
      onAuthenticated(res.session, res.state);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Registration failed.', true);
    } finally {
      setBusy(null);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy('admin');
    try {
      const res = await api.adminLogin(adPw);
      onAuthenticated(res.session, res.state);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Wrong admin password.', true);
    } finally {
      setBusy(null);
    }
  }

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy('setup');
    try {
      const res = await api.setup({
        college: suCollege,
        adminPassword: suAdminPw,
        collegePassword: suCollegePw,
      });
      notify('Portal is ready.');
      onAuthenticated(res.session, res.state);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Setup failed.', true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            {bootstrap.college || DEFAULT_COLLEGE}
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => jumpTo('box-tl')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Teacher login
            </button>
            <button
              type="button"
              onClick={() => jumpTo('box-rg')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              First time
            </button>
            <button
              type="button"
              onClick={() => jumpTo('box-ad')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Admin access
            </button>
          </nav>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{dark ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            B.Pharm Internal Assessment · Semesters I–VIII · Shared Register
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Internal marks &amp; question paper portal
          </h1>
          <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
            Faculty sign in to record Internal 1 &amp; 2 marks, view the live semester broadsheet, and submit confidential question papers.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          {/* Teacher login */}
          <section
            id="box-tl"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Teacher login</h2>
            {!bootstrap.configured ? (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                The portal has not been set up yet. Complete the Admin setup panel first.
              </p>
            ) : (
              <form onSubmit={handleTeacherLogin} className="mt-4 space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Already registered? Log in with your own password.
                </p>
                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    College name
                  </span>
                  <input
                    type="text"
                    required
                    value={tlCollege}
                    onChange={(e) => setTlCollege(e.target.value)}
                    placeholder="Type your college name"
                    autoComplete="off"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Your name
                  </span>
                  <select
                    required
                    value={tlId}
                    onChange={(e) => setTlId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Select your name</option>
                    {bootstrap.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Your password
                  </span>
                  <input
                    type="password"
                    required
                    value={tlPw}
                    onChange={(e) => setTlPw(e.target.value)}
                    autoComplete="current-password"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50"
                >
                  {busy === 'login' ? 'Signing in…' : 'Log in as teacher'}
                </button>

                {bootstrap.teachers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No teacher has registered yet. Use Teacher first time.
                  </p>
                ) : null}
              </form>
            )}
          </section>

          {/* Teacher first time */}
          <section
            id="box-rg"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Teacher first time</h2>
            {!bootstrap.configured ? (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                The portal has not been set up yet. Complete the Admin setup panel first.
              </p>
            ) : (
              <form onSubmit={handleTeacherRegister} className="mt-4 space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Register with the college password given by the college, then choose your own password.
                </p>
                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    College name
                  </span>
                  <input
                    type="text"
                    required
                    value={rgCollege}
                    onChange={(e) => setRgCollege(e.target.value)}
                    placeholder="Type your college name"
                    autoComplete="off"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Your full name
                  </span>
                  <input
                    type="text"
                    required
                    value={rgName}
                    onChange={(e) => setRgName(e.target.value)}
                    placeholder="e.g. Dr. A. K. Sahoo"
                    autoComplete="name"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    College password
                  </span>
                  <input
                    type="password"
                    required
                    value={rgCpw}
                    onChange={(e) => setRgCpw(e.target.value)}
                    autoComplete="off"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Create your own password
                  </span>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={rgNpw}
                    onChange={(e) => setRgNpw(e.target.value)}
                    placeholder="At least 4 characters"
                    autoComplete="new-password"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50"
                >
                  {busy === 'register' ? 'Registering…' : 'Register and enter'}
                </button>
              </form>
            )}
          </section>

          {/* Admin login / setup */}
          <section
            id="box-ad"
            className="bg-white dark:bg-slate-900 border border-teal-600/60 dark:border-teal-500/60 rounded-lg p-6"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {bootstrap.configured ? 'Admin login' : 'First-time portal setup'}
            </h2>
            {bootstrap.configured ? (
              <form onSubmit={handleAdminLogin} className="mt-4 space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Admin controls teachers, subjects, deadlines, students, and confidential question papers.
                </p>
                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Admin password
                  </span>
                  <input
                    type="password"
                    required
                    value={adPw}
                    onChange={(e) => setAdPw(e.target.value)}
                    autoComplete="current-password"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 disabled:opacity-50"
                >
                  {busy === 'admin' ? 'Opening…' : 'Open admin panel'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSetup} className="mt-4 space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Create the admin and college registration passwords before sharing this portal with teachers.
                </p>
                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    College name
                  </span>
                  <input
                    type="text"
                    required
                    value={suCollege}
                    onChange={(e) => setSuCollege(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                {!bootstrap.envAdminConfigured ? (
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Admin password (only you)
                    </span>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={suAdminPw}
                      onChange={(e) => setSuAdminPw(e.target.value)}
                      placeholder="At least 4 characters"
                      autoComplete="new-password"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </label>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Admin passcode is configured via server environment.
                  </p>
                )}

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    College password (given to teachers)
                  </span>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={suCollegePw}
                    onChange={(e) => setSuCollegePw(e.target.value)}
                    placeholder="At least 4 characters"
                    autoComplete="new-password"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50"
                >
                  {busy === 'setup' ? 'Creating portal…' : 'Create portal'}
                </button>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Semester I student list (105 students), a sample question paper format, and all subjects for Semesters I–VI and VIII are loaded automatically.
                </p>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
