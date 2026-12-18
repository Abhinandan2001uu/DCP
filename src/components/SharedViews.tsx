import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Download,
  Lock,
  Search,
} from 'lucide-react';
import {
  computeLockState,
  DEFAULT_COLLEGE,
  DEFAULT_FORMAT,
  fmtTotal,
  norm,
  parseMark,
  parseMax,
  ROMAN,
  sheetKey,
  sid,
  type LockStatus,
  type PaperFormat,
  type PortalState,
  type QuestionItem,
} from '../shared/portalTypes';
import { exportBroadsheetExcel, fmtDateTime, relTime } from '../lib/exports';
import { api } from '../lib/api';

/* ---------- Double-click confirm button (no window.confirm) ---------- */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  className = '',
  disabled = false,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        onConfirm();
      }}
      className={className}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

/* ---------- Unboxed status indicators (Zero-pill discipline) ---------- */
export function LockStatusText({ ls }: { ls: LockStatus }) {
  if (ls.why === 'ext') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Reopened · {relTime(ls.at)}</span>
      </span>
    );
  }
  if (ls.open) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <Check className="w-3.5 h-3.5 shrink-0" />
        <span>{ls.at ? `Open · ${relTime(ls.at)}` : 'Open'}</span>
      </span>
    );
  }
  if (ls.why === 'early') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Opens {fmtDateTime(ls.at)}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
      <Lock className="w-3.5 h-3.5 shrink-0" />
      <span>Locked</span>
    </span>
  );
}

export function FillStatusText({ status }: { status: 'done' | 'part' | 'none' }) {
  if (status === 'done') {
    return (
      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        Complete
      </span>
    );
  }
  if (status === 'part') {
    return (
      <span className="text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        In progress
      </span>
    );
  }
  return <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Not started</span>;
}

export function PaperStatusText({ status, received }: { status?: 'draft' | 'submitted'; received?: boolean }) {
  if (!status) {
    return <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Not started</span>;
  }
  if (received) {
    return (
      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        Received by admin
      </span>
    );
  }
  if (status === 'submitted') {
    return (
      <span className="text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
        Submitted
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
      Draft
    </span>
  );
}

export function SemesterInternalBar({
  sem,
  intNum,
  onSemChange,
  onIntChange,
  rightSlot,
}: {
  sem: number;
  intNum: number;
  onSemChange: (sem: number) => void;
  onIntChange: (intNum: number) => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>Semester</span>
          <select
            value={sem}
            onChange={(e) => onSemChange(Number(e.target.value))}
            className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s}>
                Semester {ROMAN[s]}
              </option>
            ))}
          </select>
        </label>

        <div
          role="group"
          aria-label="Internal assessment"
          className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5"
        >
          {[1, 2].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => onIntChange(i)}
              aria-pressed={intNum === i}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                intNum === i
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Internal {i}
            </button>
          ))}
        </div>
      </div>

      {rightSlot ? <div className="flex items-center gap-3">{rightSlot}</div> : null}
    </div>
  );
}

export function WindowBanner({ state, sem, intNum }: { state: PortalState; sem: number; intNum: number }) {
  const w = state.cfg.windows?.[`${sem}_${intNum}`] || {};
  const now = Date.now();

  if (!w.open && !w.close) {
    return (
      <div className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 text-sm text-slate-700 dark:text-slate-300">
        No time window set by admin for this internal. Marks can be entered now.
      </div>
    );
  }
  if (w.open && now < w.open) {
    return (
      <div className="px-4 py-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
        Entry opens on <strong>{fmtDateTime(w.open)}</strong>.
      </div>
    );
  }
  if (w.close && now > w.close) {
    return (
      <div className="px-4 py-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-800 dark:text-rose-300">
        Entry closed on <strong>{fmtDateTime(w.close)}</strong>. Sheets are locked. Contact the admin to reopen a sheet.
      </div>
    );
  }
  return (
    <div className="px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300">
      Entry open{w.close ? (
        <>
          {' '}
          until <strong>{fmtDateTime(w.close)}</strong> ({relTime(w.close)})
        </>
      ) : null}
      . Saved marks are locked automatically after the closing time.
    </div>
  );
}

