import { firstOpenSettlement, parseFinance } from './finance';
import { mergeSplid } from './splid';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '../types';
import { formatSplidCode, normalizeSplidCode, parseSplidGroupData, SplidSyncError, syncSplidGroup } from './splid';

const members: Member[] = [
  { id: 'm1', name: 'Anna', color: '#3b82f6', avatar: { type: 'initials' } },
  { id: 'm2', name: 'Max', color: '#10b981', avatar: { type: 'initials' } },
];

describe('Splid client (PWA via Cloudflare Worker)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('normalizes and formats 9-character invite codes', () => {
    expect(normalizeSplidCode(' pwj e2b-p7a ')).toBe('PWJE2BP7A');
    expect(formatSplidCode('pwje2bp7a')).toBe('PWJ E2B P7A');
  });

  it('parses EUR expenses and payments, matches HomeWally members, deduplicates and skips unsupported items', () => {
    const parsed = parseSplidGroupData(
      {
        inviteCode: 'pwj e2b p7a',
        groupId: 'grp1',
        groupInfos: [{ GlobalId: 'gi1', name: 'Urlaub 2026', defaultCurrencyCode: 'EUR' }],
        persons: [
          { GlobalId: 'p1', name: 'Anna', updatedAt: '2026-12-01T10:00:00.000Z', isDeleted: false },
          { GlobalId: 'p2', name: 'Tom', updatedAt: '2026-12-01T10:00:00.000Z', isDeleted: false },
          { GlobalId: 'p3', name: 'Deleted', updatedAt: '2026-12-01T10:00:00.000Z', isDeleted: true },
        ],
        entries: [
          // Duplicate older copy of e1 — should be replaced by newer one
          {
            GlobalId: 'e1',
            title: 'Old title',
            primaryPayer: 'p1',
            isPayment: false,
            isDeleted: false,
            currencyCode: 'EUR',
            date: { __type: 'Date', iso: '2026-12-04T00:00:00.000Z' },
            updatedAt: '2026-12-04T10:00:00.000Z',
            items: [{ AM: 10, P: { P: { p1: 0.5, p2: 0.5 }, PT: 0 } }],
          },
          {
            GlobalId: 'e1',
            title: 'Pizza',
            primaryPayer: 'p1',
            isPayment: false,
            isDeleted: false,
            currencyCode: 'EUR',
            date: { __type: 'Date', iso: '2026-12-04T00:00:00.000Z' },
            updatedAt: '2026-12-04T12:00:00.000Z',
            items: [{ AM: 24.5, P: { P: { p1: 0.5, p2: 0.5 }, PT: 0 } }],
          },
          // Payment / settlement
          {
            GlobalId: 'e2',
            primaryPayer: 'p2',
            isPayment: true,
            isDeleted: false,
            currencyCode: 'EUR',
            createdGlobally: { __type: 'Date', iso: '2026-12-05T08:00:00.000Z' },
            updatedAt: '2026-12-05T08:00:00.000Z',
            items: [{ AM: 12.25, P: { P: { p1: 1 }, PT: 0 } }],
          },
          // Unsupported currency -> skipped
          {
            GlobalId: 'e3',
            title: 'USD Taxi',
            primaryPayer: 'p1',
            isPayment: false,
            isDeleted: false,
            currencyCode: 'USD',
            createdAt: '2026-12-05T08:00:00.000Z',
            updatedAt: '2026-12-05T08:00:00.000Z',
            items: [{ AM: 15, P: { P: { p1: 0.5, p2: 0.5 }, PT: 0 } }],
          },
          // Unequal split -> skipped
          {
            GlobalId: 'e4',
            title: 'Unequal',
            primaryPayer: 'p1',
            isPayment: false,
            isDeleted: false,
            currencyCode: 'EUR',
            createdAt: '2026-12-05T08:00:00.000Z',
            updatedAt: '2026-12-05T08:00:00.000Z',
            items: [{ AM: 30, P: { P: { p1: 0.51, p2: 0.49 }, PT: 0 } }],
          },
        ],
      },
      members,
      'Ausgleich',
    );

    expect(parsed.link).toMatchObject({ inviteCode: 'PWJE2BP7A', groupId: 'grp1', groupName: 'Urlaub 2026' });
    expect(parsed.skipped).toBe(2);
    expect(parsed.expenses).toEqual([
      {
        id: 'splid:grp1:e1',
        group: 'Urlaub 2026',
        title: 'Pizza',
        date: '2026-12-04',
        cents: 2450,
        payer: { id: 'm1', memberId: 'm1', name: 'Anna' },
        participants: [
          { id: 'm1', memberId: 'm1', name: 'Anna' },
          { id: 'splid:p2', name: 'Tom' },
        ],
        settlement: false,
      },
      {
        id: 'splid:grp1:e2',
        group: 'Urlaub 2026',
        title: 'Ausgleich',
        date: '2026-12-05',
        cents: 1225,
        payer: { id: 'splid:p2', name: 'Tom' },
        participants: [{ id: 'm1', memberId: 'm1', name: 'Anna' }],
        settlement: true,
      },
    ]);
  });

  it('requires a configured Cloudflare Worker URL in PWA mode and forwards requests to /splid', async () => {
    await expect(syncSplidGroup('PWJ E2B P7A', { url: '', key: '' }, members, 'Ausgleich')).rejects.toMatchObject({
      code: 'proxy_missing',
    });

    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (body.fn === 'joinGroupWithAnyCode') {
        return new Response(JSON.stringify({ result: { objectId: 'g1', shortCode: 'PWJE2BP7A' } }));
      }
      if (body.payload?.className === 'GroupInfo') {
        return new Response(JSON.stringify({ result: { results: [{ GlobalId: 'i1', name: 'Trip', defaultCurrencyCode: 'EUR' }] } }));
      }
      if (body.payload?.className === 'Person') {
        return new Response(JSON.stringify({ result: { results: [{ GlobalId: 'p1', name: 'Anna', isDeleted: false }] } }));
      }
      return new Response(JSON.stringify({ result: { results: [] } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await syncSplidGroup('PWJ E2B P7A', { url: 'https://proxy.example/', key: 'k1' }, members, 'Ausgleich');
    expect(res.link.groupName).toBe('Trip');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://proxy.example/splid',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-Access-Key': 'k1' }),
      }),
    );
  });

  it.each(['complete', 'invalid', 'oversized'] as const)('checks paginated results before accepting a %s sync', async (scenario) => {
    const row = { GlobalId: 'p1', name: 'Anna' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init: RequestInit) => {
        const { fn, payload } = JSON.parse(String(init.body));
        if (fn === 'joinGroupWithAnyCode') return Response.json({ result: { objectId: 'group' } });
        if (payload.className === 'Person') return Response.json({ result: { results: [row] } });
        if (payload.className === 'GroupInfo') return Response.json({ result: { results: [] } });
        if (scenario === 'invalid' && payload.skip > 0) return Response.json({ result: {} });
        const length = scenario === 'complete' ? Math.min(100, 2001 - payload.skip) : 100;
        const results = Array.from({ length }, (_, i) => ({
          GlobalId: String(payload.skip + i),
          primaryPayer: 'p1',
          date: '2026-12-06',
          items: [{ AM: 1, P: { P: { p1: 1 } } }],
        }));
        return Response.json({ result: { results } });
      }),
    );
    const sync = syncSplidGroup('EXAMPLE', { url: 'https://proxy.example', key: '' }, members, 'Ausgleich');
    if (scenario === 'complete') expect((await sync).expenses).toHaveLength(2001);
    else await expect(sync).rejects.toMatchObject({ code: 'incomplete' });
  });

  it('detects outdated workers that do not support /splid yet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'missing_url' }), { status: 400 })),
    );
    await expect(syncSplidGroup('PWJ E2B P7A', { url: 'https://proxy.example', key: '' }, members, 'Ausgleich')).rejects.toBeInstanceOf(
      SplidSyncError,
    );
    await expect(syncSplidGroup('PWJ E2B P7A', { url: 'https://proxy.example', key: '' }, members, 'Ausgleich')).rejects.toMatchObject({
      code: 'proxy_outdated',
    });
  });
});

