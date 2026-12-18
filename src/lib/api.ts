import type {
  AuthSession,
  BootstrapInfo,
  PaperFormat,
  PortalState,
  QuestionItem,
  Student,
  Subject,
  TimeWindow,
} from '../shared/portalTypes';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const msg = typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  bootstrap(): Promise<BootstrapInfo> {
    return request<BootstrapInfo>('/api/bootstrap');
  },

  setup(body: {
    college: string;
    adminPassword: string;
    collegePassword: string;
  }): Promise<{ session: AuthSession; state: PortalState }> {
    return request('/api/setup', { method: 'POST', body });
  },

  adminLogin(password: string): Promise<{ session: AuthSession; state: PortalState }> {
    return request('/api/auth/admin', { method: 'POST', body: { password } });
  },

  teacherLogin(body: {
    college: string;
    teacherId: string;
    password: string;
  }): Promise<{ session: AuthSession; state: PortalState }> {
    return request('/api/auth/teacher-login', { method: 'POST', body });
  },

  teacherRegister(body: {
    college: string;
    name: string;
    collegePassword: string;
    password: string;
  }): Promise<{ session: AuthSession; state: PortalState }> {
    return request('/api/auth/teacher-register', { method: 'POST', body });
  },

  fetchState(
    token: string,
    version?: number
  ): Promise<{ unchanged: boolean; version?: number; state?: PortalState }> {
    const qs = version ? `?version=${version}` : '';
    return request(`/api/state${qs}`, { token });
  },

  saveMarks(
    token: string,
    sem: number,
    intNum: number,
    id: string,
    body: { max: string; marks: Record<string, string> }
  ): Promise<{ saved: boolean; noChange?: boolean; state: PortalState }> {
    return request(`/api/marks/${sem}/${intNum}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  savePaper(
    token: string,
    sem: number,
    intNum: number,
    id: string,
    body: { secs: QuestionItem[][]; notes: string; submit: boolean }
  ): Promise<{ saved: boolean; state: PortalState }> {
    return request(`/api/papers/${sem}/${intNum}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  changeTeacherPassword(
    token: string,
    oldPassword: string,
    newPassword: string
  ): Promise<{ saved: boolean }> {
    return request('/api/teacher/password', {
      method: 'POST',
      token,
      body: { oldPassword, newPassword },
    });
  },

  exportTeacherMine(token: string): Promise<unknown> {
    return request('/api/teacher/export-mine', { token });
  },

  adminControlSheet(
    token: string,
    body: { sem: number; int: number; id: string; action: 'unlock' | 'lock'; durationMs?: number }
  ): Promise<{ state: PortalState }> {
    return request('/api/admin/ctl', { method: 'POST', token, body });
  },

  adminSaveWindows(
    token: string,
    windows: Record<string, TimeWindow>
  ): Promise<{ state: PortalState }> {
    return request('/api/admin/windows', { method: 'PUT', token, body: { windows } });
  },

  adminSaveSubjects(
    token: string,
    sem: number,
    subjects: Subject[]
  ): Promise<{ state: PortalState }> {
    return request('/api/admin/subjects', { method: 'PUT', token, body: { sem, subjects } });
  },

  adminAssignTeacher(
    token: string,
    sem: number,
    id: string,
    teacherId: string
  ): Promise<{ state: PortalState }> {
    return request('/api/admin/assign', { method: 'PUT', token, body: { sem, id, teacherId } });
  },

  adminSaveStudents(
    token: string,
    sem: number,
    list: Student[]
  ): Promise<{ state: PortalState }> {
    return request(`/api/admin/students/${sem}`, { method: 'PUT', token, body: { list } });
  },

  adminAddTeacher(
    token: string,
    name: string,
    password: string
  ): Promise<{ state: PortalState }> {
    return request('/api/admin/teachers', { method: 'POST', token, body: { name, password } });
  },

  adminSetTeacherPassword(
    token: string,
    teacherId: string,
    password: string
  ): Promise<{ state: PortalState }> {
    return request(`/api/admin/teachers/${encodeURIComponent(teacherId)}/password`, {
      method: 'PUT',
      token,
      body: { password },
    });
  },

  adminDeleteTeacher(token: string, teacherId: string): Promise<{ state: PortalState }> {
    return request(`/api/admin/teachers/${encodeURIComponent(teacherId)}`, {
      method: 'DELETE',
      token,
    });
  },

  adminSavePaperFormat(token: string, paperFormat: PaperFormat): Promise<{ state: PortalState }> {
    return request('/api/admin/paper-format', {
      method: 'PUT',
      token,
      body: { paperFormat },
    });
  },

  adminMarkPaperReceived(
    token: string,
    teacherId: string,
    key: string
  ): Promise<{ state: PortalState }> {
    return request(
      `/api/admin/papers/${encodeURIComponent(teacherId)}/${encodeURIComponent(key)}/receive`,
      { method: 'POST', token }
    );
  },

  adminUpdateSettings(
    token: string,
    body: { kind: 'college'; college: string } | { kind: 'collegePassword' | 'adminPassword'; password: string }
  ): Promise<{ state: PortalState }> {
    return request('/api/admin/settings', { method: 'PUT', token, body });
  },

  adminExportBackup(token: string): Promise<unknown> {
    return request('/api/admin/backup', { token });
  },

  adminImportBackup(
    token: string,
    backup: unknown,
    replace: boolean
  ): Promise<{ importedCount: number; state: PortalState }> {
    return request('/api/admin/backup/import', {
      method: 'POST',
      token,
      body: { backup, replace },
    });
  },
};
