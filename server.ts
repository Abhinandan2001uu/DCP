import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  computeLockState,
  DEFAULT_COLLEGE,
  DEFAULT_FORMAT,
  DEFAULT_SEM1_STUDENTS,
  DEFAULT_SUBJECTS,
  norm,
  parseMark,
  parseMax,
  ROMAN,
  sheetKey,
  sid,
  slug,
  type ActivityLogEntry,
  type MarksSheetDoc,
  type PaperFormat,
  type PortalConfigPublic,
  type PortalState,
  type QuestionItem,
  type SheetControl,
  type Student,
  type Subject,
  type SubjectAssignment,
  type TeacherPapersDoc,
  type TimeWindow,
} from './src/shared/portalTypes.ts';

interface StoredConfig extends PortalConfigPublic {
  adminHash: string;
  collegeHash: string;
}

interface StoredTeacher {
  name: string;
  pwHash: string;
  createdAt: number;
}

interface PortalDatabase {
  version: number;
  cfg: StoredConfig | null;
  students: Record<string, { list: Student[] }>;
  teachers: Record<string, StoredTeacher>;
  assign: Record<string, SubjectAssignment>;
  marks: Record<string, MarksSheetDoc>;
  ctl: Record<string, SheetControl>;
  papers: Record<string, TeacherPapersDoc>;
  log: ActivityLogEntry[];
}

interface TokenPayload {
  role: 'admin' | 'teacher';
  teacherId?: string;
  name: string;
  exp: number;
}

interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (parsed.role !== 'admin' && parsed.role !== 'teacher') return null;
    return parsed;
  } catch {
    return null;
  }
}

function createEmptyDb(): PortalDatabase {
  return {
    version: 1,
    cfg: null,
    students: {},
    teachers: {},
    assign: {},
    marks: {},
    ctl: {},
    papers: {},
    log: [],
  };
}

function loadDb(): PortalDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PortalDatabase>;
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        cfg: parsed.cfg ?? null,
        students: parsed.students ?? {},
        teachers: parsed.teachers ?? {},
        assign: parsed.assign ?? {},
        marks: parsed.marks ?? {},
        ctl: parsed.ctl ?? {},
        papers: parsed.papers ?? {},
        log: Array.isArray(parsed.log) ? parsed.log : [],
      };
    }
  } catch (err) {
    console.error('Failed to read portal database, initializing fresh store:', err);
  }
  return createEmptyDb();
}

let db: PortalDatabase = loadDb();