it('refreshes only the connected group and suppresses incomplete settlement suggestions', () => {
  const person = { id: 'a', name: 'A' },
    other = { id: 'b', name: 'B' };
  const expense = {
    id: 'splid:remote:1',
    date: '2026-12-01',
    group: 'Trip',
    title: 'Lunch',
    payer: person,
    participants: [other],
    cents: 1050,
  };
  const result = {
    link: { groupId: 'remote', groupName: 'Trip', inviteCode: 'EXAMPLE12', lastSync: '2026-12-01T10:00:00Z' },
    skipped: 1,
    expenses: [expense],
  };
  const local = { ...expense, id: 'local1', groupId: 'local', participants: [person] };
  const data = parseFinance({ expenses: [local], groups: [{ id: 'local', groupId: 'local', name: 'Trip', icon: 'A', memberIds: [] }] });
  const synced = parseFinance(mergeSplid(data, result, 'B', []));
  expect(synced.groups).toHaveLength(2);
  expect(JSON.stringify(synced)).not.toContain(result.link.inviteCode);
  expect(firstOpenSettlement(synced.expenses, synced.groups)).toBeUndefined();
  const next = mergeSplid(synced, { ...result, skipped: 0, expenses: [{ ...expense, cents: 1500 }] }, 'B', []);
  expect(next.expenses.map((e) => e.cents)).toEqual([1050, 1500]);
  expect(firstOpenSettlement(next.expenses, next.groups)?.cents).toBe(1500);
  expect(mergeSplid(next, { ...result, expenses: [] }, 'B', []).expenses).toEqual(data.expenses);
});
it('stops at access denial', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ error: 'access denied' }, { status: 403 }));
  vi.stubGlobal('fetch', fetch);
  try {
    await expect(syncSplidGroup('EXAMPLE12', { url: 'https://proxy.example', key: '' }, members, 'Payment')).rejects.toBeInstanceOf(
      SplidSyncError,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
