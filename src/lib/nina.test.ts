import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchNinaAlerts, normalizeNinaArs, parseNinaDashboardPayload } from './nina';

describe('BBK / NINA alerts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not interpret malformed responses as an all-clear', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({}))
        .mockResolvedValueOnce(Response.json([{ id: 'broken' }])),
    );
    await expect(fetchNinaAlerts('05315', 'de', true)).rejects.toThrow('Invalid NINA');
    await expect(fetchNinaAlerts('05315', 'de', true)).rejects.toThrow('Invalid NINA');
  });

  it('normalizes 5-to-12-digit AGS/ARS codes and rejects invalid inputs', () => {
    expect(normalizeNinaArs('05315')).toBe('053150000000');
    expect(normalizeNinaArs('11000 0000 000')).toBe('110000000000');
    expect(normalizeNinaArs('123')).toBeUndefined();
    expect(normalizeNinaArs('1234567890123')).toBeUndefined();
  });

  it('parses and sorts official BBK dashboard alerts by severity', () => {
    const payload = [
      {
        id: 'mow.2',
        i18nTitle: { de: 'Information Trinkwasser', en: 'Drinking water info' },
        payload: { data: { severity: 'Minor', provider: 'MOWAS' } },
      },
      {
        id: 'kat.1',
        i18nTitle: { de: 'Starkregenwarnung', en: 'Heavy rain warning' },
        payload: { data: { severity: 'Extreme', provider: 'KATWARN' } },
      },
    ];
    const de = parseNinaDashboardPayload(payload, 'de');
    expect(de.map((a) => [a.id, a.severity, a.title])).toEqual([
      ['kat.1', 'Extreme', 'Starkregenwarnung'],
      ['mow.2', 'Minor', 'Information Trinkwasser'],
    ]);
    const en = parseNinaDashboardPayload(payload, 'en');
    expect(en[0].title).toBe('Heavy rain warning');
  });

  it('fetches dashboard alerts from warnung.bund.de', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([{ id: 'n1', i18nTitle: { de: 'Sturmwarnung' }, payload: { data: { severity: 'Severe', provider: 'DWD' } } }]),
          {
            status: 200,
          },
        ),
      ),
    );
    const [list, widget] = await Promise.all([fetchNinaAlerts('05315', 'de', true), fetchNinaAlerts('05315', 'de', true)]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(widget).toEqual(list);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'n1', title: 'Sturmwarnung', severity: 'Severe', provider: 'DWD' });
  });
});