function saveDb(): void {
  db.version += 1;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = path.join(DATA_DIR, `portal-db.${process.pid}.tmp.json`);
  fs.writeFileSync(tmpFile, JSON.stringify(db), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function appendLog(entry: Omit<ActivityLogEntry, 'id' | 'ts'>): void {
  const item: ActivityLogEntry = {
    id: `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    ts: Date.now(),
    ...entry,
  };
  db.log.unshift(item);
  if (db.log.length > 500) {
    db.log = db.log.slice(0, 500);
  }
}

function sanitizeConfigPublic(cfg: StoredConfig): PortalConfigPublic {
  return {
    college: cfg.college,
    windows: cfg.windows || {},
    subjects: cfg.subjects || {},
    paperFormat: cfg.paperFormat || DEFAULT_FORMAT,
    createdAt: cfg.createdAt,
  };
}

function buildStateForUser(auth: TokenPayload): PortalState {
  if (!db.cfg) {
    throw new Error('Portal not configured');
  }
  const teachersPublic: PortalState['teachers'] = {};
  for (const [id, t] of Object.entries(db.teachers)) {
    teachersPublic[id] = {
      id,
      name: t.name,
      hasPassword: Boolean(t.pwHash),
      createdAt: t.createdAt,
    };
  }

  const papersScoped: Record<string, TeacherPapersDoc> = {};
  if (auth.role === 'admin') {
    for (const [tid, doc] of Object.entries(db.papers)) {
      papersScoped[tid] = doc;
    }
  } else if (auth.teacherId && db.papers[auth.teacherId]) {
    papersScoped[auth.teacherId] = db.papers[auth.teacherId];
  }

  return {
    version: db.version,
    cfg: sanitizeConfigPublic(db.cfg),
    students: db.students,
    teachers: teachersPublic,
    assign: db.assign,
    marks: db.marks,
    ctl: db.ctl,
    papers: papersScoped,
    log: auth.role === 'admin' ? db.log.slice(0, 400) : [],
  };
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifyToken(header.slice(7).trim());
  if (!payload) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  if (payload.role === 'teacher' && (!payload.teacherId || !db.teachers[payload.teacherId])) {
    res.status(401).json({ error: 'Teacher account no longer exists.' });
    return;
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

function isValidSem(sem: number): boolean {
  return Number.isInteger(sem) && sem >= 1 && sem <= 8;
}

function isValidInternal(intNum: number): boolean {
  return intNum === 1 || intNum === 2;
}

function findSubject(sem: number, id: string): Subject | undefined {
  const list = db.cfg?.subjects?.[String(sem)] || [];
  return list.find((s) => sid(s) === id);
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/bootstrap', (_req, res) => {
    const envAdminConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    const teachers = Object.entries(db.teachers)
      .filter(([, t]) => Boolean(t.pwHash))
      .map(([id, t]) => ({ id, name: t.name }))
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      configured: Boolean(db.cfg),
      envAdminConfigured,
      college: db.cfg ? db.cfg.college : DEFAULT_COLLEGE,
      teachers,
    });
  });

  app.post('/api/setup', (req, res) => {
    if (db.cfg) {
      res.status(409).json({ error: 'Portal is already set up. Use Admin login.' });
      return;
    }
    const college = typeof req.body?.college === 'string' ? req.body.college.trim() : '';
    const adminPassword = typeof req.body?.adminPassword === 'string' ? req.body.adminPassword : '';
    const collegePassword = typeof req.body?.collegePassword === 'string' ? req.body.collegePassword : '';
    const envAdmin = (process.env.ADMIN_PASSCODE || '').trim();

    if (!college || college.length > 160) {
      res.status(400).json({ error: 'Enter a valid college name.' });
      return;
    }
    if (!envAdmin && adminPassword.length < 4) {
      res.status(400).json({ error: 'Admin password needs at least 4 characters.' });
      return;
    }
    if (collegePassword.length < 4) {
      res.status(400).json({ error: 'College password needs at least 4 characters.' });
      return;
    }

    const subjects: Record<string, Subject[]> = {};
    for (const [k, v] of Object.entries(DEFAULT_SUBJECTS)) {
      subjects[k] = v.map((s) => ({ ...s }));
    }
    const sem1List: Student[] = DEFAULT_SEM1_STUDENTS.map(([name, doa], idx) => ({
      roll: String(idx + 1),
      name,
      doa,
    }));

    db.students.s1 = { list: sem1List };
    db.cfg = {
      college,
      adminHash: adminPassword ? hashPassword(adminPassword) : '',
      collegeHash: hashPassword(collegePassword),
      windows: {},
      subjects,
      paperFormat: JSON.parse(JSON.stringify(DEFAULT_FORMAT)) as PaperFormat,
      createdAt: Date.now(),
    };
    appendLog({
      who: 'Admin',
      role: 'admin',
      action: 'Portal created',
      detail: `College: ${college}`,
    });
    saveDb();

    const auth: TokenPayload = {
      role: 'admin',
      name: 'Admin',
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      session: { token: signToken(auth), role: 'admin', name: 'Admin' },
      state: buildStateForUser(auth),
    });
  });

  app.post('/api/auth/admin', (req, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal is not set up yet.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const envAdmin = (process.env.ADMIN_PASSCODE || '').trim();
    const valid = envAdmin
      ? timingSafeStringMatch(password, envAdmin)
      : verifyPassword(password, db.cfg.adminHash);

    if (!valid) {
      res.status(401).json({ error: 'Wrong admin password.' });
      return;
    }
    const auth: TokenPayload = {
      role: 'admin',
      name: 'Admin',
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      session: { token: signToken(auth), role: 'admin', name: 'Admin' },
      state: buildStateForUser(auth),
    });
  });

  app.post('/api/auth/teacher-login', (req, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal is not set up yet.' });
      return;
    }
    const college = typeof req.body?.college === 'string' ? req.body.college : '';
    const teacherId = typeof req.body?.teacherId === 'string' ? req.body.teacherId.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (norm(college) !== norm(db.cfg.college)) {
      res.status(400).json({ error: `College name does not match. Type: ${db.cfg.college}` });
      return;
    }
    const teacher = db.teachers[teacherId];
    if (!teacher || !teacher.pwHash) {
      res.status(401).json({ error: 'Select a registered teacher.' });
      return;
    }
    if (!verifyPassword(password, teacher.pwHash)) {
      res.status(401).json({ error: 'Wrong password.' });
      return;
    }

    const auth: TokenPayload = {
      role: 'teacher',
      teacherId,
      name: teacher.name,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      session: { token: signToken(auth), role: 'teacher', teacherId, name: teacher.name },
      state: buildStateForUser(auth),
    });
  });

  app.post('/api/auth/teacher-register', (req, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal is not set up yet.' });
      return;
    }
    const college = typeof req.body?.college === 'string' ? req.body.college : '';
    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const name = rawName.trim().replace(/\s+/g, ' ');
    const collegePassword = typeof req.body?.collegePassword === 'string' ? req.body.collegePassword : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (norm(college) !== norm(db.cfg.college)) {
      res.status(400).json({ error: `College name does not match. Type: ${db.cfg.college}` });
      return;
    }
    if (!name || name.length > 100) {
      res.status(400).json({ error: 'Enter your full name.' });
      return;
    }
    if (!verifyPassword(collegePassword, db.cfg.collegeHash)) {
      res.status(401).json({ error: 'Wrong college password. Ask the college for it.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ error: 'Your own password needs at least 4 characters.' });
      return;
    }

    const id = slug(name.toLowerCase());
    const existing = db.teachers[id];
    if (existing && existing.pwHash) {
      res.status(409).json({ error: 'This name is already registered. Use Teacher login.' });
      return;
    }

    const finalName = existing ? existing.name : name;
    db.teachers[id] = {
      name: finalName,
      pwHash: hashPassword(password),
      createdAt: existing?.createdAt || Date.now(),
    };
    appendLog({
      who: finalName,
      role: 'teacher',
      action: 'Teacher registered',
      detail: finalName,
    });
    saveDb();

    const auth: TokenPayload = {
      role: 'teacher',
      teacherId: id,
      name: finalName,
      exp: Date.now() + TOKEN_TTL_MS,
    };
    res.json({
      session: { token: signToken(auth), role: 'teacher', teacherId: id, name: finalName },
      state: buildStateForUser(auth),
    });
  });

  app.get('/api/state', requireAuth, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up yet.' });
      return;
    }
    const clientVer = Number(req.query.version || 0);
    if (clientVer && clientVer === db.version) {
      res.json({ unchanged: true, version: db.version });
      return;
    }
    res.json({ unchanged: false, state: buildStateForUser(req.auth!) });
  });

  app.put('/api/marks/:sem/:int/:id', requireAuth, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const sem = Number(req.params.sem);
    const intNum = Number(req.params.int);
    const id = String(req.params.id || '');
    if (!isValidSem(sem) || !isValidInternal(intNum)) {
      res.status(400).json({ error: 'Invalid semester or internal.' });
      return;
    }
    const sub = findSubject(sem, id);
    if (!sub) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    const auth = req.auth!;
    const assignKey = `${sem}_${id}`;
    const assignment = db.assign[assignKey] || null;
    const lock = computeLockState(db.ctl, db.cfg.windows || {}, sem, intNum, id);

    if (auth.role !== 'admin') {
      if (assignment && assignment.teacher !== auth.teacherId) {
        res.status(403).json({ error: `This subject is assigned to ${assignment.name}.` });
        return;
      }
      if (!lock.open) {
        res.status(403).json({ error: 'This sheet is locked and marks cannot be changed.' });
        return;
      }
    }

    const rawMax = String(req.body?.max ?? '');
    const rawMarks = (req.body?.marks && typeof req.body.marks === 'object' ? req.body.marks : {}) as Record<
      string,
      string
    >;

    const parsedMax = rawMax.trim() === '' ? null : parseMax(rawMax);
    if (rawMax.trim() !== '' && parsedMax === null) {
      res.status(400).json({ error: 'Maximum marks must be a number above 0.' });
      return;
    }

    const studentList = db.students[`s${sem}`]?.list || [];
    const cleanMarks: Record<string, string> = {};
    let anyMarks = false;

    for (const s of studentList) {
      const val = rawMarks[s.roll];
      if (val === undefined || String(val).trim() === '') continue;
      anyMarks = true;
      const p = parseMark(String(val), parsedMax);
      if (!p.ok || p.val === undefined) {
        res.status(400).json({
          error: `Roll ${s.roll} has an invalid mark (must be a number up to ${parsedMax || 'max'}, or AB).`,
        });
        return;
      }
      cleanMarks[s.roll] = p.val;
    }

    if (anyMarks && parsedMax === null) {
      res.status(400).json({ error: 'Enter the maximum marks first.' });
      return;
    }

    const key = sheetKey(sem, intNum, id);
    const old = db.marks[key];
    const changes: string[] = [];
    for (const s of studentList) {
      const prev = old?.marks?.[s.roll] ?? '';
      const next = cleanMarks[s.roll] ?? '';
      if (prev !== next) {
        changes.push(`Roll ${s.roll}: ${prev === '' ? '–' : prev} → ${next === '' ? '–' : next}`);
      }
    }
    const maxChanged = (old?.max || 0) !== (parsedMax || 0);

    if (!changes.length && !maxChanged && old) {
      res.json({ saved: true, noChange: true, state: buildStateForUser(auth) });
      return;
    }

    let teacherId = assignment?.teacher || '';
    if (!assignment && auth.role === 'teacher' && auth.teacherId) {
      teacherId = auth.teacherId;
      db.assign[assignKey] = {
        teacher: auth.teacherId,
        name: auth.name,
        ts: Date.now(),
      };
      appendLog({
        who: auth.name,
        role: 'teacher',
        action: 'Took subject',
        sem,
        int: intNum,
        code: sub.code,
        subject: sub.name,
        detail: `Assigned to ${auth.name}`,
      });
    }

    db.marks[key] = {
      sem,
      int: intNum,
      id,
      code: sub.code,
      max: parsedMax || 0,
      marks: cleanMarks,
      teacherId,
      teacherName: teacherId && db.teachers[teacherId] ? db.teachers[teacherId].name : '',
      updatedAt: Date.now(),
      updatedBy: auth.name,
      rev: (old?.rev || 0) + 1,
    };

    const detail =
      (maxChanged ? `Max marks ${old?.max || '–'} → ${parsedMax || 0}. ` : '') +
      (changes.length
        ? `${changes.length} mark${changes.length > 1 ? 's' : ''} changed: ${changes.slice(0, 25).join('; ')}${
            changes.length > 25 ? ' …' : ''
          }`
        : '');
    const flag =
      lock.why === 'ext'
        ? 'Edited while reopened by admin'
        : auth.role === 'admin' && !lock.open
          ? 'Admin edit on locked sheet'
          : '';

    appendLog({
      who: auth.name,
      role: auth.role,
      action: 'Saved marks',
      sem,
      int: intNum,
      code: sub.code,
      subject: sub.name,
      detail,
      flag,
    });
    saveDb();

    res.json({ saved: true, state: buildStateForUser(auth) });
  });

  app.put('/api/papers/:sem/:int/:id', requireAuth, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const auth = req.auth!;
    if (auth.role !== 'teacher' || !auth.teacherId) {
      res.status(403).json({ error: 'Only teachers can write question papers here.' });
      return;
    }
    const sem = Number(req.params.sem);
    const intNum = Number(req.params.int);
    const id = String(req.params.id || '');
    if (!isValidSem(sem) || !isValidInternal(intNum)) {
      res.status(400).json({ error: 'Invalid semester or internal.' });
      return;
    }
    const sub = findSubject(sem, id);
    if (!sub) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    const assignment = db.assign[`${sem}_${id}`];
    if (!assignment || assignment.teacher !== auth.teacherId) {
      res.status(403).json({ error: 'You are not assigned to this subject.' });
      return;
    }

    const format = db.cfg.paperFormat || DEFAULT_FORMAT;
    const rawSecs = Array.isArray(req.body?.secs) ? req.body.secs : [];
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 2000) : '';
    const submit = Boolean(req.body?.submit);

    const secs: QuestionItem[][] = format.sections.map((sec, sIdx) => {
      const incomingSec = Array.isArray(rawSecs[sIdx]) ? rawSecs[sIdx] : [];
      const arr: QuestionItem[] = [];
      for (let qIdx = 0; qIdx < sec.count; qIdx++) {
        const rawQ = (incomingSec[qIdx] && typeof incomingSec[qIdx] === 'object' ? incomingSec[qIdx] : {}) as Partial<QuestionItem>;
        const qText = typeof rawQ.q === 'string' ? rawQ.q.slice(0, 5000) : '';
        const opts = Array.isArray(rawQ.o) ? rawQ.o : [];
        const cleanOpts: [string, string, string, string] = [
          typeof opts[0] === 'string' ? opts[0].slice(0, 500) : '',
          typeof opts[1] === 'string' ? opts[1].slice(0, 500) : '',
          typeof opts[2] === 'string' ? opts[2].slice(0, 500) : '',
          typeof opts[3] === 'string' ? opts[3].slice(0, 500) : '',
        ];
        const ans = typeof rawQ.a === 'string' && ['A', 'B', 'C', 'D'].includes(rawQ.a) ? rawQ.a : '';
        arr.push({ q: qText, o: cleanOpts, a: ans });
      }
      return arr;
    });

    if (submit) {
      for (let i = 0; i < format.sections.length; i++) {
        const sec = format.sections[i];
        for (let j = 0; j < secs[i].length; j++) {
          const item = secs[i][j];
          const incompleteMcq =
            sec.kind === 'mcq' && (item.o.some((opt) => !opt.trim()) || !item.a);
          if (!item.q.trim() || incompleteMcq) {
            res.status(400).json({
              error: `${sec.name}, question ${j + 1} is incomplete.${
                sec.kind === 'mcq' ? ' Add all four options and the correct answer.' : ''
              }`,
            });
            return;
          }
        }
      }
    }

    const teacherDoc = db.papers[auth.teacherId] || {
      owner: auth.teacherId,
      name: auth.name,
      updatedAt: Date.now(),
      papers: {},
    };
    const key = sheetKey(sem, intNum, id);
    const prev = teacherDoc.papers[key];
    if (prev?.received) {
      res.status(403).json({ error: 'The admin has already received this paper. It can no longer be edited.' });
      return;
    }

    const wasSub = prev?.status === 'submitted';
    teacherDoc.name = auth.name;
    teacherDoc.updatedAt = Date.now();
    teacherDoc.papers[key] = {
      sem,
      int: intNum,
      id,
      code: sub.code,
      subject: sub.name,
      teacherId: auth.teacherId,
      teacherName: auth.name,
      secs,
      notes,
      fmt: format,
      status: submit || wasSub ? 'submitted' : 'draft',
      submittedAt: submit ? Date.now() : prev?.submittedAt || 0,
      received: false,
      updatedAt: Date.now(),
    };
    db.papers[auth.teacherId] = teacherDoc;

    if (submit || wasSub) {
      appendLog({
        who: auth.name,
        role: 'teacher',
        action: wasSub && !submit ? 'Edited submitted question paper' : 'Submitted question paper',
        sem,
        int: intNum,
        code: sub.code,
        subject: sub.name,
        flag: wasSub ? 'Paper changed after submission' : '',
      });
    }
    saveDb();
    res.json({ saved: true, state: buildStateForUser(auth) });
  });

  app.post('/api/teacher/password', requireAuth, (req: AuthedRequest, res) => {
    const auth = req.auth!;
    if (auth.role !== 'teacher' || !auth.teacherId) {
      res.status(403).json({ error: 'Teacher account required.' });
      return;
    }
    const oldPassword = typeof req.body?.oldPassword === 'string' ? req.body.oldPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const teacher = db.teachers[auth.teacherId];
    if (!teacher || !verifyPassword(oldPassword, teacher.pwHash)) {
      res.status(401).json({ error: 'Current password is wrong.' });
      return;
    }
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'New password needs at least 4 characters.' });
      return;
    }
    teacher.pwHash = hashPassword(newPassword);
    appendLog({
      who: auth.name,
      role: 'teacher',
      action: 'Password changed',
    });
    saveDb();
    res.json({ saved: true });
  });

  app.get('/api/teacher/export-mine', requireAuth, (req: AuthedRequest, res) => {
    const auth = req.auth!;
    if (auth.role !== 'teacher' || !auth.teacherId) {
      res.status(403).json({ error: 'Teacher account required.' });
      return;
    }
    const tid = auth.teacherId;
    const myMarks: Record<string, MarksSheetDoc> = {};
    for (const [k, m] of Object.entries(db.marks)) {
      if (m.teacherId === tid) myMarks[k] = m;
    }
    const myAssign: Record<string, SubjectAssignment> = {};
    for (const [k, a] of Object.entries(db.assign)) {
      if (a.teacher === tid) myAssign[k] = a;
    }
    const t = db.teachers[tid];
    res.json({
      app: 'dcp',
      v: 1,
      scope: 'mine',
      exported: Date.now(),
      data: {
        marks: myMarks,
        assign: myAssign,
        teachers: t ? { [tid]: { name: t.name, createdAt: t.createdAt } } : {},
        papers: db.papers[tid] ? { [tid]: db.papers[tid] } : {},
      },
    });
  });

  // --- Admin routes ---
  app.post('/api/admin/ctl', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const sem = Number(req.body?.sem);
    const intNum = Number(req.body?.int);
    const id = String(req.body?.id || '');
    const action = req.body?.action === 'unlock' ? 'unlock' : 'lock';
    const durationMs = Number(req.body?.durationMs || 86400000);
    if (!isValidSem(sem) || !isValidInternal(intNum)) {
      res.status(400).json({ error: 'Invalid semester or internal.' });
      return;
    }
    const sub = findSubject(sem, id);
    if (!sub) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    const key = sheetKey(sem, intNum, id);
    if (action === 'unlock') {
      const clampedMs = Math.max(60000, Math.min(durationMs, 30 * 86400000));
      const until = Date.now() + clampedMs;
      db.ctl[key] = { locked: false, unlockUntil: until, by: 'Admin', ts: Date.now() };
      appendLog({
        who: 'Admin',
        role: 'admin',
        action: 'Reopened sheet',
        sem,
        int: intNum,
        code: sub.code,
        subject: sub.name,
        detail: `Reopened until ${formatDateTime(until)}`,
      });
    } else {
      db.ctl[key] = { locked: true, unlockUntil: 0, by: 'Admin', ts: Date.now() };
      appendLog({
        who: 'Admin',
        role: 'admin',
        action: 'Locked sheet',
        sem,
        int: intNum,
        code: sub.code,
        subject: sub.name,
      });
    }
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/windows', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const incoming = (req.body?.windows && typeof req.body.windows === 'object' ? req.body.windows : {}) as Record<
      string,
      TimeWindow
    >;
    const clean: Record<string, TimeWindow> = {};
    for (const [k, v] of Object.entries(incoming)) {
      if (!/^[1-8]_[12]$/.test(k)) continue;
      const open = typeof v?.open === 'number' && v.open > 0 ? v.open : 0;
      const close = typeof v?.close === 'number' && v.close > 0 ? v.close : 0;
      if (open && close && close <= open) {
        const [s, i] = k.split('_');
        res.status(400).json({
          error: `Closing time must be after opening time (Semester ${ROMAN[Number(s)]}, Internal ${i}).`,
        });
        return;
      }
      if (open || close) {
        clean[k] = { ...(open ? { open } : {}), ...(close ? { close } : {}) };
      }
    }
    db.cfg.windows = clean;
    appendLog({ who: 'Admin', role: 'admin', action: 'Time windows updated' });
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/subjects', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const sem = Number(req.body?.sem);
    if (!isValidSem(sem)) {
      res.status(400).json({ error: 'Invalid semester.' });
      return;
    }
    const rawList = Array.isArray(req.body?.subjects) ? req.body.subjects : [];
    const seen = new Set<string>();
    const clean: Subject[] = [];
    for (const item of rawList) {
      const code = typeof item?.code === 'string' ? item.code.trim().slice(0, 40) : '';
      const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 200) : '';
      if (!code || !name) {
        res.status(400).json({ error: 'Every subject needs both a code and a name.' });
        return;
      }
      const id = slug(code);
      if (seen.has(id)) {
        res.status(400).json({ error: `Duplicate subject code: ${code}` });
        return;
      }
      seen.add(id);
      clean.push({ code, name });
    }
    db.cfg.subjects[String(sem)] = clean;
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/assign', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const sem = Number(req.body?.sem);
    const id = String(req.body?.id || '');
    const teacherId = typeof req.body?.teacherId === 'string' ? req.body.teacherId.trim() : '';
    if (!isValidSem(sem)) {
      res.status(400).json({ error: 'Invalid semester.' });
      return;
    }
    const sub = findSubject(sem, id);
    if (!sub) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    const key = `${sem}_${id}`;
    if (teacherId) {
      const teacher = db.teachers[teacherId];
      if (!teacher) {
        res.status(404).json({ error: 'Teacher not found.' });
        return;
      }
      db.assign[key] = { teacher: teacherId, name: teacher.name, by: 'Admin', ts: Date.now() };
      appendLog({
        who: 'Admin',
        role: 'admin',
        action: 'Assigned subject',
        sem,
        int: 0,
        code: sub.code,
        subject: sub.name,
        detail: `To ${teacher.name}`,
      });
    } else {
      delete db.assign[key];
      appendLog({
        who: 'Admin',
        role: 'admin',
        action: 'Unassigned subject',
        sem,
        int: 0,
        code: sub.code,
        subject: sub.name,
      });
    }
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/students/:sem', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const sem = Number(req.params.sem);
    if (!isValidSem(sem)) {
      res.status(400).json({ error: 'Invalid semester.' });
      return;
    }
    const rawList = Array.isArray(req.body?.list) ? req.body.list : [];
    const seen = new Set<string>();
    const clean: Student[] = [];
    for (const item of rawList) {
      const roll = typeof item?.roll === 'string' ? item.roll.trim().slice(0, 30) : '';
      const name = typeof item?.name === 'string' ? item.name.trim().toUpperCase().slice(0, 140) : '';
      const doa = typeof item?.doa === 'string' ? item.doa.trim().slice(0, 20) : '';
      if (!roll || !name) {
        res.status(400).json({ error: 'Every student must have a roll number and name.' });
        return;
      }
      if (seen.has(roll)) {
        res.status(400).json({ error: `Duplicate roll number ${roll}.` });
        return;
      }
      seen.add(roll);
      clean.push({ roll, name, doa });
    }
    db.students[`s${sem}`] = { list: clean };
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.post('/api/admin/teachers', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const name = rawName.trim().replace(/\s+/g, ' ').slice(0, 100);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!name) {
      res.status(400).json({ error: 'Enter a name.' });
      return;
    }
    if (password && password.length < 4) {
      res.status(400).json({ error: 'Password needs at least 4 characters.' });
      return;
    }
    const id = slug(name.toLowerCase());
    if (db.teachers[id]) {
      res.status(409).json({ error: 'This teacher already exists.' });
      return;
    }
    db.teachers[id] = {
      name,
      pwHash: password ? hashPassword(password) : '',
      createdAt: Date.now(),
    };
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/teachers/:id/password', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const teacher = db.teachers[id];
    if (!teacher) {
      res.status(404).json({ error: 'Teacher not found.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password === '') {
      teacher.pwHash = '';
      appendLog({ who: 'Admin', role: 'admin', action: 'Password reset', detail: teacher.name });
    } else {
      if (password.length < 4) {
        res.status(400).json({ error: 'Password needs at least 4 characters.' });
        return;
      }
      teacher.pwHash = hashPassword(password);
      appendLog({ who: 'Admin', role: 'admin', action: 'Teacher password set by admin', detail: teacher.name });
    }
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.delete('/api/admin/teachers/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '');
    const teacher = db.teachers[id];
    if (!teacher) {
      res.status(404).json({ error: 'Teacher not found.' });
      return;
    }
    delete db.teachers[id];
    for (const key of Object.keys(db.assign)) {
      if (db.assign[key].teacher === id) delete db.assign[key];
    }
    appendLog({ who: 'Admin', role: 'admin', action: 'Teacher removed', detail: teacher.name });
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/paper-format', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const fmt = req.body?.paperFormat as PaperFormat | undefined;
    if (!fmt || typeof fmt.title !== 'string' || !fmt.title.trim()) {
      res.status(400).json({ error: 'Enter the paper title.' });
      return;
    }
    if (!Array.isArray(fmt.sections) || !fmt.sections.length || fmt.sections.length > 20) {
      res.status(400).json({ error: 'Add between 1 and 20 sections.' });
      return;
    }
    for (const s of fmt.sections) {
      if (!String(s.name || '').trim()) {
        res.status(400).json({ error: 'Every section needs a name.' });
        return;
      }
      if (!Number.isInteger(s.count) || s.count < 1 || s.count > 40) {
        res.status(400).json({ error: `${s.name}: questions to write must be a whole number from 1 to 40.` });
        return;
      }
      if (!(typeof s.marks === 'number' && s.marks > 0 && s.marks <= 100)) {
        res.status(400).json({ error: `${s.name}: marks each must be above 0.` });
        return;
      }
      if (!Number.isInteger(s.attempt) || s.attempt < 0 || s.attempt > s.count) {
        res.status(400).json({
          error: `${s.name}: students answer must be between 0 and the number of questions.`,
        });
        return;
      }
    }
    db.cfg.paperFormat = {
      title: fmt.title.trim().slice(0, 160),
      duration: String(fmt.duration || '').trim().slice(0, 80),
      instructions: String(fmt.instructions || '').slice(0, 2000),
      sections: fmt.sections.map((s) => ({
        name: String(s.name).trim().slice(0, 60),
        label: String(s.label || '').trim().slice(0, 120),
        kind: s.kind === 'mcq' || s.kind === 'long' ? s.kind : 'short',
        count: s.count,
        marks: s.marks,
        attempt: s.attempt,
        note: String(s.note || '').trim().slice(0, 240),
      })),
    };
    appendLog({ who: 'Admin', role: 'admin', action: 'Question paper format updated' });
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.post('/api/admin/papers/:teacherId/:key/receive', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const teacherId = String(req.params.teacherId || '');
    const key = String(req.params.key || '');
    const doc = db.papers[teacherId];
    const paper = doc?.papers?.[key];
    if (!paper) {
      res.status(404).json({ error: 'Question paper not found.' });
      return;
    }
    paper.received = true;
    paper.receivedAt = Date.now();
    appendLog({
      who: 'Admin',
      role: 'admin',
      action: 'Question paper received',
      sem: paper.sem,
      int: paper.int,
      code: paper.code,
      subject: paper.subject,
    });
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const kind = String(req.body?.kind || '');
    if (kind === 'college') {
      const college = typeof req.body?.college === 'string' ? req.body.college.trim() : '';
      if (!college || college.length > 160) {
        res.status(400).json({ error: 'Enter a college name.' });
        return;
      }
      db.cfg.college = college;
    } else if (kind === 'collegePassword') {
      const p = typeof req.body?.password === 'string' ? req.body.password : '';
      if (p.length < 4) {
        res.status(400).json({ error: 'At least 4 characters.' });
        return;
      }
      db.cfg.collegeHash = hashPassword(p);
      appendLog({ who: 'Admin', role: 'admin', action: 'College password changed' });
    } else if (kind === 'adminPassword') {
      const p = typeof req.body?.password === 'string' ? req.body.password : '';
      if (p.length < 4) {
        res.status(400).json({ error: 'At least 4 characters.' });
        return;
      }
      db.cfg.adminHash = hashPassword(p);
      appendLog({ who: 'Admin', role: 'admin', action: 'Admin password changed' });
    } else {
      res.status(400).json({ error: 'Unknown setting.' });
      return;
    }
    saveDb();
    res.json({ state: buildStateForUser(req.auth!) });
  });

  app.get('/api/admin/backup', requireAuth, requireAdmin, (_req, res) => {
    if (!db.cfg) {
      res.status(400).json({ error: 'Portal not set up.' });
      return;
    }
    const safeTeachers: Record<string, { name: string; createdAt: number }> = {};
    for (const [id, t] of Object.entries(db.teachers)) {
      safeTeachers[id] = { name: t.name, createdAt: t.createdAt };
    }
    res.json({
      app: 'dcp',
      v: 1,
      scope: 'all',
      exported: Date.now(),
      data: {
        cfg: { main: sanitizeConfigPublic(db.cfg) },
        students: db.students,
        teachers: safeTeachers,
        assign: db.assign,
        marks: db.marks,
        ctl: db.ctl,
        papers: db.papers,
        log: db.log,
      },
    });
  });

  app.post('/api/admin/backup/import', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const payload = req.body?.backup;
    const replace = Boolean(req.body?.replace);
    if (!payload || payload.app !== 'dcp' || !payload.data || typeof payload.data !== 'object') {
      res.status(400).json({ error: 'That file is not a valid marks file.' });
      return;
    }

    const d = payload.data as Record<string, Record<string, unknown>>;
    let importedCount = 0;

    if (replace && d.cfg?.main && typeof d.cfg.main === 'object' && db.cfg) {
      const incomingCfg = d.cfg.main as Partial<PortalConfigPublic>;
      if (typeof incomingCfg.college === 'string' && incomingCfg.college.trim()) {
        db.cfg.college = incomingCfg.college.trim();
      }
      if (incomingCfg.windows && typeof incomingCfg.windows === 'object') {
        db.cfg.windows = incomingCfg.windows;
      }
      if (incomingCfg.subjects && typeof incomingCfg.subjects === 'object') {
        db.cfg.subjects = incomingCfg.subjects;
      }
      if (incomingCfg.paperFormat && typeof incomingCfg.paperFormat === 'object') {
        db.cfg.paperFormat = incomingCfg.paperFormat;
      }
      importedCount++;
    }

    if (d.students && typeof d.students === 'object') {
      for (const [k, v] of Object.entries(d.students)) {
        if (!/^s[1-8]$/.test(k) || !v || !Array.isArray((v as { list?: Student[] }).list)) continue;
        if (replace || !db.students[k]) {
          db.students[k] = v as { list: Student[] };
          importedCount++;
        }
      }
    }

    if (d.teachers && typeof d.teachers === 'object') {
      for (const [id, v] of Object.entries(d.teachers)) {
        const t = v as { name?: string; createdAt?: number } | undefined;
        if (!t?.name) continue;
        if (replace || !db.teachers[id]) {
          db.teachers[id] = {
            name: String(t.name).trim(),
            pwHash: db.teachers[id]?.pwHash || '',
            createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
          };
          importedCount++;
        }
      }
    }

    if (d.assign && typeof d.assign === 'object') {
      for (const [k, v] of Object.entries(d.assign)) {
        if (replace || !db.assign[k]) {
          db.assign[k] = v as SubjectAssignment;
          importedCount++;
        }
      }
    }

    if (d.marks && typeof d.marks === 'object') {
      for (const [k, v] of Object.entries(d.marks)) {
        const incomingMark = v as MarksSheetDoc;
        const cur = db.marks[k];
        if (replace || !cur || (incomingMark.updatedAt || 0) > (cur.updatedAt || 0)) {
          db.marks[k] = incomingMark;
          importedCount++;
        }
      }
    }

    if (d.ctl && typeof d.ctl === 'object') {
      for (const [k, v] of Object.entries(d.ctl)) {
        if (replace || !db.ctl[k]) {
          db.ctl[k] = v as SheetControl;
          importedCount++;
        }
      }
    }

    if (d.papers && typeof d.papers === 'object') {
      for (const [tid, v] of Object.entries(d.papers)) {
        const incomingDoc = v as TeacherPapersDoc;
        if (!incomingDoc || !incomingDoc.papers) continue;
        if (replace || !db.papers[tid]) {
          db.papers[tid] = incomingDoc;
          importedCount++;
        } else {
          const curDoc = db.papers[tid];
          let changed = false;
          for (const [pk, np] of Object.entries(incomingDoc.papers)) {
            const op = curDoc.papers[pk];
            if (!op || (np.updatedAt || 0) > (op.updatedAt || 0)) {
              curDoc.papers[pk] = np;
              changed = true;
            }
          }
          if (changed) importedCount++;
        }
      }
    }

    appendLog({
      who: 'Admin',
      role: 'admin',
      action: replace ? 'Backup restored (replace)' : 'Backup imported (merge)',
      detail: `${importedCount} records processed`,
    });
    saveDb();
    res.json({ importedCount, state: buildStateForUser(req.auth!) });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dadhichi Internal Marks portal listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
