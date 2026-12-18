import * as XLSX from 'xlsx';
import {
  DEFAULT_COLLEGE,
  DEFAULT_FORMAT,
  fmtTotal,
  ROMAN,
  sheetKey,
  sid,
  type PaperFormat,
  type PortalState,
  type QuestionItem,
  type Student,
} from '../shared/portalTypes';

export function fmtDateTime(ms?: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fmtDate(iso?: string): string {
  if (!iso) return '';
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : iso;
}

export function toLocalInput(ms?: number): string {
  if (!ms) return '';
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export function fromLocalInput(val: string): number {
  return val ? new Date(val).getTime() : 0;
}

export function relTime(ms: number): string {
  const d = ms - Date.now();
  const a = Math.abs(d);
  const m = Math.floor(a / 60000);
  const h = Math.floor(m / 60);
  const dd = Math.floor(h / 24);
  const t = dd > 0 ? `${dd}d ${h % 24}h` : h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
  return d >= 0 ? `${t} left` : `closed ${t} ago`;
}

export function downloadBlob(filename: string, data: BlobPart, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function buildBroadsheetRows(state: PortalState, sem: number): (string | number)[][] {
  const subs = state.cfg.subjects[String(sem)] || [];
  const students = state.students[`s${sem}`]?.list || [];
  const head: (string | number)[] = ['Roll', 'Name'];
  const maxRow: (string | number)[] = ['', 'Max marks'];

  subs.forEach((s) => {
    [1, 2].forEach((i) => {
      head.push(`${s.code} I${i}`);
      const m = state.marks[sheetKey(sem, i, sid(s))];
      maxRow.push(m && m.max ? m.max : '');
    });
  });
  head.push('Total I1', 'Max I1', 'Total I2', 'Max I2');

  const rows: (string | number)[][] = [
    [`${state.cfg.college || DEFAULT_COLLEGE} – Semester ${ROMAN[sem]} – Internal Marks`],
    [],
    head,
    maxRow,
  ];

  students.forEach((st) => {
    const row: (string | number)[] = [st.roll, st.name];
    let t1 = 0;
    let t2 = 0;
    let m1 = 0;
    let m2 = 0;

    subs.forEach((sub) => {
      [1, 2].forEach((i) => {
        const m = state.marks[sheetKey(sem, i, sid(sub))];
        const v = m?.marks?.[st.roll];
        if (v === undefined || v === '') {
          row.push('');
        } else if (v === 'AB') {
          row.push('AB');
        } else {
          const n = parseFloat(v);
          row.push(n);
          if (i === 1) t1 += n;
          else t2 += n;
        }
        if (m && m.max && v !== undefined && v !== '' && v !== 'AB') {
          if (i === 1) m1 += m.max;
          else m2 += m.max;
        }
      });
    });

    row.push(m1 ? t1 : '', m1 || '', m2 ? t2 : '', m2 || '');
    rows.push(row);
  });

  return rows;
}

export function exportBroadsheetExcel(state: PortalState, sems: number[]): void {
  const safeCollege = (state.cfg.college || DEFAULT_COLLEGE).replace(/[^A-Za-z0-9 ]/g, '');
  const filename = `${safeCollege} Internal Marks${sems.length === 1 ? ` Sem ${ROMAN[sems[0]]}` : ''}.xlsx`;
  const wb = XLSX.utils.book_new();
  sems.forEach((s) => {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(buildBroadsheetRows(state, s)), `Sem ${ROMAN[s]}`);
  });
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  downloadBlob(
    filename,
    out,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export function parseStudentSpreadsheet(buffer: ArrayBuffer): Student[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], {
    header: 1,
    raw: true,
    defval: '',
  });
  return normalizeStudentRows(rows);
}

export function normalizeStudentRows(rawRows: unknown[][]): Student[] {
  const rows = rawRows.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
  if (!rows.length) {
    throw new Error('No rows found.');
  }
  const hdr = rows[0].map((c) => String(c ?? '').toLowerCase());
  let ri = -1;
  let ni = -1;
  let di = -1;
  let start = 0;

  hdr.forEach((c, i) => {
    if (/roll/.test(c)) ri = i;
    else if (/name/.test(c)) ni = i;
    else if (/doa|date|admission/.test(c)) di = i;
  });

  if (ni >= 0) {
    start = 1;
  } else {
    const first = String(rows[0][0] ?? '').trim();
    if (/^\d+$/.test(first) && rows[0].length > 1) {
      ri = 0;
      ni = 1;
      di = 2;
    } else {
      ni = 0;
      di = 1;
    }
  }

  const list: Student[] = [];
  const seen = new Set<string>();

  for (const r of rows.slice(start)) {
    const name = String(r[ni] ?? '').trim().toUpperCase();
    if (!name) continue;
    const roll = ri >= 0 && String(r[ri] ?? '').trim() !== '' ? String(r[ri]).trim() : String(list.length + 1);
    if (seen.has(roll)) {
      throw new Error(`Duplicate roll number ${roll}. Fix the file and try again.`);
    }
    seen.add(roll);
    const d = di >= 0 ? r[di] : '';
    let doa = '';
    if (d instanceof Date && !Number.isNaN(d.getTime())) {
      doa = d.toISOString().slice(0, 10);
    } else if (/^\d{4}-\d{2}-\d{2}/.test(String(d ?? ''))) {
      doa = String(d).slice(0, 10);
    }
    list.push({ roll, name, doa });
  }

  if (!list.length) {
    throw new Error('No student names found.');
  }
  return list;
}

function escapeHtml(str: string): string {
  return String(str ?? '').replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[c] || c;
  });
}

