import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sliders,
  Sun,
  Table2,
  Upload,
  UserCheck,
  Users,
  BookOpen,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  downloadBlob,
  exportBroadsheetExcel,
  exportPaperWord,
  fmtDate,
  fmtDateTime,
  fromLocalInput,
  normalizeStudentRows,
  parseStudentSpreadsheet,
  renderPaperHtmlForWord,
  toLocalInput,
} from '../lib/exports';
import {
  computeLockState,
  DEFAULT_FORMAT,
  fmtTotal,
  ROMAN,
  sheetKey,
  sid,
  slug,
  type AuthSession,
  type PaperFormat,
  type PortalState,
  type QuestionKind,
  type QuestionPaper,
  type Student,
  type Subject,
  type TimeWindow,
} from '../shared/portalTypes';
import {
  BroadsheetView,
  ConfirmButton,
  FillStatusText,
  FlagIcon,
  LockStatusText,
  MarksSheetEditor,
  PaperPreview,
  PaperStatusText,
  SemesterInternalBar,
  WindowBanner,
} from './SharedViews';

type AdminTab =
  | 'dash'
  | 'papers'
  | 'fmt'
  | 'broad'
  | 'dead'
  | 'subj'
  | 'stud'
  | 'teach'
  | 'log'
  | 'set';

