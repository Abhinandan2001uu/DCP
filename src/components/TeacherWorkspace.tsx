import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  Download,
  FileText,
  LogOut,
  Moon,
  Sun,
  Table2,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import { downloadBlob, fmtDateTime } from '../lib/exports';
import {
  computeLockState,
  DEFAULT_FORMAT,
  fmtTotal,
  ROMAN,
  sheetKey,
  sid,
  type AuthSession,
  type PortalState,
  type QuestionItem,
} from '../shared/portalTypes';
import {
  BroadsheetView,
  FillStatusText,
  LockStatusText,
  MarksSheetEditor,
  PaperPreview,
  PaperStatusText,
  SemesterInternalBar,
  WindowBanner,
} from './SharedViews';

type TeacherTab = 'entry' | 'papers' | 'broad' | 'me';

function QuestionPaperEditor({
  state,
  token,
  teacherId,
  sem,
  intNum,
  subjectId,
  onBack,
  onStateUpdated,
  notify,
}: {
  state: PortalState;
  token: string;
  teacherId: string;
  sem: number;
  intNum: number;
  subjectId: string;
  onBack: () => void;
  onStateUpdated: (next: PortalState) => void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const subs = state.cfg.subjects[String(sem)] || [];
  const sub = subs.find((s) => sid(s) === subjectId);
  const format = state.cfg.paperFormat || DEFAULT_FORMAT;
  const key = sheetKey(sem, intNum, subjectId);
  const existingPaper = state.papers[teacherId]?.papers?.[key];

  const initialSecs = useMemo<QuestionItem[][]>(() => {
    return format.sections.map((sec, i) => {
      const arr: QuestionItem[] = [];
      for (let j = 0; j < sec.count; j++) {
        const o = existingPaper?.secs?.[i]?.[j];
        const opts = o?.o || [];
        arr.push({
          q: o?.q || '',
          o: [opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || ''],
          a: o?.a || '',
        });
      }
      return arr;
    });
  }, [existingPaper, format]);

  const [secs, setSecs] = useState<QuestionItem[][]>(initialSecs);
  const [notes, setNotes] = useState<string>(existingPaper?.notes || '');
  const [baseSnapshot, setBaseSnapshot] = useState<string>(() =>
    JSON.stringify([initialSecs, existingPaper?.notes || ''])
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaveArmed, setLeaveArmed] = useState(false);

  const dirty = useMemo(() => JSON.stringify([secs, notes]) !== baseSnapshot, [secs, notes, baseSnapshot]);
  const received = Boolean(existingPaper?.received);
  const status = existingPaper?.status;

  useEffect(() => {
    if (!leaveArmed) return;
    const t = setTimeout(() => setLeaveArmed(false), 4000);
    return () => clearTimeout(t);
  }, [leaveArmed]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  if (!sub) {
    return (
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <p className="text-sm text-slate-600 dark:text-slate-400">Subject not found.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-md"
        >
          Back to papers
        </button>
      </div>
    );
  }

  let totalQuestions = 0;
  let completedQuestions = 0;
  format.sections.forEach((sec, i) => {
    (secs[i] || []).forEach((q) => {
      totalQuestions += 1;
      const ok =
        q.q.trim() !== '' &&
        (sec.kind !== 'mcq' || (q.o.every((opt) => opt.trim() !== '') && Boolean(q.a)));
      if (ok) completedQuestions += 1;
    });
  });

  function updateQuestion(sIdx: number, qIdx: number, patch: Partial<QuestionItem>) {
    setSecs((prev) =>
      prev.map((secArr, i) =>
        i === sIdx ? secArr.map((item, j) => (j === qIdx ? { ...item, ...patch } : item)) : secArr
      )
    );
  }

  function updateOption(sIdx: number, qIdx: number, optIdx: number, value: string) {
    setSecs((prev) =>
      prev.map((secArr, i) =>
        i === sIdx
          ? secArr.map((item, j) => {
              if (j !== qIdx) return item;
              const nextOpts: [string, string, string, string] = [...item.o] as [
                string,
                string,
                string,
                string,
              ];
              nextOpts[optIdx] = value;
              return { ...item, o: nextOpts };
            })
          : secArr
      )
    );
  }

  function handleBack() {
    if (dirty && !leaveArmed) {
      setLeaveArmed(true);
      notify('You have unsaved changes. Press Back again to discard them.', true);
      return;
    }
    onBack();
  }

  async function handleSave(submit: boolean) {
    if (received || saving) return;
    if (submit) {
      for (let i = 0; i < format.sections.length; i++) {
        const sec = format.sections[i];
        for (let j = 0; j < (secs[i] || []).length; j++) {
          const item = secs[i][j];
          const incompleteMcq =
            sec.kind === 'mcq' && (item.o.some((opt) => !opt.trim()) || !item.a);
          if (!item.q.trim() || incompleteMcq) {
            notify(
              `${sec.name}, question ${j + 1} is incomplete.${
                sec.kind === 'mcq' ? ' Add all four options and the correct answer.' : ''
              }`,
              true
            );
            return;
          }
        }
      }
    }

    setSaving(true);
    try {
      const res = await api.savePaper(token, sem, intNum, subjectId, {
        secs,
        notes,
        submit,
      });
      onStateUpdated(res.state);
      setBaseSnapshot(JSON.stringify([secs, notes]));
      notify(submit ? 'Question paper submitted to admin.' : 'Draft saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save question paper.', true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{leaveArmed ? 'Discard and go back' : 'Back to papers'}</span>
        </button>
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Semester {ROMAN[sem]} · Internal {intNum}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{sub.name}</h2>
          <p className="mt-1 text-sm font-mono text-slate-500 dark:text-slate-400">{sub.code}</p>
        </div>

        {received ? (
          <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300">
            The admin has received this paper. It can no longer be edited.
          </div>
        ) : status === 'submitted' ? (
          <div className="px-3.5 py-2.5 rounded-md border border-teal-200 dark:border-teal-900/60 bg-teal-50 dark:bg-teal-950/40 text-sm text-teal-800 dark:text-teal-300">
            Submitted to admin. You can still edit and save until the admin marks it received.
          </div>
        ) : (
          <div className="px-3.5 py-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-700 dark:text-slate-300">
            Write the questions in the format below. Use Save draft to continue later, and Submit when finished. Only the admin can read submitted papers.
          </div>
        )}

        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <div>
            <strong>{format.title}</strong> · Max marks {fmtTotal(format)} · Time {format.duration}
          </div>
          {format.instructions ? <div className="whitespace-pre-line">{format.instructions}</div> : null}
        </div>
      </div>

      {format.sections.map((sec, sIdx) => {
        const markLabel = sec.attempt
          ? `Answer any ${sec.attempt} × ${sec.marks} = ${sec.attempt * sec.marks} marks`
          : `${sec.count} × ${sec.marks} = ${sec.count * sec.marks} marks`;

        return (
          <section
            key={`${sec.name}_${sIdx}`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {sec.name}
                  {sec.label ? ` – ${sec.label}` : ''}
                </h3>
                {sec.note ? <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sec.note}</p> : null}
              </div>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 font-mono">
                {markLabel}
              </span>
            </div>

            <div className="space-y-4">
              {(secs[sIdx] || []).map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-3"
                >
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Question {qIdx + 1}
                    </span>
                    <textarea
                      rows={sec.kind === 'long' ? 3 : 2}
                      disabled={received}
                      value={q.q}
                      onChange={(e) => updateQuestion(sIdx, qIdx, { q: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </label>

                  {sec.kind === 'mcq' ? (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(['A', 'B', 'C', 'D'] as const).map((letter, optIdx) => (
                          <label key={letter} className="flex items-center gap-2">
                            <span className="w-5 text-xs font-bold text-slate-500 dark:text-slate-400">
                              {letter}
                            </span>
                            <input
                              type="text"
                              disabled={received}
                              placeholder={`Option ${letter}`}
                              value={q.o[optIdx]}
                              onChange={(e) => updateOption(sIdx, qIdx, optIdx, e.target.value)}
                              className="flex-1 px-2.5 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
                            />
                          </label>
                        ))}
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                        <span>Correct answer</span>
                        <select
                          disabled={received}
                          value={q.a}
                          onChange={(e) => updateQuestion(sIdx, qIdx, { a: e.target.value })}
                          className="px-2.5 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
                        >
                          <option value="">Select</option>
                          {(['A', 'B', 'C', 'D'] as const).map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <label className="block">
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Note to admin (optional)
          </span>
          <textarea
            rows={2}
            disabled={received}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
          />
        </label>
      </div>

      {previewOpen ? (
        <div className="py-2">
          <PaperPreview
            college={state.cfg.college}
            sem={sem}
            intNum={intNum}
            subject={sub.name}
            code={sub.code}
            secs={secs}
            fmt={format}
            withKey={false}
          />
        </div>
      ) : null}

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900 border border-teal-600/50 dark:border-teal-500/50 rounded-lg shadow-sm">
        <div className="text-sm text-slate-700 dark:text-slate-300 tabular-nums">
          <strong>
            {completedQuestions} / {totalQuestions}
          </strong>{' '}
          questions complete
          {dirty ? (
            <span className="text-amber-700 dark:text-amber-400 font-medium"> · Unsaved changes</span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400"> · Saved</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen((v) => !v)}
            className="px-3.5 py-2 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {previewOpen ? 'Hide preview' : 'Preview'}
          </button>
          {!received ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="px-3.5 py-2 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Save draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {saving ? 'Submitting…' : 'Submit to admin'}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ---------- Teacher Workspace ---------- */
export function TeacherWorkspace({
  session,
  state,
  dark,
  onToggleDark,
  onLogout,
  onStateUpdated,
  notify,
}: {
  session: AuthSession;
  state: PortalState;
  dark: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  onStateUpdated: (next: PortalState) => void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const teacherId = session.teacherId || '';
  const [tab, setTab] = useState<TeacherTab>('entry');
  const [sem, setSem] = useState<number>(1);
  const [intNum, setIntNum] = useState<number>(1);
  const [onlyMine, setOnlyMine] = useState<boolean>(false);
  const [openSheetId, setOpenSheetId] = useState<string | null>(null);
  const [openPaperId, setOpenPaperId] = useState<string | null>(null);

  // Password change
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const subs = state.cfg.subjects[String(sem)] || [];
  const students = state.students[`s${sem}`]?.list || [];
  const format = state.cfg.paperFormat || DEFAULT_FORMAT;

  const navItems: { id: TeacherTab; label: string; icon: React.ReactNode }[] = [
    { id: 'entry', label: 'Enter marks', icon: <ClipboardList className="w-4 h-4 shrink-0" /> },
    { id: 'papers', label: 'Question papers', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'broad', label: 'Broadsheet', icon: <Table2 className="w-4 h-4 shrink-0" /> },
    { id: 'me', label: 'My profile', icon: <User className="w-4 h-4 shrink-0" /> },
  ];

  const assignedSubjects = useMemo(() => {
    const out: { sem: number; code: string; name: string }[] = [];
    Object.entries(state.assign).forEach(([k, a]) => {
      if (a.teacher !== teacherId) return;
      const [sStr, ...rest] = k.split('_');
      const sNum = Number(sStr);
      const subjectId = rest.join('_');
      const sub = (state.cfg.subjects[String(sNum)] || []).find((x) => sid(x) === subjectId);
      if (sub) out.push({ sem: sNum, code: sub.code, name: sub.name });
    });
    return out.sort((a, b) => a.sem - b.sem || a.code.localeCompare(b.code));
  }, [state.assign, state.cfg.subjects, teacherId]);

  function getEnteredCount(subjectId: string): number {
    const m = state.marks[sheetKey(sem, intNum, subjectId)];
    if (!m?.marks) return 0;
    let n = 0;
    students.forEach((s) => {
      const v = m.marks[s.roll];
      if (v !== undefined && v !== '') n++;
    });
    return n;
  }

  function getFillState(subjectId: string): 'done' | 'part' | 'none' {
    const n = getEnteredCount(subjectId);
    if (!n) return 'none';
    return students.length && n >= students.length ? 'done' : 'part';
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwBusy) return;
    setPwBusy(true);
    try {
      await api.changeTeacherPassword(session.token, oldPw, newPw);
      setOldPw('');
      setNewPw('');
      notify('Password updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update password.', true);
    } finally {
      setPwBusy(false);
    }
  }

  async function handleExportMine() {
    try {
      const data = await api.exportTeacherMine(session.token);
      downloadBlob('My internal marks.json', JSON.stringify(data), 'application/json');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.', true);
    }
  }

  const activeNavLabel = navItems.find((n) => n.id === tab)?.label || '';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-5 h-14 flex items-center border-b border-slate-200 dark:border-slate-800">
          <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {state.cfg.college}
          </span>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setOpenSheetId(null);
                  setOpenPaperId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{session.name}</div>
          <div className="mt-0.5">Faculty account</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate lg:hidden">
              {state.cfg.college}
            </span>
            <span className="hidden lg:inline text-slate-500 dark:text-slate-400">Faculty</span>
            <span className="hidden lg:inline text-slate-300 dark:text-slate-700">/</span>
            <span className="hidden lg:inline font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeNavLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-400 mr-1">
              {session.name}
            </span>
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log out</span>
            </button>
          </div>
        </header>

        {/* Mobile/Tablet Navigation */}
        <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 overflow-x-auto">
          <div className="flex items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setOpenSheetId(null);
                  setOpenPaperId(null);
                }}
                className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'border-teal-700 dark:border-teal-400 text-teal-700 dark:text-teal-300'
                    : 'border-transparent text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          {tab === 'entry' && openSheetId ? (
            <MarksSheetEditor
              state={state}
              token={session.token}
              sem={sem}
              intNum={intNum}
              subjectId={openSheetId}
              isAdmin={false}
              teacherId={teacherId}
              onBack={() => setOpenSheetId(null)}
              onStateUpdated={onStateUpdated}
              notify={notify}
            />
          ) : null}

          {tab === 'entry' && !openSheetId ? (
            <div className="space-y-4">
              <SemesterInternalBar
                sem={sem}
                intNum={intNum}
                onSemChange={setSem}
                onIntChange={setIntNum}
                rightSlot={
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyMine}
                      onChange={(e) => setOnlyMine(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700"
                    />
                    <span>Show only my subjects</span>
                  </label>
                }
              />

              <WindowBanner state={state} sem={sem} intNum={intNum} />

              {!students.length ? (
                <div className="px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
                  No student list for Semester {ROMAN[sem]} yet. The admin must add it in the Students tab before marks can be entered.
                </div>
              ) : null}

              {!subs.length ? (
                <div className="px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-600 dark:text-slate-400">
                  No subjects added for Semester {ROMAN[sem]} yet. Ask the admin to add them.
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 text-left">Code</th>
                          <th className="py-2.5 px-4 text-left">Subject</th>
                          <th className="py-2.5 px-4 text-left">Teacher</th>
                          <th className="py-2.5 px-4 text-right">Max</th>
                          <th className="py-2.5 px-4 text-right">Entered</th>
                          <th className="py-2.5 px-4 text-left">Status</th>
                          <th className="py-2.5 px-4 text-left">Window</th>
                          <th className="py-2.5 px-4 text-right" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {subs
                          .filter((s) => {
                            if (!onlyMine) return true;
                            const a = state.assign[`${sem}_${sid(s)}`];
                            return a && a.teacher === teacherId;
                          })
                          .map((s) => {
                            const id = sid(s);
                            const a = state.assign[`${sem}_${id}`];
                            const m = state.marks[sheetKey(sem, intNum, id)];
                            const ls = computeLockState(state.ctl, state.cfg.windows || {}, sem, intNum, id);
                            const n = getEnteredCount(id);
                            const fs = getFillState(id);
                            const mine = Boolean(a && a.teacher === teacherId);
                            const canEnter = (mine || !a) && ls.open;

                            return (
                              <tr
                                key={id}
                                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                              >
                                <td className="py-2.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {s.code}
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 min-w-[220px]">
                                  {s.name}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {a ? (
                                    <span>
                                      {a.name}
                                      {mine ? (
                                        <span className="ml-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                                          (You)
                                        </span>
                                      ) : null}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Unassigned</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300">
                                  {m?.max ? m.max : '—'}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {n} / {students.length}
                                </td>
                                <td className="py-2.5 px-4">
                                  <FillStatusText status={fs} />
                                </td>
                                <td className="py-2.5 px-4">
                                  <LockStatusText ls={ls} />
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setOpenSheetId(id)}
                                    className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                                      canEnter
                                        ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white'
                                        : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    {canEnter ? 'Enter marks' : 'View'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {tab === 'papers' && openPaperId ? (
            <QuestionPaperEditor
              state={state}
              token={session.token}
              teacherId={teacherId}
              sem={sem}
              intNum={intNum}
              subjectId={openPaperId}
              onBack={() => setOpenPaperId(null)}
              onStateUpdated={onStateUpdated}
              notify={notify}
            />
          ) : null}

          {tab === 'papers' && !openPaperId ? (
            <div className="space-y-4">
              <SemesterInternalBar
                sem={sem}
                intNum={intNum}
                onSemChange={setSem}
                onIntChange={setIntNum}
                rightSlot={
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Papers you submit can be read only by the admin.
                  </span>
                }
              />

              <div className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 text-sm text-slate-700 dark:text-slate-300">
                Paper format set by admin: <strong>{format.title}</strong> · {format.sections.length}{' '}
                section{format.sections.length > 1 ? 's' : ''} · {fmtTotal(format)} marks · {format.duration}
              </div>

              {(() => {
                const mineSubs = subs.filter((s) => {
                  const a = state.assign[`${sem}_${sid(s)}`];
                  return a && a.teacher === teacherId;
                });
                if (!mineSubs.length) {
                  return (
                    <div className="px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
                      You have no subject in Semester {ROMAN[sem]}. Take a subject by saving marks for it in Enter marks, or ask the admin to assign one.
                    </div>
                  );
                }
                const doc = state.papers[teacherId];
                return (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-4 text-left">Code</th>
                            <th className="py-2.5 px-4 text-left">Subject</th>
                            <th className="py-2.5 px-4 text-left">Paper status</th>
                            <th className="py-2.5 px-4 text-left">Last saved</th>
                            <th className="py-2.5 px-4 text-right" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {mineSubs.map((s) => {
                            const id = sid(s);
                            const p = doc?.papers?.[sheetKey(sem, intNum, id)];
                            return (
                              <tr key={id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                                  {s.code}
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                                  {s.name}
                                </td>
                                <td className="py-2.5 px-4">
                                  <PaperStatusText status={p?.status} received={p?.received} />
                                </td>
                                <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {p ? fmtDateTime(p.updatedAt) : '—'}
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setOpenPaperId(id)}
                                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white whitespace-nowrap shrink-0"
                                  >
                                    {p ? (p.received ? 'View' : 'Edit paper') : 'Write paper'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : null}

          {tab === 'broad' ? (
            <BroadsheetView state={state} sem={sem} onSemChange={setSem} />
          ) : null}

          {tab === 'me' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {session.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Your subjects</p>

                  <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                    {assignedSubjects.length ? (
                      assignedSubjects.map((m) => (
                        <div key={`${m.sem}_${m.code}`} className="py-2.5">
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            Sem {ROMAN[m.sem]} · {m.code}
                          </div>
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                            {m.name}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                        No subjects yet. Open Enter marks and pick one.
                      </p>
                    )}
                  </div>
                </section>

                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Change password
                  </h2>
                  <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                    <label className="block">
                      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Current password
                      </span>
                      <input
                        type="password"
                        required
                        value={oldPw}
                        onChange={(e) => setOldPw(e.target.value)}
                        autoComplete="current-password"
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        New password
                      </span>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        placeholder="At least 4 characters"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={pwBusy}
                      className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50"
                    >
                      {pwBusy ? 'Updating…' : 'Update password'}
                    </button>
                  </form>
                </section>
              </div>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Download personal copy
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Download a JSON archive of the marks and question papers you entered.
                </p>
                <button
                  type="button"
                  onClick={handleExportMine}
                  className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-4 h-4" />
                  <span>Save my entries file</span>
                </button>
              </section>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
