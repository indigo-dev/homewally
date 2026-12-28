import { describe, expect, it } from 'vitest';
import { parseRainViewerPayload, radarTileUrl, roundRadarCoord } from './rainRadar';

describe('rainRadar helpers', () => {
  it('parses valid RainViewer payloads, caps past/nowcast frames and sets nowIndex to latest observed frame', () => {
    const past = Array.from({ length: 15 }, (_, i) => ({
      time: 1_700_000_000 + i * 600,
      path: `/v2/radar/${1_700_000_000 + i * 600}`,
    }));
    const nowcast = Array.from({ length: 8 }, (_, i) => ({
      time: 1_700_009_000 + i * 600,
      path: `/v2/radar/nowcast_${i}`,
    }));
    const parsed = parseRainViewerPayload({
      host: 'https://tilecache.rainviewer.com',
      generated: 1_700_008_400,
      radar: { past, nowcast },
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.frames).toHaveLength(18); // 12 past + 6 nowcast
    expect(parsed!.nowIndex).toBe(11);
    expect(parsed!.frames[11].kind).toBe('past');
    expect(parsed!.frames[12].kind).toBe('nowcast');
    expect(radarTileUrl(parsed!.host, parsed!.frames[11])).toBe(
      `https://tilecache.rainviewer.com${past[14].path}/256/{z}/{x}/{y}/2/1_1.png`,
    );
  });

  it('rejects malformed payloads and falls back safely on invalid host', () => {
    expect(parseRainViewerPayload(null)).toBeNull();
    expect(parseRainViewerPayload({ radar: { past: [], nowcast: [] } })).toBeNull();
    const withBadHost = parseRainViewerPayload({
      host: 'http://evil.example/bad',
      radar: {
        past: [
          { time: 1_700_000_000, path: '/v2/radar/1' },
          { time: -5, path: 'relative' },
        ],
      },
    });
    expect(withBadHost?.host).toBe('https://tilecache.rainviewer.com');
    expect(withBadHost?.frames).toHaveLength(1);
    expect(withBadHost?.nowIndex).toBe(0);
  });

  it('rounds coordinates to ~1 km precision', () => {
    expect(roundRadarCoord(52.52437)).toBe(52.52);
    expect(roundRadarCoord(13.41053)).toBe(13.41);
  });
});