export function AdminWorkspace({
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
  const [tab, setTab] = useState<AdminTab>('dash');
  const [sem, setSem] = useState<number>(1);
  const [intNum, setIntNum] = useState<number>(1);
  const [openSheetId, setOpenSheetId] = useState<string | null>(null);
  const [viewPaperRef, setViewPaperRef] = useState<{ teacherId: string; key: string } | null>(null);
  const [unlockDurations, setUnlockDurations] = useState<Record<string, number>>({});

  // Deadlines draft
  const [windowsDraft, setWindowsDraft] = useState<Record<string, TimeWindow>>(
    () => state.cfg.windows || {}
  );
  useEffect(() => {
    setWindowsDraft(state.cfg.windows || {});
  }, [state.cfg.windows]);

  // Paper format draft
  const [fmtDraft, setFmtDraft] = useState<PaperFormat>(() =>
    JSON.parse(JSON.stringify(state.cfg.paperFormat || DEFAULT_FORMAT))
  );
  useEffect(() => {
    if (tab === 'fmt') {
      setFmtDraft(JSON.parse(JSON.stringify(state.cfg.paperFormat || DEFAULT_FORMAT)));
    }
  }, [tab, state.cfg.paperFormat]);

  // Subjects draft
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [subEdits, setSubEdits] = useState<Record<string, Subject>>({});

  // Students state
  const [stSem, setStSem] = useState<number>(1);
  const [pasteText, setPasteText] = useState('');
  const [copyFromSem, setCopyFromSem] = useState('');
  const [addStRoll, setAddStRoll] = useState('');
  const [addStName, setAddStName] = useState('');
  const studentFileRef = useRef<HTMLInputElement | null>(null);

  // Teachers state
  const [ntName, setNtName] = useState('');
  const [ntPw, setNtPw] = useState('');
  const [setTeacherPws, setSetTeacherPws] = useState<Record<string, string>>({});

  // Log state
  const [logFlagOnly, setLogFlagOnly] = useState(false);

  // Settings state
  const [collegeInput, setCollegeInput] = useState(state.cfg.college);
  const [newCpw, setNewCpw] = useState('');
  const [newApw, setNewApw] = useState('');
  const backupMergeRef = useRef<HTMLInputElement | null>(null);
  const backupReplaceRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCollegeInput(state.cfg.college);
  }, [state.cfg.college]);

  const subs = state.cfg.subjects[String(sem)] || [];
  const students = state.students[`s${sem}`]?.list || [];
  const stSemStudents = state.students[`s${stSem}`]?.list || [];

  const allPapers = useMemo(() => {
    const out: { teacherId: string; key: string; p: QuestionPaper }[] = [];
    Object.entries(state.papers).forEach(([tid, doc]) => {
      if (!doc?.papers) return;
      Object.entries(doc.papers).forEach(([k, p]) => {
        out.push({ teacherId: tid, key: k, p });
      });
    });
    return out;
  }, [state.papers]);

  const teacherList = useMemo(() => {
    return Object.values(state.teachers).sort((a, b) => a.name.localeCompare(b.name));
  }, [state.teachers]);

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dash', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'papers', label: 'Question papers', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'fmt', label: 'Paper format', icon: <Sliders className="w-4 h-4 shrink-0" /> },
    { id: 'broad', label: 'Broadsheet', icon: <Table2 className="w-4 h-4 shrink-0" /> },
    { id: 'dead', label: 'Deadlines', icon: <CalendarClock className="w-4 h-4 shrink-0" /> },
    { id: 'subj', label: 'Subjects', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
    { id: 'stud', label: 'Students', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'teach', label: 'Teachers', icon: <UserCheck className="w-4 h-4 shrink-0" /> },
    { id: 'log', label: 'Activity', icon: <Activity className="w-4 h-4 shrink-0" /> },
    { id: 'set', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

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

  function getFillState(sNum: number, iNum: number, subjectId: string): 'done' | 'part' | 'none' {
    const list = state.students[`s${sNum}`]?.list || [];
    const m = state.marks[sheetKey(sNum, iNum, subjectId)];
    if (!m?.marks) return 'none';
    let n = 0;
    list.forEach((s) => {
      const v = m.marks[s.roll];
      if (v !== undefined && v !== '') n++;
    });
    if (!n) return 'none';
    return list.length && n >= list.length ? 'done' : 'part';
  }

  // Dashboard metrics
  const dashMetrics = useMemo(() => {
    let total = 0;
    let complete = 0;
    let inProgress = 0;
    let locked = 0;

    for (let s = 1; s <= 8; s++) {
      const sList = state.cfg.subjects[String(s)] || [];
      const stuList = state.students[`s${s}`]?.list || [];
      sList.forEach((sub) => {
        const id = sid(sub);
        [1, 2].forEach((i) => {
          total++;
          const m = state.marks[sheetKey(s, i, id)];
          let entered = 0;
          if (m?.marks) {
            stuList.forEach((st) => {
              const v = m.marks[st.roll];
              if (v !== undefined && v !== '') entered++;
            });
          }
          if (entered > 0) {
            if (stuList.length && entered >= stuList.length) complete++;
            else inProgress++;
          }
          if (!computeLockState(state.ctl, state.cfg.windows || {}, s, i, id).open) {
            locked++;
          }
        });
      });
    }

    const dayAgo = Date.now() - 86400000;
    const flagged24h = state.log.filter((l) => Boolean(l.flag) && l.ts > dayAgo).length;
    const papersSubmitted = allPapers.filter((x) => x.p.status === 'submitted').length;

    return {
      teachers: Object.keys(state.teachers).length,
      complete,
      total,
      inProgress,
      locked,
      papersSubmitted,
      flagged24h,
    };
  }, [state, allPapers]);

  async function handleCtl(subjectId: string, action: 'unlock' | 'lock') {
    const durationMs = unlockDurations[subjectId] || 86400000;
    try {
      const res = await api.adminControlSheet(session.token, {
        sem,
        int: intNum,
        id: subjectId,
        action,
        durationMs,
      });
      onStateUpdated(res.state);
      notify(action === 'unlock' ? 'Sheet reopened.' : 'Sheet locked.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', true);
    }
  }

  async function handleSaveWindows() {
    try {
      const res = await api.adminSaveWindows(session.token, windowsDraft);
      onStateUpdated(res.state);
      notify('Time windows saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save time windows.', true);
    }
  }

  async function handleSaveSubjectRow(idx: number, updated: Subject) {
    const list = subs.map((s, i) => (i === idx ? updated : s));
    try {
      const res = await api.adminSaveSubjects(session.token, sem, list);
      onStateUpdated(res.state);
      notify('Saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save subject.', true);
    }
  }

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    const code = newSubCode.trim();
    const name = newSubName.trim();
    if (!code || !name) {
      notify('Enter both code and name.', true);
      return;
    }
    try {
      const res = await api.adminSaveSubjects(session.token, sem, [...subs, { code, name }]);
      onStateUpdated(res.state);
      setNewSubCode('');
      setNewSubName('');
      notify('Subject added.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not add subject.', true);
    }
  }

  async function handleRemoveSubject(idx: number) {
    const list = subs.filter((_, i) => i !== idx);
    try {
      const res = await api.adminSaveSubjects(session.token, sem, list);
      onStateUpdated(res.state);
      notify('Subject removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove subject.', true);
    }
  }

  async function handleAssignTeacher(subjectId: string, tid: string) {
    try {
      const res = await api.adminAssignTeacher(session.token, sem, subjectId, tid);
      onStateUpdated(res.state);
      notify('Saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not assign teacher.', true);
    }
  }

  async function saveStudentList(targetSem: number, list: Student[], successMsg: string) {
    try {
      const res = await api.adminSaveStudents(session.token, targetSem, list);
      onStateUpdated(res.state);
      notify(successMsg);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save students.', true);
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    const name = addStName.trim().toUpperCase();
    const roll = addStRoll.trim() || String(stSemStudents.length + 1);
    if (!name) {
      notify('Enter the student name.', true);
      return;
    }
    await saveStudentList(stSem, [...stSemStudents, { roll, name, doa: '' }], 'Student added.');
    setAddStRoll('');
    setAddStName('');
  }

  async function handleImportStudentFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const list = parseStudentSpreadsheet(buf);
      await saveStudentList(
        stSem,
        list,
        `${list.length} students saved for Semester ${ROMAN[stSem]}.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not read the file.', true);
    }
  }

  async function handlePasteStudents() {
    if (!pasteText.trim()) {
      notify('Paste your student list first.', true);
      return;
    }
    try {
      const rows = pasteText
        .trim()
        .split(/\r?\n/)
        .map((line) => line.split('\t'));
      const list = normalizeStudentRows(rows);
      await saveStudentList(
        stSem,
        list,
        `${list.length} students saved for Semester ${ROMAN[stSem]}.`
      );
      setPasteText('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid pasted data.', true);
    }
  }

  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.adminAddTeacher(session.token, ntName, ntPw);
      onStateUpdated(res.state);
      setNtName('');
      setNtPw('');
      notify(ntPw ? 'Teacher added with password.' : 'Teacher added.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not add teacher.', true);
    }
  }

  async function handleSetTeacherPw(tid: string, password: string) {
    try {
      const res = await api.adminSetTeacherPassword(session.token, tid, password);
      onStateUpdated(res.state);
      setSetTeacherPws((prev) => ({ ...prev, [tid]: '' }));
      notify(password === '' ? 'Password reset. Teacher can register again.' : 'Password set for teacher.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update password.', true);
    }
  }

  async function handleDeleteTeacher(tid: string) {
    try {
      const res = await api.adminDeleteTeacher(session.token, tid);
      onStateUpdated(res.state);
      notify('Teacher removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove teacher.', true);
    }
  }

  async function handleSaveFormat() {
    try {
      const res = await api.adminSavePaperFormat(session.token, fmtDraft);
      onStateUpdated(res.state);
      notify('Format saved. Teachers will see it now.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save paper format.', true);
    }
  }

  async function handleMarkReceived(teacherId: string, key: string) {
    try {
      const res = await api.adminMarkPaperReceived(session.token, teacherId, key);
      onStateUpdated(res.state);
      notify('Marked as received.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to mark received.', true);
    }
  }

  async function handleImportBackup(file: File, replace: boolean) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.adminImportBackup(session.token, parsed, replace);
      onStateUpdated(res.state);
      notify(`Imported ${res.importedCount} record${res.importedCount === 1 ? '' : 's'}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'That file is not a valid marks file.', true);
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
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setOpenSheetId(null);
                  setViewPaperRef(null);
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
          <div className="font-semibold text-slate-800 dark:text-slate-200">Administrator</div>
          <div className="mt-0.5">Full control</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate lg:hidden">
              {state.cfg.college}
            </span>
            <span className="hidden lg:inline text-slate-500 dark:text-slate-400">Admin</span>
            <span className="hidden lg:inline text-slate-300 dark:text-slate-700">/</span>
            <span className="hidden lg:inline font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeNavLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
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
                  setViewPaperRef(null);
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
          {/* DASHBOARD */}
          {tab === 'dash' && openSheetId ? (
            <MarksSheetEditor
              state={state}
              token={session.token}
              sem={sem}
              intNum={intNum}
              subjectId={openSheetId}
              isAdmin={true}
              onBack={() => setOpenSheetId(null)}
              onStateUpdated={onStateUpdated}
              notify={notify}
            />
          ) : null}

          {tab === 'dash' && !openSheetId ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                    {dashMetrics.teachers}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Teachers registered
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                    {dashMetrics.complete} / {dashMetrics.total}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Mark sheets complete
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                    {dashMetrics.inProgress}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">In progress</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                    {dashMetrics.locked}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Locked sheets</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
                    {dashMetrics.papersSubmitted}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Papers submitted
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                  <div
                    className={`text-2xl font-bold font-mono ${
                      dashMetrics.flagged24h
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {dashMetrics.flagged24h}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Flagged changes (24 h)
                  </div>
                </div>
              </div>

              {dashMetrics.flagged24h > 0 ? (
                <div className="px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
                  <strong>
                    {dashMetrics.flagged24h} change{dashMetrics.flagged24h > 1 ? 's were' : ' was'} made on
                    reopened or locked sheets in the last 24 hours.
                  </strong>{' '}
                  See the Activity tab for who changed what.
                </div>
              ) : null}

              <SemesterInternalBar
                sem={sem}
                intNum={intNum}
                onSemChange={setSem}
                onIntChange={setIntNum}
              />

              <WindowBanner state={state} sem={sem} intNum={intNum} />

              {!subs.length ? (
                <div className="px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-600 dark:text-slate-400">
                  No subjects added for Semester {ROMAN[sem]} yet. Add them in the Subjects tab.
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
                          <th className="py-2.5 px-4 text-left">Admin control</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {subs.map((s) => {
                          const id = sid(s);
                          const a = state.assign[`${sem}_${id}`];
                          const m = state.marks[sheetKey(sem, intNum, id)];
                          const ls = computeLockState(state.ctl, state.cfg.windows || {}, sem, intNum, id);
                          const n = getEnteredCount(id);
                          const fs = getFillState(sem, intNum, id);

                          return (
                            <tr key={id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {s.code}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 min-w-[200px]">
                                {s.name}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {a ? a.name : <span className="text-slate-400">Unassigned</span>}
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
                                  className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                                >
                                  Open
                                </button>
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="flex items-center gap-1.5 flex-nowrap">
                                  <select
                                    value={unlockDurations[id] ?? 86400000}
                                    onChange={(e) =>
                                      setUnlockDurations((prev) => ({
                                        ...prev,
                                        [id]: Number(e.target.value),
                                      }))
                                    }
                                    className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                                  >
                                    <option value={3600000}>1 hour</option>
                                    <option value={21600000}>6 hours</option>
                                    <option value={86400000}>1 day</option>
                                    <option value={259200000}>3 days</option>
                                    <option value={604800000}>7 days</option>
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => handleCtl(id, 'unlock')}
                                    className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                                  >
                                    Reopen
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCtl(id, 'lock')}
                                    className="px-2.5 py-1 text-xs font-semibold rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap shrink-0"
                                  >
                                    Lock
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {state.log.length > 0 ? (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
                    Latest activity
                  </h3>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {state.log.slice(0, 6).map((l, idx) => (
                      <div key={l.id || idx} className="py-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {fmtDateTime(l.ts)}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <strong className="text-slate-900 dark:text-slate-100">{l.who}</strong>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-slate-700 dark:text-slate-300">{l.action}</span>
                        {l.code ? (
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            · {l.code} I{l.int}
                          </span>
                        ) : null}
                        {l.flag ? (
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                            · <FlagIcon />
                            {l.flag}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {/* QUESTION PAPERS */}
          {tab === 'papers' ? (
            viewPaperRef ? (
              (() => {
                const p = state.papers[viewPaperRef.teacherId]?.papers?.[viewPaperRef.key];
                if (!p) {
                  setViewPaperRef(null);
                  return null;
                }
                const filename = `Sem ${ROMAN[p.sem]} - ${p.code} - Internal ${p.int} - Question Paper`.replace(
                  /[^A-Za-z0-9 -]/g,
                  ''
                );
                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setViewPaperRef(null)}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Back to papers</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-3">
                        <PaperStatusText status={p.status} received={p.received} />
                        {!p.received ? (
                          <button
                            type="button"
                            onClick={() => handleMarkReceived(viewPaperRef.teacherId, viewPaperRef.key)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Mark as received</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            exportPaperWord(
                              `${filename}.doc`,
                              renderPaperHtmlForWord(
                                {
                                  college: state.cfg.college,
                                  sem: p.sem,
                                  int: p.int,
                                  subject: p.subject,
                                  code: p.code,
                                  secs: p.secs,
                                  notes: p.notes,
                                  fmt: p.fmt,
                                },
                                true
                              )
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white whitespace-nowrap shrink-0"
                        >
                          <Download className="w-4 h-4" />
                          <span>Download for Word</span>
                        </button>
                      </div>
                    </div>

                    <PaperPreview
                      college={state.cfg.college}
                      sem={p.sem}
                      intNum={p.int}
                      subject={p.subject}
                      code={p.code}
                      secs={p.secs}
                      notes={p.notes}
                      fmt={p.fmt}
                      withKey={true}
                    />

                    <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                      Submitted by {p.teacherName} · last saved {fmtDateTime(p.updatedAt)}
                    </p>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-4">
                <SemesterInternalBar
                  sem={sem}
                  intNum={intNum}
                  onSemChange={setSem}
                  onIntChange={setIntNum}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => {
                        const list = allPapers.filter(
                          (x) =>
                            x.p.sem === sem &&
                            x.p.int === intNum &&
                            x.p.status === 'submitted'
                        );
                        if (!list.length) {
                          notify('No submitted papers for this semester and internal.', true);
                          return;
                        }
                        const html = list
                          .map((x) =>
                            renderPaperHtmlForWord(
                              {
                                college: state.cfg.college,
                                sem: x.p.sem,
                                int: x.p.int,
                                subject: x.p.subject,
                                code: x.p.code,
                                secs: x.p.secs,
                                notes: x.p.notes,
                                fmt: x.p.fmt,
                              },
                              true
                            )
                          )
                          .join('<br clear="all" style="page-break-before:always">');
                        exportPaperWord(
                          `Sem ${ROMAN[sem]} - Internal ${intNum} - Question Papers.doc`,
                          html
                        );
                      }}
                      className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      <span>Download all submitted (Word)</span>
                    </button>
                  }
                />

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 text-left">Code</th>
                          <th className="py-2.5 px-4 text-left">Subject</th>
                          <th className="py-2.5 px-4 text-left">Teacher</th>
                          <th className="py-2.5 px-4 text-left">Paper</th>
                          <th className="py-2.5 px-4 text-left">Last saved</th>
                          <th className="py-2.5 px-4 text-right" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {subs.map((s) => {
                          const id = sid(s);
                          const key = sheetKey(sem, intNum, id);
                          const found = allPapers.find((x) => x.key === key);
                          const a = state.assign[`${sem}_${id}`];
                          const p = found?.p;

                          return (
                            <tr key={id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                                {s.code}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                                {s.name}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {a ? a.name : <span className="text-slate-400">Unassigned</span>}
                              </td>
                              <td className="py-2.5 px-4">
                                <PaperStatusText status={p?.status} received={p?.received} />
                              </td>
                              <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {p ? fmtDateTime(p.updatedAt) : '—'}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                {p && p.status === 'submitted' && found ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViewPaperRef({ teacherId: found.teacherId, key: found.key })
                                    }
                                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white whitespace-nowrap shrink-0"
                                  >
                                    View
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    {p ? 'Not submitted yet' : '—'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {subs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-500 dark:text-slate-400">
                              No subjects in this semester.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )
          ) : null}

          {/* PAPER FORMAT */}
          {tab === 'fmt' ? (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Question paper format
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Teachers fill their question papers in this format. Papers already saved keep the format they were written in.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Paper title
                    </span>
                    <input
                      type="text"
                      value={fmtDraft.title}
                      onChange={(e) => setFmtDraft({ ...fmtDraft, title: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Time allowed
                    </span>
                    <input
                      type="text"
                      value={fmtDraft.duration}
                      onChange={(e) => setFmtDraft({ ...fmtDraft, duration: e.target.value })}
                      placeholder="e.g. 1 Hour"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    General instructions (one per line)
                  </span>
                  <textarea
                    rows={4}
                    value={fmtDraft.instructions}
                    onChange={(e) => setFmtDraft({ ...fmtDraft, instructions: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </label>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3 text-left">Section name</th>
                        <th className="py-2.5 px-3 text-left">Heading</th>
                        <th className="py-2.5 px-3 text-left">Type</th>
                        <th className="py-2.5 px-3 text-right">Questions</th>
                        <th className="py-2.5 px-3 text-right">Marks each</th>
                        <th className="py-2.5 px-3 text-right">Attempt (0 = all)</th>
                        <th className="py-2.5 px-3 text-left">Instruction line</th>
                        <th className="py-2.5 px-3 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {fmtDraft.sections.map((sec, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={sec.name}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, name: e.target.value } : s
                                  ),
                                }))
                              }
                              className="w-28 px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={sec.label}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, label: e.target.value } : s
                                  ),
                                }))
                              }
                              className="w-40 px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={sec.kind}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, kind: e.target.value as QuestionKind } : s
                                  ),
                                }))
                              }
                              className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            >
                              <option value="mcq">Multiple choice</option>
                              <option value="short">Short answer</option>
                              <option value="long">Long answer</option>
                            </select>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={1}
                              max={40}
                              value={Number.isNaN(sec.count) ? '' : sec.count}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, count: parseInt(e.target.value, 10) || 1 } : s
                                  ),
                                }))
                              }
                              className="w-20 px-2 py-1.5 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={Number.isNaN(sec.marks) ? '' : sec.marks}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, marks: parseFloat(e.target.value) || 1 } : s
                                  ),
                                }))
                              }
                              className="w-20 px-2 py-1.5 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              value={Number.isNaN(sec.attempt) ? 0 : sec.attempt}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, attempt: parseInt(e.target.value, 10) || 0 } : s
                                  ),
                                }))
                              }
                              className="w-20 px-2 py-1.5 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={sec.note}
                              onChange={(e) =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.map((s, i) =>
                                    i === idx ? { ...s, note: e.target.value } : s
                                  ),
                                }))
                              }
                              className="w-40 px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setFmtDraft((prev) => ({
                                  ...prev,
                                  sections: prev.sections.filter((_, i) => i !== idx),
                                }))
                              }
                              className="px-2.5 py-1 text-xs font-semibold rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFmtDraft((prev) => ({
                        ...prev,
                        sections: [
                          ...prev.sections,
                          {
                            name: `Section ${String.fromCharCode(65 + prev.sections.length)}`,
                            label: '',
                            kind: 'short',
                            count: 1,
                            marks: 1,
                            attempt: 0,
                            note: '',
                          },
                        ],
                      }))
                    }
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Add section
                  </button>
                  <button
                    type="button"
                    onClick={() => setFmtDraft(JSON.parse(JSON.stringify(DEFAULT_FORMAT)))}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Reset to sample
                  </button>
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold font-mono text-slate-800 dark:text-slate-200">
                    Total marks: {fmtTotal(fmtDraft)}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveFormat}
                    className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white"
                  >
                    Save format
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* BROADSHEET */}
          {tab === 'broad' ? (
            <BroadsheetView state={state} sem={sem} onSemChange={setSem} />
          ) : null}

          {/* DEADLINES */}
          {tab === 'dead' ? (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Entry time windows
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Set when teachers can enter marks for each internal. When the closing time passes, every sheet locks automatically. Leave blank for no limit.
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 text-left">Semester</th>
                        <th className="py-2.5 px-4 text-left">Internal</th>
                        <th className="py-2.5 px-4 text-left">Opens</th>
                        <th className="py-2.5 px-4 text-left">Closes</th>
                        <th className="py-2.5 px-4 text-left">Now</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {[1, 2, 3, 4, 5, 6, 7, 8].flatMap((s) =>
                        [1, 2].map((i) => {
                          const k = `${s}_${i}`;
                          const w = windowsDraft[k] || {};
                          const now = Date.now();
                          const statusText =
                            !w.open && !w.close ? (
                              <span className="text-xs text-slate-500 dark:text-slate-400">No limit</span>
                            ) : w.open && now < w.open ? (
                              <span className="text-xs text-slate-600 dark:text-slate-300">Not open yet</span>
                            ) : w.close && now > w.close ? (
                              <span className="text-xs font-medium text-rose-700 dark:text-rose-400">Closed</span>
                            ) : (
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Open</span>
                            );

                          return (
                            <tr key={k}>
                              <td className="py-2 px-4 font-medium">Semester {ROMAN[s]}</td>
                              <td className="py-2 px-4 text-slate-600 dark:text-slate-400">Internal {i}</td>
                              <td className="py-2 px-4">
                                <input
                                  type="datetime-local"
                                  value={toLocalInput(w.open)}
                                  onChange={(e) => {
                                    const ms = fromLocalInput(e.target.value);
                                    setWindowsDraft((prev) => ({
                                      ...prev,
                                      [k]: { ...prev[k], open: ms || undefined },
                                    }));
                                  }}
                                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                                />
                              </td>
                              <td className="py-2 px-4">
                                <input
                                  type="datetime-local"
                                  value={toLocalInput(w.close)}
                                  onChange={(e) => {
                                    const ms = fromLocalInput(e.target.value);
                                    setWindowsDraft((prev) => ({
                                      ...prev,
                                      [k]: { ...prev[k], close: ms || undefined },
                                    }));
                                  }}
                                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                                />
                              </td>
                              <td className="py-2 px-4">{statusText}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleSaveWindows}
                  className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white"
                >
                  Save all time windows
                </button>
              </div>
            </div>
          ) : null}

          {/* SUBJECTS */}
          {tab === 'subj' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  <span>Semester</span>
                  <select
                    value={sem}
                    onChange={(e) => {
                      setSem(Number(e.target.value));
                      setSubEdits({});
                    }}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-medium"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Semester {ROMAN[s]}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Assign a teacher to each subject. A teacher can also take an unassigned subject by saving marks.
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 text-left">Code</th>
                        <th className="py-2.5 px-4 text-left">Subject name</th>
                        <th className="py-2.5 px-4 text-left">Teacher</th>
                        <th className="py-2.5 px-4 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {subs.map((s, idx) => {
                        const id = sid(s);
                        const a = state.assign[`${sem}_${id}`];
                        const editKey = `${sem}_${idx}`;
                        const cur = subEdits[editKey] || s;

                        return (
                          <tr key={`${id}_${idx}`}>
                            <td className="py-2 px-4">
                              <input
                                type="text"
                                value={cur.code}
                                onChange={(e) =>
                                  setSubEdits((prev) => ({
                                    ...prev,
                                    [editKey]: { ...cur, code: e.target.value },
                                  }))
                                }
                                onBlur={() => {
                                  if (cur.code !== s.code) handleSaveSubjectRow(idx, cur);
                                }}
                                className="w-36 px-2.5 py-1.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                              />
                            </td>
                            <td className="py-2 px-4 min-w-[240px]">
                              <input
                                type="text"
                                value={cur.name}
                                onChange={(e) =>
                                  setSubEdits((prev) => ({
                                    ...prev,
                                    [editKey]: { ...cur, name: e.target.value },
                                  }))
                                }
                                onBlur={() => {
                                  if (cur.name !== s.name) handleSaveSubjectRow(idx, cur);
                                }}
                                className="w-full px-2.5 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                              />
                            </td>
                            <td className="py-2 px-4">
                              <select
                                value={a?.teacher || ''}
                                onChange={(e) => handleAssignTeacher(id, e.target.value)}
                                className="px-2.5 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                              >
                                <option value="">Unassigned</option>
                                {teacherList.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-4 text-right">
                              <ConfirmButton
                                label="Remove"
                                confirmLabel="Click again to remove"
                                onConfirm={() => handleRemoveSubject(idx)}
                                className="px-2.5 py-1 text-xs font-semibold rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400"
                              />
                            </td>
                          </tr>
                        );
                      })}
                      {subs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500 dark:text-slate-400">
                            No subjects yet for this semester.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>

              <form
                onSubmit={handleAddSubject}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Add a subject</h3>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    placeholder="Code, e.g. BP701T"
                    value={newSubCode}
                    onChange={(e) => setNewSubCode(e.target.value)}
                    className="w-44 px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="text"
                    placeholder="Subject name"
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    className="flex-1 min-w-[220px] px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white"
                  >
                    Add subject
                  </button>
                </div>
              </form>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Changing a code after marks were entered detaches those marks from the subject. Edit names freely.
              </p>
            </div>
          ) : null}

          {/* STUDENTS */}
          {tab === 'stud' ? (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    <span>Semester</span>
                    <select
                      value={stSem}
                      onChange={(e) => setStSem(Number(e.target.value))}
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-medium"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>
                          Semester {ROMAN[s]} ({(state.students[`s${s}`]?.list || []).length})
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={studentFileRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={handleImportStudentFile}
                    />
                    <button
                      type="button"
                      onClick={() => studentFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import Excel / CSV</span>
                    </button>

                    <select
                      value={copyFromSem}
                      onChange={(e) => setCopyFromSem(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    >
                      <option value="">Copy list from…</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8]
                        .filter((s) => s !== stSem && (state.students[`s${s}`]?.list || []).length > 0)
                        .map((s) => (
                          <option key={s} value={s}>
                            Semester {ROMAN[s]}
                          </option>
                        ))}
                    </select>

                    <ConfirmButton
                      label="Copy"
                      confirmLabel="Click again to replace"
                      onConfirm={() => {
                        const f = Number(copyFromSem);
                        if (!f) {
                          notify('Choose a semester to copy from.', true);
                          return;
                        }
                        const list = (state.students[`s${f}`]?.list || []).map((s) => ({ ...s }));
                        saveStudentList(stSem, list, 'List copied.');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                <details className="pt-1">
                  <summary className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    Paste from Excel
                  </summary>
                  <div className="mt-2 space-y-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Paste columns: Roll no, Name, DOA (roll and date optional). A header row is detected automatically. This replaces the list.
                    </p>
                    <textarea
                      rows={5}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder={'Roll no\tName\tDOA'}
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                    <ConfirmButton
                      label="Replace list with pasted data"
                      confirmLabel="Click again to replace"
                      onConfirm={handlePasteStudents}
                      className="px-3.5 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white"
                    />
                  </div>
                </details>
              </div>

              <div className="px-4 py-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300">
                Marks are stored against roll numbers. Do not renumber students after teachers have started entering marks.
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-auto max-h-[60vh]">
                  <table className="w-full border-collapse text-sm">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800">
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 text-left w-24">Roll</th>
                        <th className="py-2.5 px-4 text-left">Name</th>
                        <th className="py-2.5 px-4 text-left w-32">DOA</th>
                        <th className="py-2.5 px-4 text-right w-28" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {stSemStudents.map((st, idx) => (
                        <tr key={`${st.roll}_${idx}`}>
                          <td className="py-1.5 px-4">
                            <input
                              type="text"
                              defaultValue={st.roll}
                              onBlur={(e) => {
                                const val = e.target.value.trim();
                                if (!val || val === st.roll) return;
                                const next = stSemStudents.map((x, i) =>
                                  i === idx ? { ...x, roll: val } : x
                                );
                                saveStudentList(stSem, next, 'Saved.');
                              }}
                              className="w-20 px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-1.5 px-4">
                            <input
                              type="text"
                              defaultValue={st.name}
                              onBlur={(e) => {
                                const val = e.target.value.trim().toUpperCase();
                                if (!val || val === st.name) return;
                                const next = stSemStudents.map((x, i) =>
                                  i === idx ? { ...x, name: val } : x
                                );
                                saveStudentList(stSem, next, 'Saved.');
                              }}
                              className="w-full px-2.5 py-1 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="py-1.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                            {fmtDate(st.doa)}
                          </td>
                          <td className="py-1.5 px-4 text-right">
                            <ConfirmButton
                              label="Remove"
                              confirmLabel="Click again to remove"
                              onConfirm={() =>
                                saveStudentList(
                                  stSem,
                                  stSemStudents.filter((_, i) => i !== idx),
                                  'Student removed.'
                                )
                              }
                              className="px-2.5 py-1 text-xs font-semibold rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400"
                            />
                          </td>
                        </tr>
                      ))}
                      {stSemStudents.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500 dark:text-slate-400">
                            No students in this semester yet.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>

              <form
                onSubmit={handleAddStudent}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center gap-3"
              >
                <input
                  type="text"
                  placeholder="Roll"
                  value={addStRoll}
                  onChange={(e) => setAddStRoll(e.target.value)}
                  className="w-24 px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  placeholder="Student name"
                  value={addStName}
                  onChange={(e) => setAddStName(e.target.value)}
                  className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white"
                >
                  Add student
                </button>
              </form>
            </div>
          ) : null}

          {/* TEACHERS */}
          {tab === 'teach' ? (
            <div className="space-y-4">
              <form
                onSubmit={handleAddTeacher}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
              >
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Create a teacher login
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Teacher full name"
                    value={ntName}
                    onChange={(e) => setNtName(e.target.value)}
                    className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <input
                    type="password"
                    placeholder="Password for the teacher (optional)"
                    value={ntPw}
                    onChange={(e) => setNtPw(e.target.value)}
                    className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white"
                  >
                    Add teacher
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Give the teacher the name and password you set here. If you leave the password blank, the teacher registers with the college password.
                </p>
              </form>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 text-left">Name</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Subjects</th>
                        <th className="py-2.5 px-4 text-left">Set new password</th>
                        <th className="py-2.5 px-4 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {teacherList.map((t) => {
                        const subjCount = Object.values(state.assign).filter(
                          (a) => a.teacher === t.id
                        ).length;

                        return (
                          <tr key={t.id}>
                            <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                              {t.name}
                            </td>
                            <td className="py-2.5 px-4">
                              {t.hasPassword ? (
                                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  Registered
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                                  Password not set
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">{subjCount}</td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2">
                                <input
                                  type="password"
                                  placeholder="New password"
                                  value={setTeacherPws[t.id] || ''}
                                  onChange={(e) =>
                                    setSetTeacherPws((prev) => ({ ...prev, [t.id]: e.target.value }))
                                  }
                                  className="w-36 px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSetTeacherPw(t.id, setTeacherPws[t.id] || '')}
                                  className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                >
                                  Set
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <ConfirmButton
                                  label="Reset password"
                                  confirmLabel="Click again to reset"
                                  onConfirm={() => handleSetTeacherPw(t.id, '')}
                                  className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                />
                                <ConfirmButton
                                  label="Remove"
                                  confirmLabel="Click again to remove"
                                  onConfirm={() => handleDeleteTeacher(t.id)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400"
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {teacherList.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                            No teachers yet.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                After a reset the teacher uses Teacher first time with the college password and sets a new password, or you can set a new password for them directly. Removing a teacher keeps the marks they entered.
              </p>
            </div>
          ) : null}

          {/* ACTIVITY LOG */}
          {tab === 'log' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Activity log
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every save, reopen, lock, and password change, newest first.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logFlagOnly}
                    onChange={(e) => setLogFlagOnly(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span>Flagged only</span>
                </label>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="overflow-auto max-h-[70vh]">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800">
                      <tr className="border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 text-left">Time</th>
                        <th className="py-2.5 px-4 text-left">Who</th>
                        <th className="py-2.5 px-4 text-left">Action</th>
                        <th className="py-2.5 px-4 text-left">Subject</th>
                        <th className="py-2.5 px-4 text-left">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {state.log
                        .filter((l) => !logFlagOnly || Boolean(l.flag))
                        .map((l, idx) => (
                          <tr
                            key={l.id || idx}
                            className={
                              l.flag ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''
                            }
                          >
                            <td className="py-2.5 px-4 font-mono whitespace-nowrap text-slate-500 dark:text-slate-400">
                              {fmtDateTime(l.ts)}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {l.who}
                            </td>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              <div>{l.action}</div>
                              {l.flag ? (
                                <div className="mt-0.5 font-semibold text-amber-700 dark:text-amber-400">
                                  <FlagIcon />
                                  {l.flag}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                              {l.code ? (
                                <>
                                  <div className="font-mono">
                                    {l.code} · I{l.int} · Sem {l.sem ? ROMAN[l.sem] : ''}
                                  </div>
                                  <div>{l.subject}</div>
                                </>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 min-w-[240px]">
                              {l.detail || ''}
                            </td>
                          </tr>
                        ))}
                      {state.log.filter((l) => !logFlagOnly || Boolean(l.flag)).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                            No activity yet.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {/* SETTINGS */}
          {tab === 'set' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">College</h2>
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      College name
                    </span>
                    <input
                      type="text"
                      value={collegeInput}
                      onChange={(e) => setCollegeInput(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.adminUpdateSettings(session.token, {
                          kind: 'college',
                          college: collegeInput,
                        });
                        onStateUpdated(res.state);
                        notify('College name saved.');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed.', true);
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white"
                  >
                    Save name
                  </button>
                </section>

                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    College password
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Give this to teachers for first-time registration only.
                  </p>
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      New college password
                    </span>
                    <input
                      type="password"
                      value={newCpw}
                      onChange={(e) => setNewCpw(e.target.value)}
                      placeholder="At least 4 characters"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.adminUpdateSettings(session.token, {
                          kind: 'collegePassword',
                          password: newCpw,
                        });
                        onStateUpdated(res.state);
                        setNewCpw('');
                        notify('College password changed. Tell your teachers.');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed.', true);
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white"
                  >
                    Change college password
                  </button>
                </section>

                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Admin password
                  </h2>
                  <label className="block">
                    <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      New admin password
                    </span>
                    <input
                      type="password"
                      value={newApw}
                      onChange={(e) => setNewApw(e.target.value)}
                      placeholder="At least 4 characters"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.adminUpdateSettings(session.token, {
                          kind: 'adminPassword',
                          password: newApw,
                        });
                        onStateUpdated(res.state);
                        setNewApw('');
                        notify('Admin password changed.');
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Failed.', true);
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white"
                  >
                    Change admin password
                  </button>
                </section>
              </div>

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Export and backup
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const activeSems = [1, 2, 3, 4, 5, 6, 7, 8].filter(
                        (s) =>
                          (state.students[`s${s}`]?.list || []).length > 0 &&
                          (state.cfg.subjects[String(s)] || []).length > 0
                      );
                      if (!activeSems.length) {
                        notify('No semester has both students and subjects yet.', true);
                        return;
                      }
                      exportBroadsheetExcel(state, activeSems);
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white"
                  >
                    Download all semesters (Excel)
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const backup = await api.adminExportBackup(session.token);
                        downloadBlob(
                          'Internal marks backup.json',
                          JSON.stringify(backup),
                          'application/json'
                        );
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Backup failed.', true);
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Save full backup
                  </button>

                  <input
                    ref={backupMergeRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleImportBackup(f, false);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => backupMergeRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Load backup (merge)
                  </button>

                  <input
                    ref={backupReplaceRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleImportBackup(f, true);
                    }}
                  />
                  <ConfirmButton
                    label="Load backup (replace everything)"
                    confirmLabel="Click again: this overwrites setup data"
                    onConfirm={() => backupReplaceRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900"
                  />
                </div>
              </section>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
