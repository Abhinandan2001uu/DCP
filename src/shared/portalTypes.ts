export const DEFAULT_COLLEGE = 'Dadhichi College of Pharmacy';

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;

export interface Subject {
  code: string;
  name: string;
}

export interface Student {
  roll: string;
  name: string;
  doa: string;
}

export interface TimeWindow {
  open?: number;
  close?: number;
}

export type QuestionKind = 'mcq' | 'short' | 'long';

export interface PaperSection {
  name: string;
  label: string;
  kind: QuestionKind;
  count: number;
  marks: number;
  attempt: number;
  note: string;
}

export interface PaperFormat {
  title: string;
  duration: string;
  instructions: string;
  sections: PaperSection[];
}

export interface PortalConfigPublic {
  college: string;
  windows: Record<string, TimeWindow>;
  subjects: Record<string, Subject[]>;
  paperFormat?: PaperFormat;
  createdAt: number;
}

export interface TeacherSummary {
  id: string;
  name: string;
  hasPassword: boolean;
  createdAt: number;
}

export interface SubjectAssignment {
  teacher: string;
  name: string;
  by?: string;
  ts: number;
}

export interface MarksSheetDoc {
  sem: number;
  int: number;
  id: string;
  code: string;
  max: number;
  marks: Record<string, string>;
  teacherId: string;
  teacherName: string;
  updatedAt: number;
  updatedBy: string;
  rev: number;
}

export interface SheetControl {
  locked: boolean;
  unlockUntil: number;
  by: string;
  ts: number;
}

export interface ActivityLogEntry {
  id?: string;
  ts: number;
  who: string;
  role: 'admin' | 'teacher';
  action: string;
  sem?: number;
  int?: number;
  code?: string;
  subject?: string;
  detail?: string;
  flag?: string;
}

export interface QuestionItem {
  q: string;
  o: [string, string, string, string];
  a: string;
}

export interface QuestionPaper {
  sem: number;
  int: number;
  id: string;
  code: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  secs: QuestionItem[][];
  notes: string;
  fmt: PaperFormat;
  status: 'draft' | 'submitted';
  submittedAt: number;
  received: boolean;
  receivedAt?: number;
  updatedAt: number;
}

export interface TeacherPapersDoc {
  owner: string;
  name: string;
  updatedAt: number;
  papers: Record<string, QuestionPaper>;
}

export interface PortalState {
  version: number;
  cfg: PortalConfigPublic;
  students: Record<string, { list: Student[] }>;
  teachers: Record<string, TeacherSummary>;
  assign: Record<string, SubjectAssignment>;
  marks: Record<string, MarksSheetDoc>;
  ctl: Record<string, SheetControl>;
  papers: Record<string, TeacherPapersDoc>;
  log: ActivityLogEntry[];
}

export interface BootstrapInfo {
  configured: boolean;
  envAdminConfigured: boolean;
  college: string;
  teachers: { id: string; name: string }[];
}

export interface AuthSession {
  token: string;
  role: 'admin' | 'teacher';
  teacherId?: string;
  name: string;
}

export const DEFAULT_FORMAT: PaperFormat = {
  title: 'Internal Assessment Question Paper',
  duration: '1 Hour',
  instructions:
    '1. All questions are compulsory unless stated otherwise.\n2. Write legibly.\n3. Figures to the right indicate full marks.',
  sections: [
    {
      name: 'Section A',
      label: 'Multiple Choice Questions',
      kind: 'mcq',
      count: 5,
      marks: 1,
      attempt: 0,
      note: 'Choose the correct option.',
    },
    {
      name: 'Section B',
      label: 'Short Answer Questions',
      kind: 'short',
      count: 5,
      marks: 2,
      attempt: 0,
      note: 'Answer all questions.',
    },
    {
      name: 'Section C',
      label: 'Long Answer Questions',
      kind: 'long',
      count: 3,
      marks: 5,
      attempt: 2,
      note: 'Answer any TWO questions.',
    },
  ],
};

