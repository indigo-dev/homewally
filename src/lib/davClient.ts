import { nativeCustomRequest } from '../native/http';
import { capabilities } from '../native/platform';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { parseIcs } from './ics';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';
import { parseVcardBirthdays, type ImportedBirthday } from './vcard';

export type DavAccountKind = 'caldav' | 'vtodo' | 'carddav';

/**
 * Device-local CalDAV / CardDAV account (Nextcloud, iCloud app password, Posteo, Mailbox, Radicale).
 * Credentials stay strictly on this device and are NEVER exported in JSON backups or Family Sync.
 */
export interface DavAccount {
  id: string;
  label: string;
  kind: DavAccountKind;
  url: string;
  username: string;
  password: string;
  enabled: boolean;
  lastSyncedAt?: number;
}

export interface DavCachedEvent {
  accountId: string;
  href: string;
  uid: string;
  title: string;
  startMs: number;
  endMs: number;
  allDay: boolean;
  location?: string;
  notes?: string;
}

export interface DavState {
  enabled: boolean;
  accounts: DavAccount[];
  cachedEvents: DavCachedEvent[];
}

export interface DavResource {
  href: string;
  etag?: string;
  data?: string;
}

export interface DavTodoItem {
  uid: string;
  text: string;
  done: boolean;
  due?: string;
}

const DAV_KINDS = new Set<DavAccountKind>(['caldav', 'vtodo', 'carddav']);

export function normalizeDavUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

function defaultDavState(): DavState {
  return { enabled: false, accounts: [], cachedEvents: [] };
}

function sanitizeDavAccount(raw: unknown): DavAccount | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const url = normalizeDavUrl(raw.url);
  if (!url) return null;
  const kind: DavAccountKind =
    typeof raw.kind === 'string' && DAV_KINDS.has(raw.kind as DavAccountKind) ? (raw.kind as DavAccountKind) : 'caldav';
  return {
    id: raw.id,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : new URL(url).hostname,
    kind,
    url,
    username: typeof raw.username === 'string' ? raw.username : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    enabled: raw.enabled !== false,
    ...(typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? { lastSyncedAt: raw.lastSyncedAt } : {}),
  };
}

function sanitizeDavState(raw: unknown): DavState {
  if (!isRecord(raw)) return defaultDavState();
  const accounts = Array.isArray(raw.accounts) ? raw.accounts.map(sanitizeDavAccount).filter((a): a is DavAccount => Boolean(a)) : [];
  const cachedEvents = Array.isArray(raw.cachedEvents)
    ? raw.cachedEvents.filter(
        (e): e is DavCachedEvent =>
          isRecord(e) &&
          typeof e.accountId === 'string' &&
          typeof e.uid === 'string' &&
          typeof e.title === 'string' &&
          typeof e.startMs === 'number' &&
          typeof e.endMs === 'number',
      )
    : [];
  return { enabled: raw.enabled === true, accounts, cachedEvents };
}

export const davStore = persisted<DavState>('fc.dav.accounts', sanitizeDavState);

export function useDavAccounts() {
  const state = usePersisted(davStore);
  return {
    state,
    setEnabled: (enabled: boolean) => davStore.set((cur) => ({ ...cur, enabled })),
    upsertAccount: (acc: DavAccount) =>
      davStore.set((cur) => {
        const idx = cur.accounts.findIndex((a) => a.id === acc.id);
        const accounts = idx >= 0 ? cur.accounts.map((a, i) => (i === idx ? acc : a)) : [...cur.accounts, acc];
        return { ...cur, enabled: true, accounts };
      }),
    removeAccount: (id: string) =>
      davStore.set((cur) => ({
        ...cur,
        accounts: cur.accounts.filter((a) => a.id !== id),
        cachedEvents: cur.cachedEvents.filter((e) => e.accountId !== id),
      })),
  };
}