/* ---------- Marks Sheet Editor ---------- */
export function MarksSheetEditor({
  state,
  token,
  sem,
  intNum,
  subjectId,
  isAdmin,
  teacherId,
  onBack,
  onStateUpdated,
  notify,
}: {
  state: PortalState;
  token: string;
  sem: number;
  intNum: number;
  subjectId: string;
  isAdmin: boolean;
  teacherId?: string;
  onBack: () => void;
  onStateUpdated: (next: PortalState) => void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const subs = state.cfg.subjects[String(sem)] || [];
  const sub = subs.find((s) => sid(s) === subjectId);
  const students = state.students[`s${sem}`]?.list || [];
  const key = sheetKey(sem, intNum, subjectId);
  const existingDoc = state.marks[key];
  const assignment = state.assign[`${sem}_${subjectId}`] || null;
  const ls = computeLockState(state.ctl, state.cfg.windows || {}, sem, intNum, subjectId);
  const isMine = Boolean(assignment && teacherId && assignment.teacher === teacherId);
  const canEdit = isAdmin || ((isMine || !assignment) && ls.open);

  const [maxStr, setMaxStr] = useState<string>(() => (existingDoc?.max ? String(existingDoc.max) : ''));
  const [marks, setMarks] = useState<Record<string, string>>(() => ({ ...(existingDoc?.marks || {}) }));
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify([existingDoc?.max ? String(existingDoc.max) : '', existingDoc?.marks || {}])
  );
  const [saving, setSaving] = useState(false);
  const [savedTimeLabel, setSavedTimeLabel] = useState('');
  const [leaveArmed, setLeaveArmed] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const maxInputRef = useRef<HTMLInputElement | null>(null);

  const dirty = useMemo(() => JSON.stringify([maxStr, marks]) !== savedSnapshot, [maxStr, marks, savedSnapshot]);

  // Sync incoming external changes only if the user has no unsaved edits
  useEffect(() => {
    const incomingSnap = JSON.stringify([
      existingDoc?.max ? String(existingDoc.max) : '',
      existingDoc?.marks || {},
    ]);
    if (!dirty && incomingSnap !== savedSnapshot) {
      setMaxStr(existingDoc?.max ? String(existingDoc.max) : '');
      setMarks({ ...(existingDoc?.marks || {}) });
      setSavedSnapshot(incomingSnap);
    }
  }, [existingDoc, dirty, savedSnapshot]);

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
          Back to subjects
        </button>
      </div>
    );
  }

  const parsedMax = parseMax(maxStr);
  let enteredCount = 0;
  let invalidCount = 0;
  students.forEach((s) => {
    const v = marks[s.roll];
    if (v !== undefined && String(v).trim() !== '') {
      enteredCount++;
      if (!parseMark(v, parsedMax).ok) invalidCount++;
    }
  });

  function handleBack() {
    if (dirty && !leaveArmed) {
      setLeaveArmed(true);
      notify('You have unsaved marks. Press Back again to discard them.', true);
      return;
    }
    onBack();
  }

  async function handleSave() {
    if (!canEdit || saving) return;
    if (maxStr.trim() !== '' && parsedMax === null) {
      notify('Maximum marks must be a number above 0.', true);
      maxInputRef.current?.focus();
      return;
    }
    const anyEntered = students.some((s) => String(marks[s.roll] ?? '').trim() !== '');
    if (anyEntered && parsedMax === null) {
      notify('Enter the maximum marks first.', true);
      maxInputRef.current?.focus();
      return;
    }
    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      const v = marks[s.roll];
      if (v === undefined || String(v).trim() === '') continue;
      if (!parseMark(v, parsedMax).ok) {
        notify(`Roll ${s.roll} has an invalid mark (must be a number up to ${parsedMax}, or AB).`, true);
        inputRefs.current[i]?.focus();
        return;
      }
    }

    setSaving(true);
    try {
      const res = await api.saveMarks(token, sem, intNum, subjectId, { max: maxStr, marks });
      onStateUpdated(res.state);
      const updatedDoc = res.state.marks[key];
      const nextMax = updatedDoc?.max ? String(updatedDoc.max) : '';
      const nextMarks = { ...(updatedDoc?.marks || {}) };
      setMaxStr(nextMax);
      setMarks(nextMarks);
      setSavedSnapshot(JSON.stringify([nextMax, nextMarks]));
      if (res.noChange) {
        notify('No changes to save.');
      } else {
        setSavedTimeLabel(
          `Saved at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
        );
        notify('Marks saved. All teachers can see them now.');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save marks.', true);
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
          <span>{leaveArmed ? 'Discard and go back' : 'Back to subjects'}</span>
        </button>
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Semester {ROMAN[sem]} · Internal {intNum}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{sub.name}</h2>
            <p className="mt-1 text-sm font-mono text-slate-500 dark:text-slate-400">{sub.code}</p>
          </div>

          <label className="flex flex-col gap-1.5 w-40">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Maximum marks
            </span>
            <input
              ref={maxInputRef}
              type="text"
              inputMode="decimal"
              value={maxStr}
              disabled={!canEdit}
              placeholder="e.g. 20"
              onChange={(e) => setMaxStr(e.target.value)}
              className="px-3 py-2 text-sm font-mono text-right bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
          </label>
        </div>

        <div className="space-y-2">
          {isAdmin ? (
            <div className="px-3.5 py-2.5 rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
              You are viewing as admin. Changes you make are recorded in the activity log.
            </div>
          ) : assignment && !isMine ? (
            <div className="px-3.5 py-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-700 dark:text-slate-300">
              This subject is assigned to <strong>{assignment.name}</strong>. You can view the marks but not change them.
            </div>
          ) : ls.why === 'ext' ? (
            <div className="px-3.5 py-2.5 rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
              Reopened by admin until <strong>{fmtDateTime(ls.at)}</strong> ({relTime(ls.at)}). Changes are flagged in the admin log.
            </div>
          ) : ls.open && ls.at ? (
            <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300">
              Open until <strong>{fmtDateTime(ls.at)}</strong> ({relTime(ls.at)}).
            </div>
          ) : ls.open ? (
            <div className="px-3.5 py-2.5 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300">
              Open for entry. No closing time has been set.
            </div>
          ) : ls.why === 'early' ? (
            <div className="px-3.5 py-2.5 rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
              Not open yet. Opens on <strong>{fmtDateTime(ls.at)}</strong>.
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-800 dark:text-rose-300">
              Locked.{' '}
              {ls.why === 'admin'
                ? 'The admin locked this sheet.'
                : `The deadline passed on ${fmtDateTime(ls.at)}.`}{' '}
              Marks cannot be changed. Contact the admin to reopen.
            </div>
          )}

          {!assignment && canEdit && !isAdmin ? (
            <div className="px-3.5 py-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-700 dark:text-slate-300">
              Nobody has taken this subject yet. When you save, it will be assigned to you.
            </div>
          ) : null}
        </div>
      </div>

      {!students.length ? (
        <div className="px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-300">
          No student list for this semester. Ask the admin to add it.
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 text-right w-20">Roll</th>
                    <th className="py-2.5 px-4 text-left">Student name</th>
                    <th className="py-2.5 px-4 text-right w-36">Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {students.map((s, idx) => {
                    const val = marks[s.roll] ?? '';
                    const parsed = parseMark(val, parsedMax);
                    const isInvalid = val.trim() !== '' && !parsed.ok;
                    const isAbsent = parsed.val === 'AB';

                    return (
                      <tr
                        key={s.roll}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2 px-4 text-right font-mono text-slate-600 dark:text-slate-400">
                          {s.roll}
                        </td>
                        <td className="py-2 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {s.name}
                        </td>
                        <td className="py-1.5 px-4 text-right">
                          <input
                            ref={(el) => {
                              inputRefs.current[idx] = el;
                            }}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            disabled={!canEdit}
                            aria-label={`Marks for ${s.name}`}
                            value={val}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setMarks((prev) => ({ ...prev, [s.roll]: nextVal }));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                                e.preventDefault();
                                const nextIdx = idx + (e.key === 'ArrowUp' ? -1 : 1);
                                const target = inputRefs.current[nextIdx];
                                if (target && !target.disabled) {
                                  target.focus();
                                  target.select();
                                }
                              }
                            }}
                            className={`w-24 px-2.5 py-1.5 text-right font-mono text-sm rounded-md border transition-colors disabled:opacity-60 ${
                              isInvalid
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                : isAbsent
                                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 font-semibold'
                                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                            }`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900 border border-teal-600/50 dark:border-teal-500/50 rounded-lg shadow-sm">
            <div className="text-sm text-slate-700 dark:text-slate-300 tabular-nums">
              <strong>
                {enteredCount} / {students.length}
              </strong>{' '}
              entered
              {invalidCount > 0 ? (
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  {' '}
                  · {invalidCount} invalid
                </span>
              ) : null}
              {dirty ? (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  {' '}
                  · Unsaved changes
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400"> · All changes saved</span>
              )}
              {savedTimeLabel ? (
                <span className="text-slate-500 dark:text-slate-400"> · {savedTimeLabel}</span>
              ) : null}
            </div>

            {canEdit ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {saving ? 'Saving…' : 'Save marks'}
              </button>
            ) : null}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Type marks for each student. Enter <strong>AB</strong> for absent. Press Enter to move to the next student. Marks are visible to all teachers in the Broadsheet after you save.
          </p>
        </>
      )}
    </div>
  );
}

/* ---------- Broadsheet View ---------- */
export function BroadsheetView({
  state,
  sem,
  onSemChange,
}: {
  state: PortalState;
  sem: number;
  onSemChange: (sem: number) => void;
}) {
  const [bsMode, setBsMode] = useState<'1' | '2' | 'both'>('both');
  const [query, setQuery] = useState('');

  const subs = state.cfg.subjects[String(sem)] || [];
  const students = state.students[`s${sem}`]?.list || [];
  const q = norm(query);
  const ints = bsMode === 'both' ? [1, 2] : [Number(bsMode)];

  const filteredStudents = useMemo(() => {
    if (!q) return students;
    return students.filter((s) => norm(s.name).includes(q) || norm(s.roll).includes(q));
  }, [students, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>Semester</span>
            <select
              value={sem}
              onChange={(e) => onSemChange(Number(e.target.value))}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>
                  Semester {ROMAN[s]}
                </option>
              ))}
            </select>
          </label>

          <div
            role="group"
            aria-label="Internal filter"
            className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5"
          >
            {(
              [
                ['1', 'Internal 1'],
                ['2', 'Internal 2'],
                ['both', 'Both'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setBsMode(val)}
                aria-pressed={bsMode === val}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  bsMode === val
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or roll"
              className="pl-9 pr-3 py-1.5 w-48 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            disabled={!subs.length || !students.length}
            onClick={() => exportBroadsheetExcel(state, [sem])}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download Excel</span>
          </button>
        </div>
      </div>

      {!subs.length || !students.length ? (
        <div className="px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-600 dark:text-slate-400">
          {!subs.length ? 'No subjects' : 'No students'} in Semester {ROMAN[sem]} yet.
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-auto max-h-[70vh]">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-800 py-2 px-3 text-right min-w-[56px]">
                      Roll
                    </th>
                    <th className="sticky left-[56px] z-20 bg-slate-50 dark:bg-slate-800 py-2 px-3 text-left border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">
                      Student
                    </th>
                    {subs.map((s) =>
                      ints.map((i, ix) => (
                        <th
                          key={`${s.code}_${i}`}
                          title={s.name}
                          className={`py-2 px-2.5 text-right whitespace-nowrap font-mono ${
                            ix === 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                          }`}
                        >
                          {s.code}
                          {ints.length > 1 ? ` · I${i}` : ''}
                        </th>
                      ))
                    )}
                    {ints.map((i, ix) => (
                      <th
                        key={`tot_${i}`}
                        className={`py-2 px-3 text-right whitespace-nowrap ${
                          ix === 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                        }`}
                      >
                        Total I{i}
                      </th>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                    <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-800 py-1.5 px-3" />
                    <th className="sticky left-[56px] z-20 bg-slate-50 dark:bg-slate-800 py-1.5 px-3 text-left border-r border-slate-200 dark:border-slate-700 font-normal">
                      Max marks
                    </th>
                    {subs.map((s) =>
                      ints.map((i, ix) => {
                        const m = state.marks[sheetKey(sem, i, sid(s))];
                        return (
                          <th
                            key={`max_${s.code}_${i}`}
                            className={`py-1.5 px-2.5 text-right font-mono font-normal ${
                              ix === 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                            }`}
                          >
                            {m && m.max ? m.max : '—'}
                          </th>
                        );
                      })
                    )}
                    {ints.map((i, ix) => (
                      <th
                        key={`mtot_${i}`}
                        className={`py-1.5 px-3 ${
                          ix === 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                        }`}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredStudents.map((st) => {
                    const tot: Record<number, number> = { 1: 0, 2: 0 };
                    const mx: Record<number, number> = { 1: 0, 2: 0 };

                    return (
                      <tr
                        key={st.roll}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="sticky left-0 bg-white dark:bg-slate-900 py-2 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                          {st.roll}
                        </td>
                        <td className="sticky left-[56px] bg-white dark:bg-slate-900 py-2 px-3 text-left font-medium text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">
                          {st.name}
                        </td>
                        {subs.map((sub) =>
                          ints.map((i, ix) => {
                            const m = state.marks[sheetKey(sem, i, sid(sub))];
                            const v = m?.marks?.[st.roll];
                            const has = v !== undefined && v !== '';
                            if (has && v !== 'AB') {
                              tot[i] += parseFloat(v);
                              if (m.max) mx[i] += m.max;
                            }
                            return (
                              <td
                                key={`${st.roll}_${sub.code}_${i}`}
                                className={`py-2 px-2.5 text-right font-mono ${
                                  ix === 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                                } ${
                                  v === 'AB'
                                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {has ? v : <span className="text-slate-300 dark:text-slate-600">·</span>}
                              </td>
                            );
                          })
                        )}
                        {ints.map((i, ix) => (
                          <td
                            key={`rowtot_${st.roll}_${i}`}
                            className={`py-2 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap ${
                              ix === 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                            }`}
                          >
                            {mx[i] ? `${tot[i]} / ${mx[i]}` : '—'}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={2 + subs.length * ints.length + ints.length}
                        className="py-6 text-center text-slate-500 dark:text-slate-400"
                      >
                        No matching students found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Dot = not entered yet. AB = absent. Hover a subject code to see the full name. Totals count only entered subjects.
          </p>
        </>
      )}
    </div>
  );
}

