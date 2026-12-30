import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import type { Member } from '../types';
import type { Proxy } from './icsFetch';
import type { Expense, FinancePerson, FinanceData, ExpenseGroup } from './finance';
import { isRecord } from './persisted';

const SPLID_BASE = 'https://splid.herokuapp.com/parse/functions/';
const PAGE_LIMIT = 100;
const MAX_ROWS_PER_CLASS = 20_000;

export type SplidErrorCode =
  'invalid_code' | 'proxy_missing' | 'proxy_key_invalid' | 'proxy_outdated' | 'network' | 'incomplete' | 'unknown';

export class SplidSyncError extends Error {
  readonly code: SplidErrorCode;
  constructor(code: SplidErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

export function normalizeSplidCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function formatSplidCode(code: string): string {
  const clean = normalizeSplidCode(code);
  return clean.length === 9 ? `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6)}` : clean;
}

const randomUuid = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-4000-8000-${Math.random().toString(16).slice(2, 14)}`;

const currentInstallationId = randomUuid();

async function rawSplidPost(
  fn: 'joinGroupWithAnyCode' | 'findObjects',
  payload: Record<string, unknown>,
  proxy: Proxy,
  installationId: string,
): Promise<{ status: number; data: unknown }> {
  const SPLID_APP_ID = import.meta.env.VITE_SPLID_APP_ID?.trim();
  const SPLID_CLIENT_KEY = import.meta.env.VITE_SPLID_CLIENT_KEY?.trim();
  if (
    SPLID_APP_ID &&
    SPLID_CLIENT_KEY &&
    (import.meta.env.MODE === 'native' || import.meta.env.MODE === 'test') &&
    capabilities.nativeHttp
  ) {
    // Android app calls Splid's Parse Server directly — no Cloudflare Worker needed
    try {
      const res = await nativeRequest('post', {
        url: `${SPLID_BASE}${fn}`,
        headers: {
          'Content-Type': 'application/json',
          'x-parse-app-build-version': '182063',
          'x-parse-app-display-version': '1.8.2',
          'x-parse-application-id': SPLID_APP_ID,
          'x-parse-client-key': SPLID_CLIENT_KEY,
          'x-parse-installation-id': installationId,
          'X-Parse-Client-Version': 'i1.17.3',
          'x-parse-os-version': '13',
        },
        data: payload,
        responseType: 'json',
        connectTimeout: 12_000,
        readTimeout: 12_000,
      });
      return { status: res.status, data: res.data };
    } catch {
      throw new SplidSyncError('network');
    }
  }

  // PWA routes through the user's Cloudflare Worker to bypass browser CORS
  const base = proxy.url.trim().replace(/\/+$/, '');
  if (!base) throw new SplidSyncError('proxy_missing');
  let res: Response;
  try {
    res = await fetch(`${base}/splid`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(proxy.key ? { 'X-Access-Key': proxy.key } : {}),
      },
      body: JSON.stringify({ fn, payload, installationId }),
    });
  } catch {
    throw new SplidSyncError('network');
  }
  if (res.status === 401) throw new SplidSyncError('proxy_key_invalid');
  if (res.status === 404 || res.status === 405) throw new SplidSyncError('proxy_outdated');
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new SplidSyncError('network');
  }
  // An older Worker without the /splid route responds with { error: 'missing_url' } on POST
  if (res.status === 400 && isRecord(data) && data.error === 'missing_url') {
    throw new SplidSyncError('proxy_outdated');
  }
  return { status: res.status, data };
}

async function splidCall(fn: 'joinGroupWithAnyCode' | 'findObjects', payload: Record<string, unknown>, proxy: Proxy): Promise<unknown> {
  const { status, data } = await rawSplidPost(fn, payload, proxy, currentInstallationId);
  const errText = isRecord(data) && typeof data.error === 'string' ? data.error : '';
  if (status === 400 || errText) {
    if (fn === 'joinGroupWithAnyCode') throw new SplidSyncError('invalid_code', errText || undefined);
    throw new SplidSyncError('unknown', errText || `HTTP ${status}`);
  }
  if (status < 200 || status >= 300) throw new SplidSyncError('network', `HTTP ${status}`);
  return data;
}

async function fetchAllClassObjects(className: 'GroupInfo' | 'Person' | 'Entry', groupId: string, proxy: Proxy): Promise<unknown[]> {
  const all: unknown[] = [];
  while (true) {
    const res = await splidCall(
      'findObjects',
      {
        className,
        minDate: { __type: 'Date', iso: '1969-12-31T00:00:00.000Z' },
        group: groupId,
        limit: PAGE_LIMIT,
        skip: all.length,
      },
      proxy,
    );
    if (!isRecord(res) || !isRecord(res.result) || !Array.isArray(res.result.results) || res.result.results.length > PAGE_LIMIT) {
      throw new SplidSyncError('incomplete');
    }
    const results = res.result.results;
    if (
      all.length + results.length > MAX_ROWS_PER_CLASS ||
      results.some((row) => !isRecord(row) || (className !== 'GroupInfo' && (typeof row.GlobalId !== 'string' || !row.GlobalId)))
    )
      throw new SplidSyncError('incomplete');
    all.push(...results);
    if (results.length < PAGE_LIMIT) return all;
  }
}

interface RawSplidObject {
  GlobalId?: string;
  updatedAt?: string;
  isDeleted?: boolean;
}

function dedupeLatest<T extends RawSplidObject>(rows: unknown[]): T[] {
  const map = new Map<string, T>();
  for (const row of rows) {
    if (!isRecord(row) || typeof row.GlobalId !== 'string' || !row.GlobalId) continue;
    const prev = map.get(row.GlobalId);
    const updated = typeof row.updatedAt === 'string' ? row.updatedAt : '';
    if (!prev || updated >= (prev.updatedAt ?? '')) map.set(row.GlobalId, row as T);
  }
  return [...map.values()].filter((item) => item.isDeleted !== true);
}

function isoToYmd(value: unknown): string | undefined {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  if (isRecord(value) && typeof value.iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.iso)) return value.iso.slice(0, 10);
  return undefined;
}

function equalShares(shareMap: Record<string, unknown>): string[] | null {
  const entries = Object.entries(shareMap).filter(([, share]) => typeof share === 'number' && Number.isFinite(share) && share > 0);
  if (!entries.length) return null;
  const expected = 1 / entries.length;
  for (const [, share] of entries) {
    if (Math.abs((share as number) - expected) > Number.EPSILON * 4) return null;
  }
  return entries.map(([id]) => id);
}

export interface SplidSyncResult {
  link: { inviteCode: string; groupId: string; groupName: string; lastSync: string };
  expenses: Expense[];
  skipped: number;
}

/** Pure parser converting raw Splid GroupInfo, Person & Entry objects into HomeWally Expense items. */
export function parseSplidGroupData(
  params: {
    inviteCode: string;
    groupId: string;
    groupInfos: unknown[];
    persons: unknown[];
    entries: unknown[];
  },
  members: readonly Member[],
  settlementLabel: string,
): SplidSyncResult {
  const info = params.groupInfos.find((row): row is Record<string, unknown> => isRecord(row));
  const groupName = (info && typeof info.name === 'string' && info.name.trim()) || `Splid ${formatSplidCode(params.inviteCode)}`;
  const defaultCurrency = (info && typeof info.defaultCurrencyCode === 'string' && info.defaultCurrencyCode.toUpperCase()) || 'EUR';

  const memberByName = new Map(members.map((m) => [m.name.trim().toLowerCase(), m]));
  const personList = dedupeLatest<RawSplidObject & { name?: unknown }>(params.persons);
  const personMap = new Map<string, FinancePerson>();
  for (const p of personList) {
    if (!p.GlobalId || typeof p.name !== 'string' || !p.name.trim()) continue;
    const trimmed = p.name.trim();
    const matched = memberByName.get(trimmed.toLowerCase());
    personMap.set(
      p.GlobalId,
      matched ? { id: matched.id, memberId: matched.id, name: matched.name } : { id: `splid:${p.GlobalId}`, name: trimmed },
    );
  }

  const entryList = dedupeLatest<
    RawSplidObject & {
      title?: unknown;
      primaryPayer?: unknown;
      secondaryPayers?: unknown;
      items?: unknown;
      isPayment?: unknown;
      currencyCode?: unknown;
      date?: unknown;
      createdGlobally?: unknown;
      createdAt?: unknown;
    }
  >(params.entries);

  const expenses: Expense[] = [];
  let skipped = 0;

  for (const entry of entryList) {
    const currency = typeof entry.currencyCode === 'string' && entry.currencyCode ? entry.currencyCode.toUpperCase() : defaultCurrency;
    if (currency !== 'EUR') {
      skipped++;
      continue;
    }
    if (isRecord(entry.secondaryPayers) && Object.keys(entry.secondaryPayers).length > 0) {
      skipped++;
      continue;
    }
    const payer = typeof entry.primaryPayer === 'string' ? personMap.get(entry.primaryPayer) : undefined;
    const items = Array.isArray(entry.items) ? entry.items.filter((item): item is Record<string, unknown> => isRecord(item)) : [];
    if (!payer || !items.length) {
      skipped++;
      continue;
    }

    let totalAmount = 0;
    let commonIds: string[] | null = null;
    let invalidItem = false;
    for (const item of items) {
      const amount = typeof item.AM === 'number' && Number.isFinite(item.AM) ? item.AM : 0;
      const shareMap = isRecord(item.P) && isRecord(item.P.P) ? item.P.P : null;
      const ids = shareMap ? equalShares(shareMap) : null;
      if (amount <= 0 || !ids) {
        invalidItem = true;
        break;
      }
      const sortedKey = [...ids].sort().join(',');
      if (commonIds === null) commonIds = ids;
      else if ([...commonIds].sort().join(',') !== sortedKey) {
        invalidItem = true;
        break;
      }
      totalAmount += amount;
    }
    const cents = Math.round(totalAmount * 100);
    const participants = (commonIds ?? []).map((id) => personMap.get(id)).filter((p): p is FinancePerson => !!p);
    const isPayment = entry.isPayment === true;
    const date = isoToYmd(entry.date) ?? isoToYmd(entry.createdGlobally) ?? isoToYmd(entry.createdAt);

    if (
      invalidItem ||
      cents <= 0 ||
      !date ||
      !participants.length ||
      participants.length !== (commonIds?.length ?? 0) ||
      (isPayment && (participants.length !== 1 || participants[0].id === payer.id))
    ) {
      skipped++;
      continue;
    }

    const title = (typeof entry.title === 'string' && entry.title.trim()) || (isPayment ? settlementLabel : 'Splid');
    expenses.push({
      id: `splid:${params.groupId}:${entry.GlobalId}`,
      group: groupName,
      title,
      date,
      cents,
      payer,
      participants,
      settlement: isPayment,
    });
  }

  return {
    link: {
      inviteCode: normalizeSplidCode(params.inviteCode),
      groupId: params.groupId,
      groupName,
      lastSync: new Date().toISOString(),
    },
    expenses,
    skipped,
  };
}

/** Fetches a Splid group live by invite code (directly on Android, via Cloudflare Worker on PWA). */
export async function syncSplidGroup(
  rawInviteCode: string,
  proxy: Proxy,
  members: readonly Member[],
  settlementLabel: string,
): Promise<SplidSyncResult> {
  const inviteCode = normalizeSplidCode(rawInviteCode);
  if (inviteCode.length < 6) throw new SplidSyncError('invalid_code');

  const joinRes = await splidCall('joinGroupWithAnyCode', { code: inviteCode }, proxy);
  const groupId =
    isRecord(joinRes) && isRecord(joinRes.result) && typeof joinRes.result.objectId === 'string' ? joinRes.result.objectId : '';
  if (!groupId) throw new SplidSyncError('invalid_code');

  const [groupInfos, persons, entries] = await Promise.all([
    fetchAllClassObjects('GroupInfo', groupId, proxy),
    fetchAllClassObjects('Person', groupId, proxy),
    fetchAllClassObjects('Entry', groupId, proxy),
  ]);

  return parseSplidGroupData({ inviteCode, groupId, groupInfos, persons, entries }, members, settlementLabel);
}

/** A refresh replaces just this external ledger. Invitation codes stay out of FinanceData and backups. */
export function mergeSplid(data: FinanceData, result: SplidSyncResult, icon: string, memberIds: string[]): FinanceData {
  const id = 'splid:' + result.link.groupId;
  const previous = data.groups?.find((g) => g.groupId === id);
  const group: ExpenseGroup = {
    id,
    groupId: id,
    name: previous?.name || result.link.groupName,
    icon,
    memberIds,
    splid: { lastSync: result.link.lastSync, skipped: result.skipped },
  };
  const entries = result.expenses.map((e) => ({ ...e, group: group.name, groupId: id }));
  return {
    ...data,
    groups: previous ? data.groups!.map((g) => (g.groupId === id ? group : g)) : [...(data.groups ?? []), group],
    expenses: [...data.expenses.filter((e) => e.groupId !== id), ...entries],
  };
}