export const DEFAULT_SUBJECTS: Record<string, Subject[]> = {
  '1': [
    { code: 'BP101T', name: 'Basics of Python Programming for Pharmaceutical Sciences (Theory)' },
    { code: 'BP102T', name: 'General Pharmacy (Theory)' },
    { code: 'BP103T', name: 'Healthcare Psychology and Communication Skills (Theory)' },
    { code: 'BP104T', name: 'Human Anatomy, Physiology and Pathophysiology I (Theory)' },
    { code: 'BP105T', name: 'Introduction to Pharmacognosy (Theory)' },
    { code: 'BP106T', name: 'Pharmaceutical Inorganic and Analytical Chemistry (Theory)' },
    { code: 'BP107P', name: 'General Pharmacy (Practical)' },
    { code: 'BP108P', name: 'Healthcare Psychology and Communication Skills (Practical)' },
    { code: 'BP109P', name: 'Human Anatomy, Physiology and Pathophysiology I (Practical)' },
    { code: 'BP110P', name: 'Introduction to Pharmacognosy (Practical)' },
    { code: 'BP111P', name: 'Pharmaceutical Inorganic and Analytical Chemistry (Practical)' },
  ],
  '2': [
    { code: 'BP201T', name: 'Applied Biostatistics and Data Analytics for Pharmaceutical Sciences (Theory)' },
    { code: 'BP202T', name: 'Biochemistry (Theory)' },
    { code: 'BP203T', name: 'Human Anatomy, Physiology and Pathophysiology II (Theory)' },
    { code: 'BP204T', name: 'Pharmaceutical Organic Chemistry (Theory)' },
    { code: 'BP205T', name: 'Pharmacognosy and Phytochemistry (Theory)' },
    { code: 'BP206T', name: 'Physical Pharmaceutics (Theory)' },
    { code: 'BP207P', name: 'Biochemistry (Practical)' },
    { code: 'BP208P', name: 'Human Anatomy, Physiology and Pathophysiology II (Practical)' },
    { code: 'BP209P', name: 'Pharmaceutical Organic Chemistry (Practical)' },
    { code: 'BP210P', name: 'Pharmacognosy and Phytochemistry (Practical)' },
    { code: 'BP211P', name: 'Physical Pharmaceutics (Practical)' },
    { code: 'BP212P AEC1', name: 'Communication Skills' },
    { code: 'BP212P AEC2', name: 'Mental Well-Being, Stress & Conflict Management' },
    { code: 'BP212P AEC3', name: 'Fundamentals of Computer Operations' },
  ],
  '3': [
    { code: 'BP301T', name: 'Introduction to Machine Learning in Pharmaceutical Sciences (Theory)' },
    { code: 'BP302T', name: 'Environmental Sciences (Theory)' },
    { code: 'BP303T', name: 'Ethics and Universal Human Values (Theory)' },
    { code: 'BP304T', name: 'General Pharmacology (Theory)' },
    { code: 'BP305T', name: 'Heterocyclic Compounds and Stereochemistry (Theory)' },
    { code: 'BP306T', name: 'Pharmaceutical Dosage Forms I (Theory)' },
    { code: 'BP307T', name: 'Pharmaceutical Engineering (Theory)' },
    { code: 'BP308T', name: 'Pharmaceutical Microbiology (Theory)' },
    { code: 'BP309P', name: 'General Pharmacology (Practical)' },
    { code: 'BP310P', name: 'Heterocyclic Compounds and Stereochemistry (Practical)' },
    { code: 'BP311P', name: 'Pharmaceutical Dosage Forms I (Practical)' },
    { code: 'BP312P AEC1', name: 'Nutraceuticals and Functional Foods' },
    { code: 'BP312P AEC2', name: 'Food Analysis' },
    { code: 'BP312P AEC3', name: 'Yoga and Life Sciences' },
  ],
  '4': [
    { code: 'BP401T', name: 'Herbal Drug Technology (Theory)' },
    { code: 'BP402T', name: 'Medicinal Chemistry (Theory)' },
    { code: 'BP403T', name: 'Pharmaceutical Biotechnology (Theory)' },
    { code: 'BP404T', name: 'Social Pharmacy and Public Health (Theory)' },
    { code: 'BP405T', name: 'Systemic Pharmacology I (Theory)' },
    { code: 'BP406P', name: 'Herbal Drug Technology (Practical)' },
    { code: 'BP407P', name: 'Medicinal Chemistry (Practical)' },
    { code: 'BP408P', name: 'Pharmaceutical Biotechnology (Practical)' },
    { code: 'BP409P', name: 'Social Pharmacy and Public Health (Practical)' },
    { code: 'BP410P', name: 'Systemic Pharmacology I (Practical)' },
    { code: 'BP411I', name: 'Internship (Mandatory)' },
  ],
  '5': [
    { code: 'BP501T', name: 'Biomedicinal Chemistry (Theory)' },
    { code: 'BP502T', name: 'Industrial Pharmacognosy (Theory)' },
    { code: 'BP503T', name: 'Innovation and Startup Ecosystem (Theory)' },
    { code: 'BP504T', name: 'Pharmaceutical Dosage Form II (Theory)' },
    { code: 'BP505T', name: 'Pharmaceutical Quality Assurance (Theory)' },
    { code: 'BP506T', name: 'Systemic Pharmacology II (Theory)' },
    { code: 'BP507P', name: 'Biomedicinal Chemistry (Practical)' },
    { code: 'BP508P', name: 'Industrial Pharmacognosy (Practical)' },
    { code: 'BP509P', name: 'Pharmaceutical Dosage Form II (Practical)' },
    { code: 'BP510P', name: 'Systemic Pharmacology II (Practical)' },
  ],
  '6': [
    { code: 'BP601T', name: 'Advanced Pharmacognosy (Theory)' },
    { code: 'BP602T', name: 'Biopharmaceutics and Pharmacokinetics (Theory)' },
    { code: 'BP603T', name: 'Intellectual Property Rights (Theory)' },
    { code: 'BP604T', name: 'AI Applications in Pharmaceutical Sciences (Theory)' },
    { code: 'BP605T', name: 'Pharmaceutical Analysis (Theory)' },
    { code: 'BP606T', name: 'Pharmaceutical Jurisprudence (Theory)' },
    { code: 'BP607T AEC1', name: 'Green Chemistry' },
    { code: 'BP607T AEC2', name: 'Materiovigilance and Hemovigilance' },
    { code: 'BP607T AEC3', name: 'Scientific Writing' },
    { code: 'BP607T AEC4', name: 'Drug Store and Business Management' },
    { code: 'BP607T AEC5', name: 'Career Building in Cultivation of Medicinal Plants' },
    { code: 'BP607T AEC6', name: 'Active Pharmaceutical Ingredients and Excipient Sciences' },
    { code: 'BP608P', name: 'Biopharmaceutics and Pharmacokinetics (Practical)' },
    { code: 'BP609P', name: 'Pharmaceutical Analysis (Practical)' },
    { code: 'BP610P SEC1', name: 'Computer-Aided Drug Design' },
    { code: 'BP610P SEC2', name: 'Validation Analytical Method Development' },
    { code: 'BP610P SEC3', name: 'Principles of Preclinical Studies' },
    { code: 'BP611P VAC1', name: 'Process Analytical Technology (PAT)' },
    { code: 'BP611P VAC2', name: 'QbD in Formulation Science' },
    { code: 'BP612I', name: 'Internship (Mandatory)' },
  ],
  '7': [],
  '8': [
    { code: 'BP801T', name: 'Ethical Considerations and Translational Applications of AI in Pharmacy (Theory)' },
    { code: 'BP802T', name: 'Clinical Pharmacotherapeutics (Theory)' },
    { code: 'BP803T', name: 'Industrial Pharmacy and Facility Design (Theory)' },
    { code: 'BP804T', name: 'Pharmaceutical Management (Theory)' },
    { code: 'BP805T', name: 'Sterile Dosage Forms and Novel Drug Delivery System (Theory)' },
    { code: 'BP806T AEC1', name: 'Pharmaceutical Packaging' },
    { code: 'BP806T AEC2', name: 'Supply Chain Management' },
    { code: 'BP806T AEC3', name: 'Industrial Safety and Waste Management' },
    { code: 'BP806T AEC4', name: 'Traditional Healing Practices of India' },
    { code: 'BP806T AEC5', name: 'Futuristic Pharma through AR/VR: Pharma 4.0' },
    { code: 'BP806T AEC6', name: 'Herbal Cosmetics for Industry Perspective' },
    { code: 'BP807P', name: 'Pharmaceutical Marketing Skills (Practical)' },
    { code: 'BP808P', name: 'Sterile Dosage Forms and Novel Drug Delivery System (Practical)' },
    { code: 'BP809P VAC1', name: 'Cleaning Validation' },
    { code: 'BP809P VAC2', name: 'Basic Training in Aseptic Handling Techniques' },
    { code: 'BP809P VAC3', name: 'Impurity Profiling' },
    { code: 'BP810RP', name: 'Research Project' },
  ],
};