function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `Basic ${btoa(binary)}`;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function formatIcsUtc(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

export function buildCalDavQueryXml(start: Date, end: Date, component: 'VEVENT' | 'VTODO' = 'VEVENT'): string {
  if (component === 'VTODO') {
    return `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><d:getetag/><c:calendar-data/></d:prop>
  <c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VTODO"/></c:comp-filter></c:filter>
</c:calendar-query>`;
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><d:getetag/><c:calendar-data/></d:prop>
  <c:filter>
    <c:comp-filter name="VCALENDAR">
      <c:comp-filter name="VEVENT">
        <c:time-range start="${formatIcsUtc(start)}" end="${formatIcsUtc(end)}"/>
      </c:comp-filter>
    </c:comp-filter>
  </c:filter>
</c:calendar-query>`;
}

export function buildCardDavQueryXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<cr:addressbook-query xmlns:d="DAV:" xmlns:cr="urn:ietf:params:xml:ns:carddav">
  <d:prop><d:getetag/><cr:address-data/></d:prop>
  <cr:filter/>
</cr:addressbook-query>`;
}

/** Parses WebDAV/CalDAV/CardDAV XML Multi-Status responses regardless of namespace prefixes. */
export function parseMultiStatusXml(xml: string): DavResource[] {
  const out: DavResource[] = [];
  const respRe = /<(?:[a-z0-9_-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?response>/gi;
  let m: RegExpExecArray | null;
  while ((m = respRe.exec(xml)) !== null) {
    const block = m[1];
    const hrefMatch = /<(?:[a-z0-9_-]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?href>/i.exec(block);
    const etagMatch = /<(?:[a-z0-9_-]+:)?getetag\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?getetag>/i.exec(block);
    const dataMatch =
      /<(?:[a-z0-9_-]+:)?(?:calendar-data|address-data)\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?(?:calendar-data|address-data)>/i.exec(block);
    const href = hrefMatch ? decodeXmlEntities(hrefMatch[1]).trim() : '';
    if (!href) continue;
    out.push({
      href,
      ...(etagMatch ? { etag: decodeXmlEntities(etagMatch[1]).trim() } : {}),
      ...(dataMatch ? { data: decodeXmlEntities(dataMatch[1]).trim() } : {}),
    });
  }
  return out;
}

function escapeIcsValue(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

/** Builds a standards-compliant RFC 5545 VCALENDAR/VEVENT payload for CalDAV PUT. */
export function buildVEventIcs(input: {
  uid?: string;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  notes?: string;
}): string {
  const id = input.uid ?? `${uid()}@homewally`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HomeWally//CalDAV//EN',
    'BEGIN:VEVENT',
    `UID:${id}`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
  ];
  if (input.allDay) {
    const s = dayKey(input.start).replace(/-/g, '');
    const endDate = input.end > input.start ? input.end : addDays(input.start, 1);
    const e = dayKey(endDate).replace(/-/g, '');
    lines.push(`DTSTART;VALUE=DATE:${s}`, `DTEND;VALUE=DATE:${e}`);
  } else {
    lines.push(`DTSTART:${formatIcsUtc(input.start)}`, `DTEND:${formatIcsUtc(input.end)}`);
  }
  lines.push(`SUMMARY:${escapeIcsValue(input.title.trim())}`);
  if (input.location?.trim()) lines.push(`LOCATION:${escapeIcsValue(input.location.trim())}`);
  if (input.notes?.trim()) lines.push(`DESCRIPTION:${escapeIcsValue(input.notes.trim())}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/** Extracts VTODO items from an ICS payload (e.g. Nextcloud Tasks / CalDAV tasks). */
export function parseVTodoItems(icsText: string): DavTodoItem[] {
  const unfolded = icsText.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const blocks = unfolded.match(/BEGIN:VTODO[\s\S]*?END:VTODO/g) ?? [];
  const out: DavTodoItem[] = [];
  for (const block of blocks) {
    const get = (prop: string) => {
      const m = new RegExp(`^${prop}(?:;[^:]*)?:(.*)$`, 'm').exec(block);
      return m ? m[1].trim() : '';
    };
    const summary = get('SUMMARY')
      .replace(/\\n/g, ' ')
      .replace(/\\([,;\\])/g, '$1')
      .trim();
    if (!summary) continue;
    const status = get('STATUS').toUpperCase();
    const dueRaw = get('DUE');
    const dueMatch = /^(\d{4})(\d{2})(\d{2})/.exec(dueRaw);
    const due = dueMatch ? `${dueMatch[1]}-${dueMatch[2]}-${dueMatch[3]}` : undefined;
    out.push({
      uid: get('UID') || uid(),
      text: summary,
      done: status === 'COMPLETED',
      ...(due ? { due } : {}),
    });
  }
  return out;
}

async function davRequest(
  account: Pick<DavAccount, 'url' | 'username' | 'password'>,
  method: 'REPORT' | 'PROPFIND' | 'PUT' | 'DELETE',
  targetUrl: string,
  body?: string,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; text: string }> {
  const headers: Record<string, string> = {
    ...(account.username || account.password ? { Authorization: encodeBasicAuth(account.username, account.password) } : {}),
    ...extraHeaders,
  };
  if (capabilities.nativeHttp) {
    const res = await nativeCustomRequest(method, {
      url: targetUrl,
      headers,
      data: body,
      responseType: 'text',
    });
    return { status: res.status, text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
  }
  const res = await fetch(targetUrl, { method, headers, body });
  return { status: res.status, text: await res.text() };
}

export async function syncCalDavAccount(account: DavAccount, now = new Date()): Promise<number> {
  const start = addDays(startOfDay(now), -30);
  const end = addDays(startOfDay(now), 180);
  const res = await davRequest(account, 'REPORT', account.url, buildCalDavQueryXml(start, end, 'VEVENT'), {
    Depth: '1',
    'Content-Type': 'application/xml; charset=utf-8',
  });
  if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);

  const resources = parseMultiStatusXml(res.text);
  const events: DavCachedEvent[] = [];
  for (const r of resources) {
    if (!r.data) continue;
    for (const ev of parseIcs(r.data, start, end)) {
      events.push({
        accountId: account.id,
        href: r.href,
        uid: ev.uid,
        title: ev.title,
        startMs: ev.start.getTime(),
        endMs: ev.end.getTime(),
        allDay: ev.allDay,
        location: ev.location,
        notes: ev.notes,
      });
    }
  }
  davStore.set((cur) => ({
    ...cur,
    accounts: cur.accounts.map((a) => (a.id === account.id ? { ...a, lastSyncedAt: Date.now() } : a)),
    cachedEvents: [...cur.cachedEvents.filter((e) => e.accountId !== account.id), ...events],
  }));
  return events.length;
}

export async function createCalDavEvent(
  account: DavAccount,
  input: { title: string; start: Date; end: Date; allDay?: boolean; location?: string; notes?: string },
): Promise<string> {
  const eventUid = `${uid()}@homewally`;
  const base = account.url.endsWith('/') ? account.url : `${account.url}/`;
  const targetUrl = `${base}${encodeURIComponent(eventUid)}.ics`;
  const res = await davRequest(account, 'PUT', targetUrl, buildVEventIcs({ ...input, uid: eventUid }), {
    'Content-Type': 'text/calendar; charset=utf-8',
  });
  if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
  await syncCalDavAccount(account).catch(() => {});
  return eventUid;
}

export async function fetchCalDavTodos(account: DavAccount): Promise<DavTodoItem[]> {
  const now = new Date();
  const res = await davRequest(account, 'REPORT', account.url, buildCalDavQueryXml(now, now, 'VTODO'), {
    Depth: '1',
    'Content-Type': 'application/xml; charset=utf-8',
  });
  if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
  const out: DavTodoItem[] = [];
  for (const r of parseMultiStatusXml(res.text)) {
    if (r.data) out.push(...parseVTodoItems(r.data));
  }
  davStore.set((cur) => ({
    ...cur,
    accounts: cur.accounts.map((a) => (a.id === account.id ? { ...a, lastSyncedAt: Date.now() } : a)),
  }));
  return out;
}

export async function fetchCardDavBirthdays(account: DavAccount): Promise<ImportedBirthday[]> {
  const res = await davRequest(account, 'REPORT', account.url, buildCardDavQueryXml(), {
    Depth: '1',
    'Content-Type': 'application/xml; charset=utf-8',
  });
  if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
  const vcards = parseMultiStatusXml(res.text)
    .map((r) => r.data ?? '')
    .filter(Boolean)
    .join('\r\n');
  davStore.set((cur) => ({
    ...cur,
    accounts: cur.accounts.map((a) => (a.id === account.id ? { ...a, lastSyncedAt: Date.now() } : a)),
  }));
  return parseVcardBirthdays(vcards);
}

export function expandDavCalendarEvents(state: DavState, range: DateRange): CalEvent[] {
  if (!state.enabled || state.cachedEvents.length === 0) return [];
  const enabledAccs = new Map(state.accounts.filter((a) => a.enabled && a.kind === 'caldav').map((a) => [a.id, a]));
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  const out: CalEvent[] = [];
  for (const ev of state.cachedEvents) {
    const acc = enabledAccs.get(ev.accountId);
    if (!acc) continue;
    if (ev.endMs <= startMs || ev.startMs >= endMs) continue;
    out.push({
      key: `caldav:${ev.accountId}:${ev.uid}:${ev.startMs}`,
      origin: { calendar: `caldav:${ev.accountId}`, uid: ev.uid },
      title: ev.title,
      start: new Date(ev.startMs),
      end: new Date(Math.max(ev.endMs, ev.startMs + 60_000)),
      allDay: ev.allDay,
      location: ev.location,
      notes: ev.notes,
      calendarName: acc.label,
      sourceModuleId: 'calendar',
      memberIds: [],
    });
  }
  return out;
}