/* ---------- Question Paper JSX Preview (Safe React rendering, zero dangerouslySetInnerHTML) ---------- */
export function PaperPreview({
  college,
  sem,
  intNum,
  subject,
  code,
  secs,
  notes,
  fmt,
  withKey,
}: {
  college: string;
  sem: number;
  intNum: number;
  subject: string;
  code: string;
  secs: QuestionItem[][];
  notes?: string;
  fmt?: PaperFormat;
  withKey: boolean;
}) {
  const f = fmt || DEFAULT_FORMAT;
  const total = fmtTotal(f);
  let qCounter = 0;
  const answerKey: string[] = [];

  return (
    <div className="bg-white text-slate-900 border border-slate-200 rounded-md p-7 max-w-3xl mx-auto font-serif leading-relaxed shadow-xs">
      <div className="text-center">
        <div className="text-xl font-bold">{college || DEFAULT_COLLEGE}</div>
        <div className="text-base mt-0.5">
          {f.title} – Internal {intNum}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm mt-4 pb-3 border-b border-slate-300">
        <div>
          <strong>Subject:</strong> {subject} ({code})
        </div>
        <div className="sm:text-right">
          <strong>Max. Marks:</strong> {total}
        </div>
        <div>
          <strong>Semester:</strong> {ROMAN[sem]} B.Pharm
        </div>
        <div className="sm:text-right">
          <strong>Time:</strong> {f.duration}
        </div>
      </div>

      {f.instructions ? (
        <div className="mt-3 text-xs whitespace-pre-line">
          <strong>General instructions</strong>
          <div className="mt-1">{f.instructions}</div>
        </div>
      ) : null}

      <div className="mt-4 space-y-5">
        {f.sections.map((sec, sIdx) => {
          const markInfo = sec.attempt
            ? `Answer any ${sec.attempt} × ${sec.marks} = ${sec.attempt * sec.marks}`
            : `${sec.count} × ${sec.marks} = ${sec.count * sec.marks}`;
          const qs = secs[sIdx] || [];
          return (
            <div key={`${sec.name}_${sIdx}`}>
              <div className="flex items-baseline justify-between font-bold text-sm">
                <span>
                  {sec.name}
                  {sec.label ? ` – ${sec.label}` : ''}
                </span>
                <span>[{markInfo} marks]</span>
              </div>
              {sec.note ? <p className="italic text-xs mt-0.5 mb-2">{sec.note}</p> : null}
              <div className="space-y-2 mt-1.5 text-sm">
                {qs.map((q, qIdx) => {
                  qCounter += 1;
                  const num = qCounter;
                  if (sec.kind === 'mcq') {
                    answerKey.push(`Q${num}: ${q.a || '–'}`);
                  }
                  return (
                    <div key={qIdx}>
                      <div className="whitespace-pre-line">
                        Q{num}. {q.q}
                      </div>
                      {sec.kind === 'mcq' ? (
                        <div className="ml-6 mt-0.5 text-xs flex flex-wrap gap-x-5 gap-y-1">
                          <span>(A) {q.o[0]}</span>
                          <span>(B) {q.o[1]}</span>
                          <span>(C) {q.o[2]}</span>
                          <span>(D) {q.o[3]}</span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-center text-sm mt-6">— End of paper —</p>

      {withKey && answerKey.length > 0 ? (
        <div className="mt-5 pt-3 border-t border-slate-300 text-xs">
          <strong>Answer key (MCQ) – for admin only</strong>
          <div className="mt-1">{answerKey.join(',   ')}</div>
        </div>
      ) : null}

      {withKey && notes ? (
        <div className="mt-3 text-xs whitespace-pre-line">
          <strong>Note from teacher:</strong> {notes}
        </div>
      ) : null}
    </div>
  );
}

export function FlagIcon() {
  return <AlertTriangle className="w-3.5 h-3.5 inline-block mr-1 align-text-bottom" />;
}