export const DEFAULT_SEM1_STUDENTS: [string, string][] = [
  ['ABHIJIT BARIK', '2026-10-12'],
  ['ABHIJIT LENKA', '2026-09-28'],
  ['ACHYUTA RANJAN SWAIN', '2026-10-03'],
  ['AMRUTA PRIYADARSHINI DASH', '2026-10-03'],
  ['ANANYA SAMAL', '2026-09-26'],
  ['ANIMESH SRICHANDAN NAYAK', '2026-09-28'],
  ['ANKIT DAS', '2026-09-28'],
  ['ANKITA PATRA', '2026-10-07'],
  ['ANWESHA ARPITA', '2026-10-05'],
  ['ARATI PALEI', '2026-10-03'],
  ['ARPITA PRIYADARSHINI HOTA', '2026-09-21'],
  ['ARPITA SAHOO', '2026-09-26'],
  ['ASHUTOSH PANDA', '2026-10-07'],
  ['ASTHIK SWAIN', '2026-09-28'],
  ['AVIPSHA MOHAPATRA', '2026-10-10'],
  ['AYUSH KUMAR SAHOO', '2026-09-21'],
  ['BIJAN KUMAR DALAI', '2026-10-12'],
  ['BINOD TRIPATHY', '2026-09-29'],
  ['BISWABHUSAN NAYAK', '2026-09-28'],
  ['BISWAJEET DAS', '2026-09-26'],
  ['DEBENDRA BEHERA', '2026-09-29'],
  ['DEBI PRASAD MOHARANA', '2026-09-28'],
  ['DIBYAJYOTI NAIK', '2026-09-22'],
  ['DIBYAJYOTI PARIDA', '2026-10-03'],
  ['DIPTIMAYEE MALIK', '2026-10-01'],
  ['HIMADRI PARIDA', '2026-10-12'],
  ['HRUSIKESH SAHOO', '2026-09-28'],
  ['ITISH SETHI', '2026-09-21'],
  ['JAGADISH MOHANTY', '2026-10-05'],
  ['JANMEJAYA JENA', '2026-10-01'],
  ['JIVAN JYOTI SETHY', '2026-10-13'],
  ['KRISHNA ABHISEK DAS', '2026-09-26'],
  ['KRUTINANDAN BEHERA', '2026-09-28'],
  ['LIPSA PRIYADARSHANI JENA', '2026-10-03'],
  ['LISHARANI SAHOO', '2026-09-26'],
  ['LOTAKABINDU BEHERA', '2026-10-05'],
  ['MITRABHANU DAS', '2026-10-05'],
  ['MOTIRANJAN JENA', '2026-10-07'],
  ['MUKESH KUMAR MOHANTA', '2026-10-03'],
  ['NARAYAN ROUT', '2026-09-30'],
  ['NIHAR RANJAN ROUT', '2026-09-21'],
  ['NIKITA ROUTRAY', ''],
  ['NILADRI KUMAR SATAPATHY', '2026-10-05'],
  ['OMM PRAKASH DAS', '2026-09-26'],
  ['OMM PRAKASH MUDULI', '2026-09-28'],
  ['PALAK PRIYADARSINI LENKA', '2026-10-03'],
  ['PINAKI SWAIN', '2026-10-09'],
  ['PIYUSH PRADHAN', '2026-09-22'],
  ['PRACHI PRATIKSHYA BEHERA', '2026-10-10'],
  ['PRAGATI BEHERA', '2026-09-30'],
  ['PRATYUSH PRAGYAN PRUSTY', '2026-09-30'],
  ['PRATYUSH RANJAN BHOL', '2026-09-21'],
  ['PRIYADARSAN DHAL', '2026-10-05'],
  ['PRIYANKA PALLAVI PRIYADARSINI', '2026-10-03'],
  ['PRIYANSHI PRIYADARSHINI NAYAK', '2026-09-30'],
  ['RAJESH KUMAR SAHOO', '2026-10-05'],
  ['ROHAN PRIT SAHOO', '2026-09-28'],
  ['ROSAN SAHU', '2026-09-29'],
  ['ROSHAN KUMAR SAHOO', '2026-10-05'],
  ['SAI SANKAR KHATEI', '2026-09-26'],
  ['SAKTI PRASAD NAYAK', '2026-09-29'],
  ['SALINI SMRUTIREKHA', '2026-10-05'],
  ['SANCHITA DASH', '2026-10-06'],
  ['SANGRAM PARIDA', '2026-10-03'],
  ['SANKALPA ROUT', '2026-10-07'],
  ['SASWATI BEURA', '2026-10-05'],
  ['SATYAJIT BARIK', '2026-09-30'],
  ['SATYAJIT DAS', '2026-10-09'],
  ['SK IRFAN', '2026-10-09'],
  ['SOMYA RANJAN SWAIN', '2026-10-06'],
  ['SOUBHAGYA RANJAN PARIDA', '2026-09-30'],
  ['SOUMYA RANJAN BEHERA', '2026-10-03'],
  ['SOUMYA RANJAN JENA', '2026-09-26'],
  ['SOUMYA RANJAN SAHOO', '2026-09-28'],
  ['SOUMYARANJAN NAYAK', '2026-09-29'],
  ['SOUMYASHREE KHILAR', '2026-10-03'],
  ['SUBHAM KUMAR SETHI', '2026-10-05'],
  ['SUBHAM SAHOO', '2026-10-03'],
  ['SUBHAM SAMAL', '2026-09-28'],
  ['SUBHANKHYA RATH', '2026-09-26'],
  ['SUBHASHREE CHOUDHURY', '2026-10-01'],
  ['SUBHRAJIT BEHERA', '2026-09-30'],
  ['SUBHRANSHU SEKHAR PATRA', '2026-10-01'],
  ['SUDESHNA PRIYADARSINI', '2026-09-28'],
  ['SUDIPTA SEKHAR SAHOO', '2026-10-12'],
  ['SUJATA JENA', '2026-10-05'],
  ['SUMBUL AZIZ', '2026-09-29'],
  ['SUMBUL SAYEBA', '2026-10-07'],
  ['SUMIT KUMAR BEHERA', '2026-10-03'],
  ['SUSHREE SUBHASMITA NAIK', '2026-10-03'],
  ['SUVANKAR MOHAPATRA', '2026-10-01'],
  ['SUVASHMITA PARIDA', '2026-10-12'],
  ['SUVENDU PARHI', '2026-09-28'],
  ['SWADESH KUMAR DAS', '2026-09-28'],
  ['SWAGATIKA MAJHI', '2026-10-06'],
  ['SWAGATIKA SETHY', '2026-10-05'],
  ['SWAPNA JENA', '2026-09-28'],
  ['SWARUP RANJAN SAHOO', '2026-10-03'],
  ['SWASTI SAUJANYA BAL', '2026-10-09'],
  ['TAMANNA PRIYADARSHINI', '2026-10-05'],
  ['TANMAYA DASH', '2026-10-12'],
  ['TAPAN KUMAR PATRA', '2026-09-23'],
  ['TAPAS PRADHAN', '2026-09-28'],
  ['UMAKANTA NAIK', '2026-10-05'],
  ['YANGYASENI MALLA', '2026-09-28'],
];