export interface PrintablePaperInput {
  college: string;
  sem: number;
  int: number;
  subject: string;
  code: string;
  secs: QuestionItem[][];
  notes: string;
  fmt?: PaperFormat;
}

export function renderPaperHtmlForWord(p: PrintablePaperInput, withKey: boolean): string {
  const f = p.fmt || DEFAULT_FORMAT;
  const tot = fmtTotal(f);
  let n = 0;
  const key: string[] = [];

  let h = `<div style="text-align:center"><div style="font-size:18pt;font-weight:bold">${escapeHtml(
    p.college || DEFAULT_COLLEGE
  )}</div><div style="font-size:12pt">${escapeHtml(f.title)} – Internal ${p.int}</div></div>`;
  h += `<table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:11pt"><tr><td><b>Subject:</b> ${escapeHtml(
    p.subject
  )} (${escapeHtml(p.code)})</td><td style="text-align:right"><b>Max. Marks:</b> ${tot}</td></tr><tr><td><b>Semester:</b> ${
    ROMAN[p.sem]
  } B.Pharm</td><td style="text-align:right"><b>Time:</b> ${escapeHtml(f.duration)}</td></tr></table><hr>`;

  if (f.instructions) {
    h += `<p style="font-size:10.5pt;margin:6px 0"><b>General instructions</b><br>${escapeHtml(
      f.instructions
    ).replace(/\n/g, '<br>')}</p>`;
  }

  f.sections.forEach((s, i) => {
    const mt = s.attempt
      ? `Answer any ${s.attempt} × ${s.marks} = ${s.attempt * s.marks}`
      : `${s.count} × ${s.marks} = ${s.count * s.marks}`;
    h += `<p style="font-weight:bold;margin:16px 0 2px;font-size:11.5pt">${escapeHtml(s.name)}${
      s.label ? ` – ${escapeHtml(s.label)}` : ''
    } <span style="float:right">[${mt} marks]</span></p>`;
    if (s.note) {
      h += `<p style="font-style:italic;margin:0 0 6px;font-size:10.5pt">${escapeHtml(s.note)}</p>`;
    }
    ((p.secs && p.secs[i]) || []).forEach((q) => {
      n++;
      h += `<p style="margin:6px 0">Q${n}. ${escapeHtml(q.q).replace(/\n/g, '<br>')}</p>`;
      if (s.kind === 'mcq') {
        h += `<p style="margin:0 0 6px 22px">(A) ${escapeHtml(q.o[0])} &nbsp;&nbsp; (B) ${escapeHtml(
          q.o[1]
        )} &nbsp;&nbsp; (C) ${escapeHtml(q.o[2])} &nbsp;&nbsp; (D) ${escapeHtml(q.o[3])}</p>`;
        key.push(`Q${n}: ${q.a || '–'}`);
      }
    });
  });

  h += `<p style="text-align:center;margin-top:18px">— End of paper —</p>`;
  if (withKey && key.length) {
    h += `<hr><p><b>Answer key (MCQ) – for admin only</b><br>${escapeHtml(key.join(',   '))}</p>`;
  }
  if (withKey && p.notes) {
    h += `<p><b>Note from teacher:</b> ${escapeHtml(p.notes).replace(/\n/g, '<br>')}</p>`;
  }
  return h;
}

export function exportPaperWord(filename: string, innerHtml: string): void {
  const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Question paper</title><style>body{font-family:"Times New Roman",serif;font-size:12pt}</style></head><body>${innerHtml}</body></html>`;
  downloadBlob(filename, doc, 'application/msword');
}
