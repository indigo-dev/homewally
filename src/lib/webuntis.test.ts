import { describe, expect, it } from 'vitest';
import type { Paint } from './colors';
import { DEFAULT_PERIODS, DEFAULT_SCHOOL, newTimetable, subjectsFor } from './school';
import {
  buildWebUntisRpcUrl,
  formatUntisDate,
  formatUntisTime,
  mapWebUntisToTimetable,
  normalizeWebUntisServer,
  parseWebUntisSubstitutions,
  syncWebUntisChild,
  WebUntisError,
  webuntisStore,
  type WebUntisChildConfig,
  type WebUntisRawLesson,
  type WebUntisRpcTransport,
} from './webuntis';

describe('webuntis helpers', () => {
  it('normalizes server hosts and builds JSON-RPC URLs', () => {
    expect(normalizeWebUntisServer('hepta.webuntis.com')).toBe('https://hepta.webuntis.com');
    expect(normalizeWebUntisServer('https://neilo.webuntis.com/WebUntis/')).toBe('https://neilo.webuntis.com');
    expect(normalizeWebUntisServer('not-a-host')).toBeNull();

    expect(buildWebUntisRpcUrl('hepta.webuntis.com', 'Gymnasium Nord')).toBe(
      'https://hepta.webuntis.com/WebUntis/jsonrpc.do?school=Gymnasium%20Nord',
    );
    expect(buildWebUntisRpcUrl('hepta.webuntis.com', '')).toBeNull();
  });

  it('formats WebUntis dates and times', () => {
    expect(formatUntisDate(20260504)).toBe('2026-05-04');
    expect(formatUntisTime(800)).toBe('08:00');
    expect(formatUntisTime(1345)).toBe('13:45');
  });

  it('extracts cancelled and irregular substitutions sorted by date and start time', () => {
    const subjectMap = new Map<number, { name: string; longName: string }>([
      [1, { name: 'Ma', longName: 'Mathematik' }],
      [2, { name: 'En', longName: 'Englisch' }],
    ]);
    const lessons: WebUntisRawLesson[] = [
      {
        id: 10,
        date: 20260505,
        startTime: 950,
        endTime: 1035,
        su: [{ id: 2 }],
        ro: [{ name: 'R204' }],
        code: 'irregular',
        substText: 'Raumwechsel',
      },
      { id: 11, date: 20260504, startTime: 800, endTime: 845, su: [{ id: 1 }], code: 'cancelled', lstext: 'Lehrkraft krank' },
      { id: 12, date: 20260504, startTime: 850, endTime: 935, su: [{ id: 1 }] },
    ];

    const subs = parseWebUntisSubstitutions(lessons, subjectMap, 'kid-1');
    expect(subs).toHaveLength(2);
    expect(subs[0]).toMatchObject({
      memberId: 'kid-1',
      date: '2026-05-04',
      start: '08:00',
      end: '08:45',
      subject: 'Mathematik',
      status: 'cancelled',
      note: 'Lehrkraft krank',
    });
    expect(subs[1]).toMatchObject({
      date: '2026-05-05',
      start: '09:50',
      subject: 'Englisch',
      status: 'irregular',
      room: 'R204',
      note: 'Raumwechsel',
    });
  });

  it('maps regular Mon-Fri lessons onto the timetable grid and creates missing subjects', () => {
    const tt = { ...newTimetable('gymnasium'), periods: DEFAULT_PERIODS.map((p) => ({ ...p })) };
    const identityPaint = Object.assign((c: string | undefined) => c, { shade: (c: string) => c }) as Paint;
    const known = subjectsFor('gymnasium', DEFAULT_SCHOOL, identityPaint);
    const subjectMap = new Map<number, { name: string; longName: string }>([
      [1, { name: 'M', longName: 'Mathe' }],
      [99, { name: 'INF', longName: 'Robotik-AG' }],
    ]);
    const lessons: WebUntisRawLesson[] = [
      // Monday 2026-05-04 08:00 (period 0)
      { id: 1, date: 20260504, startTime: 800, endTime: 845, su: [{ id: 1 }] },
      // Monday 2026-05-04 08:50 (period 1) -> custom subject
      { id: 2, date: 20260504, startTime: 850, endTime: 935, su: [{ id: 99 }] },
      // Cancelled lesson must not overwrite regular grid
      { id: 3, date: 20260505, startTime: 800, endTime: 845, su: [{ id: 1 }], code: 'cancelled' },
    ];

    const plan = mapWebUntisToTimetable(lessons, subjectMap, tt, known);
    expect(plan.matchedLessons).toBe(2);
    expect(plan.cells[0][0]).toBe('ma');
    expect(plan.newSubjects).toHaveLength(1);
    expect(plan.newSubjects[0].name).toBe('Robotik-AG');
    expect(plan.cells[0][1]).toBe(plan.newSubjects[0].id);
    expect(plan.cells[1][0]).toBeNull();
  });

  it('syncs via JSON-RPC, persists substitutions locally, and always logs out', async () => {
    const calls: string[] = [];
    const cfg: WebUntisChildConfig = {
      memberId: 'kid-1',
      server: 'hepta.webuntis.com',
      school: 'DemoSchule',
      username: 'max',
      password: 'secret',
      updateTimetable: true,
    };
    webuntisStore.set({ enabled: true, accounts: [cfg], substitutions: [] });

    const rpc: WebUntisRpcTransport = async (_url, method, _params, cookie) => {
      calls.push(method);
      if (method === 'authenticate') return { sessionId: 'SESS123', personType: 5, personId: 42 };
      expect(cookie).toBe('JSESSIONID=SESS123');
      if (method === 'getSubjects') return [{ id: 1, name: 'DE', longName: 'Deutsch' }];
      if (method === 'getTimetable') {
        return [{ id: 7, date: 20260504, startTime: 800, endTime: 845, su: [{ id: 1 }], code: 'cancelled', substText: 'Entfall' }];
      }
      if (method === 'logout') return null;
      throw new Error(`Unexpected ${method}`);
    };

    const res = await syncWebUntisChild(cfg, { now: new Date(2026, 4, 4), rpc });
    expect(calls).toEqual(['authenticate', 'getSubjects', 'getTimetable', 'logout']);
    expect(res.substitutions).toHaveLength(1);
    expect(webuntisStore.get().substitutions).toHaveLength(1);
    expect(webuntisStore.get().accounts[0].lastSyncedAt).toBeTypeOf('number');
  });

  it('rejects incomplete config with invalid_config error', async () => {
    const cfg: WebUntisChildConfig = {
      memberId: 'kid-1',
      server: '',
      school: '',
      username: '',
      password: '',
      updateTimetable: false,
    };
    await expect(syncWebUntisChild(cfg)).rejects.toMatchObject({ code: 'invalid_config' } as Partial<WebUntisError>);
  });
});