export function slug(s: string): string {
  return String(s).trim().replace(/[^A-Za-z0-9_\-.]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
}

export function norm(s: string): string {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function sid(sub: Subject): string {
  return slug(sub.code);
}

export function sheetKey(sem: number, int: number, id: string): string {
  return `${sem}_${int}_${id}`;
}

export function fmtTotal(f: PaperFormat): number {
  return f.sections.reduce((t, s) => t + s.marks * (s.attempt || s.count), 0);
}

export interface LockStatus {
  open: boolean;
  why: 'ext' | 'admin' | 'early' | 'closed' | 'window' | 'free';
  at: number;
}

export function computeLockState(
  ctl: Record<string, SheetControl>,
  windows: Record<string, TimeWindow>,
  sem: number,
  int: number,
  id: string,
  now = Date.now()
): LockStatus {
  const c = ctl[sheetKey(sem, int, id)] || ({} as Partial<SheetControl>);
  const w = windows[`${sem}_${int}`] || {};
  if (c.unlockUntil && now < c.unlockUntil) return { open: true, why: 'ext', at: c.unlockUntil };
  if (c.locked) return { open: false, why: 'admin', at: 0 };
  if (w.open && now < w.open) return { open: false, why: 'early', at: w.open };
  if (w.close && now > w.close) return { open: false, why: 'closed', at: w.close };
  return { open: true, why: w.close ? 'window' : 'free', at: w.close || 0 };
}

export function parseMax(v: string): number | null {
  const s = String(v ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = parseFloat(s);
  return n > 0 && n <= 1000 ? n : null;
}

export function parseMark(v: string, max: number | null): { ok: boolean; val?: string; over?: boolean } {
  const s = String(v ?? '').trim();
  if (s === '') return { ok: true, val: '' };
  if (/^(ab|a|absent)$/i.test(s)) return { ok: true, val: 'AB' };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false };
  const n = parseFloat(s);
  if (max && n > max) return { ok: false, over: true };
  return { ok: true, val: String(n) };
}
