import type { Subject, Timetable } from '../types';
import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import { addDays, startOfDay } from './dates';
import { isRecord, persisted, usePersisted } from './persisted';
import { minutes, newSubject, SUBJECT_COLORS } from './school';

/**
 * Device-local WebUntis (Beta) timetable & substitution sync.
 * Credentials stay strictly local on this device and are NEVER exported in backups or Family Sync.
 */
export interface WebUntisChildConfig {
  memberId: string;
  server: string;
  school: string;
  username: string;
  password: string;
  updateTimetable: boolean;
  lastSyncedAt?: number;
}

export interface WebUntisSubstitution {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  subject: string;
  status: 'cancelled' | 'irregular';
  room?: string;
  teacher?: string;
  note?: string;
}

export interface WebUntisState {
  enabled: boolean;
  accounts: WebUntisChildConfig[];
  substitutions: WebUntisSubstitution[];
}

export interface WebUntisRawSubject {
  id: number;
  name?: string;
  longName?: string;
}

export interface WebUntisRawRef {
  id?: number;
  name?: string;
  longname?: string;
}

export interface WebUntisRawLesson {
  id?: number;
  date: number; // YYYYMMDD
  startTime: number; // e.g. 800, 1045
  endTime: number;
  su?: WebUntisRawRef[];
  ro?: WebUntisRawRef[];
  te?: WebUntisRawRef[];
  code?: 'cancelled' | 'irregular' | string;
  lstext?: string;
  substText?: string;
}

export type WebUntisErrorCode = 'invalid_config' | 'cors_blocked' | 'auth_failed' | 'rpc_error' | 'network';

export class WebUntisError extends Error {
  readonly code: WebUntisErrorCode;
  constructor(code: WebUntisErrorCode, message: string) {
    super(message);
    this.name = 'WebUntisError';
    this.code = code;
  }
}

export interface WebUntisTimetablePlan {
  cells: (string | null)[][];
  matchedLessons: number;
  newSubjects: Subject[];
}

export interface WebUntisSyncResult {
  substitutions: WebUntisSubstitution[];
  rawLessons: WebUntisRawLesson[];
  subjectMap: Map<number, { name: string; longName: string }>;
}

export type WebUntisRpcTransport = (url: string, method: string, params: Record<string, unknown>, cookie?: string) => Promise<unknown>;

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^\d{2}:\d{2}$/;

function sanitizeAccount(raw: unknown): WebUntisChildConfig | null {
  if (!isRecord(raw) || typeof raw.memberId !== 'string' || !raw.memberId.trim()) return null;
  return {
    memberId: raw.memberId.trim(),
    server: typeof raw.server === 'string' ? raw.server.trim() : '',
    school: typeof raw.school === 'string' ? raw.school.trim() : '',
    username: typeof raw.username === 'string' ? raw.username.trim() : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    updateTimetable: raw.updateTimetable !== false,
    ...(typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? { lastSyncedAt: raw.lastSyncedAt } : {}),
  };
}

function sanitizeSubstitution(raw: unknown): WebUntisSubstitution | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.memberId !== 'string' ||
    typeof raw.date !== 'string' ||
    !YMD_RE.test(raw.date) ||
    typeof raw.start !== 'string' ||
    !HM_RE.test(raw.start) ||
    typeof raw.end !== 'string' ||
    !HM_RE.test(raw.end) ||
    typeof raw.subject !== 'string' ||
    (raw.status !== 'cancelled' && raw.status !== 'irregular')
  ) {
    return null;
  }
  return {
    id: raw.id,
    memberId: raw.memberId,
    date: raw.date,
    start: raw.start,
    end: raw.end,
    subject: raw.subject,
    status: raw.status,
    ...(typeof raw.room === 'string' && raw.room.trim() ? { room: raw.room.trim() } : {}),
    ...(typeof raw.teacher === 'string' && raw.teacher.trim() ? { teacher: raw.teacher.trim() } : {}),
    ...(typeof raw.note === 'string' && raw.note.trim() ? { note: raw.note.trim() } : {}),
  };
}

function sanitizeWebUntisState(raw: unknown): WebUntisState {
  if (!isRecord(raw)) return { enabled: false, accounts: [], substitutions: [] };
  const accounts = Array.isArray(raw.accounts) ? raw.accounts.map(sanitizeAccount).filter((x): x is WebUntisChildConfig => x !== null) : [];
  const substitutions = Array.isArray(raw.substitutions)
    ? raw.substitutions.map(sanitizeSubstitution).filter((x): x is WebUntisSubstitution => x !== null)
    : [];
  return {
    enabled: raw.enabled === true,
    accounts,
    substitutions,
  };
}

