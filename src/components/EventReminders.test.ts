import { describe, expect, it } from 'vitest';
import type { CalEvent, Member } from '../types';
import { snoozeReminder, snoozes, eventKey } from '../lib/reminderSnooze';
import { concernsDevice, dueReminders } from './EventReminders';

const start = new Date(2027, 0, 20, 18);
const event = (over: Partial<CalEvent> = {}): CalEvent => ({
  key: 'own',
  title: 'Grillen',
  start,
  end: new Date(2027, 0, 20, 20),
  allDay: false,
  memberIds: ['lena'],
  ...over,
});
const members = ['lena', 'max'].map((id) => ({ id, name: id, color: '#000' })) as Member[];

describe('reminders of shared appointments', () => {
  it('reminds only of own and common events on a device with an owner', () => {
    expect(concernsDevice(event(), 'lena', members)).toBe(true);
    expect(concernsDevice(event(), 'max', members)).toBe(false);
    expect(concernsDevice(event(), null, members)).toBe(true);
    expect(concernsDevice(event({ memberIds: [] }), 'max', members)).toBe(true);
    expect(concernsDevice(event({ memberIds: ['lena', 'max'] }), 'max', members)).toBe(true);
  });
  it('does not ring again when a further copy arrives, but for a new time', () => {
    const joined = event({ key: 'shared:x', aliasKeys: ['shared:x', 'own'] });
    expect(dueReminders([joined], start, 10, new Set())).toHaveLength(1);
    expect(dueReminders([joined], start, 10, new Set(['own']))).toEqual([]);
    expect(dueReminders([event({ key: 'shared:y', aliasKeys: ['shared:y'] })], start, 10, new Set(['own']))).toHaveLength(1);
  });
  it('keeps a snooze when a further copy arrives', () => {
    const now = Date.now();
    snoozeReminder(eventKey(event()), now);
    const joined = event({ key: 'shared:x', aliasKeys: ['shared:x', 'own'] });
    const seen = new Set(['own']);
    expect(dueReminders([joined], start, 10, seen, snoozes.get(), now)).toEqual([]);
    expect(dueReminders([joined], start, 10, seen, snoozes.get(), now + 16 * 60_000)).toHaveLength(1);
  });
});
