import { describe, expect, it, vi } from 'vitest';
import type { CalEvent } from '../types';
import { DEFAULT_SOUND_SETTINGS, isQuietTime, parseSoundSettings } from './sounds';
import { haptic } from './haptics';
import { dueReminders } from '../components/EventReminders';
import { clearSnoozes, eventKey, snoozeReminder, snoozes, snoozeStatus } from './reminderSnooze';

describe('soundSettings & quiet hours', () => {
  it('normalises invalid stored values to safe defaults', () => {
    expect(parseSoundSettings(undefined)).toEqual(DEFAULT_SOUND_SETTINGS);
    const parsed = parseSoundSettings({ volume: 99, reminderMinutes: 7, quietFrom: 25, reminderSpeak: true });
    expect(parsed.volume).toBe(DEFAULT_SOUND_SETTINGS.volume);
    expect(parsed.reminderMinutes).toBe(DEFAULT_SOUND_SETTINGS.reminderMinutes);
    expect(parsed.quietFrom).toBe(DEFAULT_SOUND_SETTINGS.quietFrom);
    expect(parsed.reminderSpeak).toBe(true);
  });

  it('handles overnight and daytime quiet hours accurately', () => {
    const overnight = { quietEnabled: true, quietFrom: 21, quietTo: 7 };
    expect(isQuietTime(overnight, new Date(2026, 10, 28, 22, 0))).toBe(true);
    expect(isQuietTime(overnight, new Date(2026, 10, 28, 6, 59))).toBe(true);
    expect(isQuietTime(overnight, new Date(2026, 10, 28, 7, 0))).toBe(false);
    expect(isQuietTime(overnight, new Date(2026, 10, 28, 15, 0))).toBe(false);

    const daytime = { quietEnabled: true, quietFrom: 13, quietTo: 15 };
    expect(isQuietTime(daytime, new Date(2026, 10, 28, 14, 0))).toBe(true);
    expect(isQuietTime(daytime, new Date(2026, 10, 28, 15, 0))).toBe(false);

    expect(isQuietTime({ quietEnabled: false, quietFrom: 21, quietTo: 7 }, new Date(2026, 10, 28, 23, 0))).toBe(false);
  });
});

describe('dueReminders', () => {
  const mk = (key: string, start: Date, allDay = false): CalEvent => ({
    key,
    title: key,
    start,
    end: new Date(start.getTime() + 3600_000),
    allDay,
    memberIds: ['m1'],
  });

  it('triggers only for unseen timed events inside the lead window', () => {
    const now = new Date(2026, 10, 28, 14, 45);
    const events: CalEvent[] = [
      mk('allday', new Date(2026, 10, 28, 0, 0), true),
      mk('past', new Date(2026, 10, 28, 14, 30)),
      mk('now', new Date(2026, 10, 28, 14, 45)),
      mk('soon', new Date(2026, 10, 28, 15, 0)),
      mk('seen', new Date(2026, 10, 28, 14, 55)),
      mk('later', new Date(2026, 10, 28, 15, 30)),
    ];

    const due = dueReminders(events, now, 15, new Set(['seen']));
    expect(due.map((e) => e.key)).toEqual(['now', 'soon']);
  });

  it('repeats only the selected occurrence exactly 15 minutes after the tap, even past midnight and after reload', () => {
    vi.useFakeTimers();
    try {
      const tap = new Date(2026, 10, 28, 23, 58, 37);
      vi.setSystemTime(tap);
      snoozes.restore({});
      const event = mk('one', tap);
      const other = mk('two', tap);
      const seen = new Set([event.key, other.key]);
      const key = eventKey(event);
      snoozeReminder(key);
      snoozes.reload();
      expect(dueReminders([event, other], tap, 15, new Set(), snoozes.get())).toEqual([other]);
      const due = new Date(tap.getTime() + 900_000);
      expect(dueReminders([event], new Date(due.getTime() - 1), 15, seen, snoozes.get())).toEqual([]);
      expect(dueReminders([event, other], due, 15, seen, snoozes.get())).toEqual([event]);
      expect(dueReminders([mk('one', new Date(2026, 10, 29, 11))], due, 15, seen, snoozes.get())).toEqual([]);
      clearSnoozes([key]);
      expect(dueReminders([event], due, 15, seen, snoozes.get())).toEqual([]);
    } finally {
      snoozes.restore({});
      vi.useRealTimers();
    }
  });

  it('keeps independent deadlines, supports another snooze, and ignores stale or malformed entries', () => {
    const now = Date.now();
    const key = 'deadline:car:2026-11-28';
    const other = 'deadline:home:2026-11-28';
    snoozes.restore({ [key]: 'invalid', [other]: now - 86_400_000 });
    expect(snoozes.get()).toEqual({});
    snoozeReminder(key, now);
    snoozeReminder(other, now + 30_000);
    expect(snoozeStatus(snoozes.get(), key, now + 900_000)).toBe('due');
    expect(snoozeStatus(snoozes.get(), other, now + 900_000)).toBe('waiting');
    snoozeReminder(key, now + 900_000);
    clearSnoozes([other]);
    expect(snoozeStatus(snoozes.get(), key, now + 900_001)).toBe('waiting');
    expect(snoozeStatus(snoozes.get(), key, now + 1800_000)).toBe('due');
    expect(snoozeStatus(snoozes.get(), key, now + 86_400_000)).toBeUndefined();
    snoozes.restore({});
  });
});

describe('haptic helper', () => {
  it('calls navigator.vibrate safely and returns false when unsupported', () => {
    const orig = navigator.vibrate;
    const spy = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: spy, configurable: true });
    try {
      expect(haptic('hit')).toBe(true);
      expect(spy).toHaveBeenCalledWith(18);
      Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
      expect(haptic('tap')).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'vibrate', { value: orig, configurable: true });
    }
  });
});