export const webuntisStore = persisted<WebUntisState>('fc.timetable.webuntis', sanitizeWebUntisState);

export function useWebUntis() {
  const state = usePersisted(webuntisStore);
  return {
    state,
    setEnabled: (enabled: boolean) => webuntisStore.set((cur) => ({ ...cur, enabled })),
    upsertAccount: (cfg: WebUntisChildConfig) =>
      webuntisStore.set((cur) => {
        const clean = sanitizeAccount(cfg);
        if (!clean) return cur;
        const exists = cur.accounts.some((a) => a.memberId === clean.memberId);
        return {
          ...cur,
          accounts: exists ? cur.accounts.map((a) => (a.memberId === clean.memberId ? clean : a)) : [...cur.accounts, clean],
        };
      }),
    removeAccount: (memberId: string) =>
      webuntisStore.set((cur) => ({
        ...cur,
        accounts: cur.accounts.filter((a) => a.memberId !== memberId),
        substitutions: cur.substitutions.filter((s) => s.memberId !== memberId),
      })),
  };
}

export function pruneWebUntisMember(memberId: string): void {
  webuntisStore.set((cur) => {
    const accounts = cur.accounts.filter((a) => a.memberId !== memberId);
    const substitutions = cur.substitutions.filter((s) => s.memberId !== memberId);
    return accounts.length === cur.accounts.length && substitutions.length === cur.substitutions.length
      ? cur
      : { ...cur, accounts, substitutions };
  });
}

export function isWebUntisAccountReady(cfg: WebUntisChildConfig | undefined): cfg is WebUntisChildConfig {
  return Boolean(cfg && cfg.server.trim() && cfg.school.trim() && cfg.username.trim() && cfg.password);
}

/** Normalizes a WebUntis host or URL (e.g. `hepta.webuntis.com` -> `https://hepta.webuntis.com`). */
export function normalizeWebUntisServer(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname || !u.hostname.includes('.')) return null;
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

/** Builds the WebUntis JSON-RPC 2.0 endpoint URL for a school. */
export function buildWebUntisRpcUrl(server: string, school: string): string | null {
  const base = normalizeWebUntisServer(server);
  const cleanSchool = school.trim();
  if (!base || !cleanSchool) return null;
  return `${base}/WebUntis/jsonrpc.do?school=${encodeURIComponent(cleanSchool)}`;
}

/** Formats WebUntis integer date `YYYYMMDD` into `YYYY-MM-DD`. */
export function formatUntisDate(num: number): string {
  const s = String(Math.trunc(num)).padStart(8, '0');
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

/** Converts a local Date into WebUntis integer date `YYYYMMDD`. */
export function toUntisDateNumber(d: Date): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** Formats WebUntis integer time (e.g. `800` or `1345`) into `HH:MM`. */
export function formatUntisTime(num: number): string {
  const n = Math.max(0, Math.trunc(num));
  const h = Math.floor(n / 100) % 24;
  const m = n % 100;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function resolveLessonSubject(lesson: WebUntisRawLesson, subjectMap: Map<number, { name: string; longName: string }>): string {
  const ref = lesson.su?.[0];
  if (ref) {
    if (typeof ref.id === 'number') {
      const hit = subjectMap.get(ref.id);
      if (hit) return (hit.longName || hit.name).trim();
    }
    const direct = (ref.longname || ref.name || '').trim();
    if (direct) return direct;
  }
  const text = (lesson.lstext || lesson.substText || '').trim();
  return text || 'Unterricht';
}

function resolveLessonRoom(lesson: WebUntisRawLesson): string | undefined {
  const ref = lesson.ro?.[0];
  const val = (ref?.name || ref?.longname || '').trim();
  return val || undefined;
}

function resolveLessonTeacher(lesson: WebUntisRawLesson): string | undefined {
  const ref = lesson.te?.[0];
  const val = (ref?.longname || ref?.name || '').trim();
  return val || undefined;
}

/** Extracts cancelled and irregular (substitution) lessons for display in the timetable banner. */
export function parseWebUntisSubstitutions(
  rawLessons: readonly WebUntisRawLesson[],
  subjectMap: Map<number, { name: string; longName: string }>,
  memberId: string,
): WebUntisSubstitution[] {
  const out: WebUntisSubstitution[] = [];
  const seen = new Set<string>();

  for (const lesson of rawLessons) {
    if (lesson.code !== 'cancelled' && lesson.code !== 'irregular') continue;
    if (typeof lesson.date !== 'number' || typeof lesson.startTime !== 'number' || typeof lesson.endTime !== 'number') continue;
    const date = formatUntisDate(lesson.date);
    const start = formatUntisTime(lesson.startTime);
    const end = formatUntisTime(lesson.endTime);
    const subject = resolveLessonSubject(lesson, subjectMap);
    const id = `${memberId}:${lesson.id ?? `${date}-${start}-${subject}`}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const room = resolveLessonRoom(lesson);
    const teacher = resolveLessonTeacher(lesson);
    const note = [lesson.substText?.trim(), lesson.lstext?.trim()].filter(Boolean).join(' · ') || undefined;

    out.push({
      id,
      memberId,
      date,
      start,
      end,
      subject,
      status: lesson.code,
      ...(room ? { room } : {}),
      ...(teacher ? { teacher } : {}),
      ...(note && note !== subject ? { note } : {}),
    });
  }

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.subject.localeCompare(b.subject));
}

function matchWebUntisSubject(title: string, subjects: readonly Subject[]): Subject | undefined {
  const clean = title.trim().toLowerCase();
  if (!clean) return undefined;
  const exact = subjects.find((s) => s.name.toLowerCase() === clean || s.short.toLowerCase() === clean);
  if (exact) return exact;
  const token = clean.split(/[\s\-–:/(,]+/)[0];
  return subjects.find(
    (s) =>
      (s.name.length >= 4 && clean.includes(s.name.toLowerCase())) ||
      (s.short.length >= 2 && token === s.short.toLowerCase()) ||
      (token.length >= 4 && s.name.toLowerCase().startsWith(token)),
  );
}

/**
 * Maps regular (non-cancelled) Mon–Fri WebUntis lessons onto the closest periods of a child's timetable.
 * Existing cells without a matching WebUntis lesson are kept intact.
 */
export function mapWebUntisToTimetable(
  rawLessons: readonly WebUntisRawLesson[],
  subjectMap: Map<number, { name: string; longName: string }>,
  timetable: Timetable,
  subjects: readonly Subject[],
): WebUntisTimetablePlan {
  const cells = timetable.cells.map((row) => [...row]);
  if (!rawLessons.length || timetable.periods.length === 0) {
    return { cells, matchedLessons: 0, newSubjects: [] };
  }

  const periodStarts = timetable.periods.map((p) => minutes(p.start));
  const known: Subject[] = [...subjects];
  const newSubjects: Subject[] = [];
  const filled = new Set<string>();
  let matchedLessons = 0;

  for (const lesson of rawLessons) {
    if (lesson.code === 'cancelled') continue;
    if (typeof lesson.date !== 'number' || typeof lesson.startTime !== 'number') continue;
    const ymd = formatUntisDate(lesson.date);
    const [y, m, d] = ymd.split('-').map(Number);
    const jsDay = new Date(y, m - 1, d).getDay();
    if (jsDay < 1 || jsDay > 5) continue;
    const schoolDay = jsDay - 1;

    const startHm = formatUntisTime(lesson.startTime);
    const lessonMin = minutes(startHm);
    let bestP = -1;
    let bestDiff = 21; // ±20 min tolerance
    for (let p = 0; p < periodStarts.length; p++) {
      const diff = Math.abs(periodStarts[p] - lessonMin);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestP = p;
      }
    }
    if (bestP < 0) continue;

    const rawTitle = resolveLessonSubject(lesson, subjectMap);
    if (!rawTitle) continue;
    let subj = matchWebUntisSubject(rawTitle, known);
    if (!subj) {
      subj = newSubject(rawTitle, SUBJECT_COLORS[(known.length + newSubjects.length) % SUBJECT_COLORS.length]);
      known.push(subj);
      newSubjects.push(subj);
    }

    const slotKey = `${schoolDay}:${bestP}`;
    if (!filled.has(slotKey)) {
      filled.add(slotKey);
      cells[schoolDay][bestP] = subj.id;
      matchedLessons += 1;
    }
  }

  return { cells, matchedLessons, newSubjects };
}

function classifyRpcError(code: unknown, message: string): WebUntisError {
  const num = typeof code === 'number' ? code : 0;
  if (num === -8504 || num === -8507 || num === -8520 || /bad credentials|not authenticated|login/i.test(message)) {
    return new WebUntisError('auth_failed', message || 'Authentication failed');
  }
  return new WebUntisError('rpc_error', message || `WebUntis error ${num}`);
}

/** Default JSON-RPC 2.0 transport: direct native HTTP on Android, standard fetch on Web (with clear CORS error). */
export const defaultWebUntisRpc: WebUntisRpcTransport = async (url, method, params, cookie) => {
  const payload = { id: 'homewally', method, params, jsonrpc: '2.0' };
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(cookie ? { Cookie: cookie } : {}),
  };

  let status: number;
  let data: unknown;

  if (capabilities.nativeHttp) {
    try {
      const res = await nativeRequest('post', {
        url,
        headers,
        data: payload,
        responseType: 'json',
        connectTimeout: 12_000,
        readTimeout: 12_000,
      });
      status = res.status;
      data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    } catch (err) {
      throw new WebUntisError('network', err instanceof Error ? err.message : 'Network error');
    }
  } else {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err instanceof TypeError) {
        throw new WebUntisError('cors_blocked', 'Browser blocked direct WebUntis request (CORS).');
      }
      throw new WebUntisError('network', err instanceof Error ? err.message : 'Network error');
    }
    status = res.status;
    try {
      data = await res.json();
    } catch {
      throw new WebUntisError('rpc_error', `HTTP ${status}`);
    }
  }

  if (status === 401 || status === 403) {
    throw new WebUntisError('auth_failed', `HTTP ${status}`);
  }
  if (status < 200 || status >= 300) {
    throw new WebUntisError('rpc_error', `HTTP ${status}`);
  }
  if (isRecord(data) && isRecord(data.error)) {
    throw classifyRpcError(data.error.code, typeof data.error.message === 'string' ? data.error.message : '');
  }
  if (!isRecord(data) || !('result' in data)) {
    throw new WebUntisError('rpc_error', 'Invalid WebUntis response');
  }
  return data.result;
};

/**
 * Authenticates against a school's WebUntis JSON-RPC endpoint, fetches the next 7 days of lessons + substitutions,
 * updates the local store for this child, and always logs out cleanly afterwards.
 */
export async function syncWebUntisChild(
  cfg: WebUntisChildConfig,
  options?: { now?: Date; rpc?: WebUntisRpcTransport },
): Promise<WebUntisSyncResult> {
  const url = buildWebUntisRpcUrl(cfg.server, cfg.school);
  if (!url || !cfg.username.trim() || !cfg.password) {
    throw new WebUntisError('invalid_config', 'Missing WebUntis server, school, username or password.');
  }

  const rpc = options?.rpc ?? defaultWebUntisRpc;
  const now = options?.now ?? new Date();
  const auth = await rpc(url, 'authenticate', {
    user: cfg.username.trim(),
    password: cfg.password,
    client: 'HomeWally',
  });

  if (!isRecord(auth) || typeof auth.sessionId !== 'string' || !auth.sessionId) {
    throw new WebUntisError('auth_failed', 'No WebUntis session returned.');
  }

  const cookie = `JSESSIONID=${auth.sessionId}`;
  const personType = typeof auth.personType === 'number' ? auth.personType : 0;
  const personId = typeof auth.personId === 'number' ? auth.personId : 0;

  try {
    const subjectMap = new Map<number, { name: string; longName: string }>();
    try {
      const rawSubjects = await rpc(url, 'getSubjects', {}, cookie);
      if (Array.isArray(rawSubjects)) {
        for (const item of rawSubjects as WebUntisRawSubject[]) {
          if (typeof item?.id === 'number') {
            subjectMap.set(item.id, {
              name: typeof item.name === 'string' ? item.name : '',
              longName: typeof item.longName === 'string' ? item.longName : '',
            });
          }
        }
      }
    } catch {
      /* Some schools disable getSubjects for student roles; lesson.su fallback still works. */
    }

    const startDate = toUntisDateNumber(startOfDay(now));
    const endDate = toUntisDateNumber(addDays(startOfDay(now), 7));
    const ttParams: Record<string, unknown> =
      personId > 0 && personType > 0 ? { id: personId, type: personType, startDate, endDate } : { startDate, endDate };

    const rawResult = await rpc(url, 'getTimetable', ttParams, cookie);
    const rawLessons = Array.isArray(rawResult) ? (rawResult as WebUntisRawLesson[]) : [];
    const substitutions = parseWebUntisSubstitutions(rawLessons, subjectMap, cfg.memberId);

    const syncedAt = Date.now();
    webuntisStore.set((cur) => ({
      ...cur,
      accounts: cur.accounts.map((a) => (a.memberId === cfg.memberId ? { ...a, lastSyncedAt: syncedAt } : a)),
      substitutions: [...cur.substitutions.filter((s) => s.memberId !== cfg.memberId), ...substitutions],
    }));

    return { substitutions, rawLessons, subjectMap };
  } finally {
    try {
      await rpc(url, 'logout', {}, cookie);
    } catch {
      /* ignore logout failures */
    }
  }
}
