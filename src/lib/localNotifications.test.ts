import { describe, expect, it } from 'vitest';
import {
  buildCurrentLocalNotifications,
  localNotificationSettingsStore,
  defaultLocalNotificationSettings,
  planUpcomingLocalNotifications,
} from './localNotifications';
import { medsStore } from './meds';
import { miniAppsStore } from '../modules/miniAppsStore';
import { defaultWasteSettings } from './waste';
import { soundSettings } from './sounds';

describe('native Android local notification planner', () => {
  it('drops excluded and unassigned medications when the participant list changes', ({ onTestFinished }) => {
    const original = miniAppsStore.get(),
      meds = medsStore.get(),
      settings = localNotificationSettingsStore.get();
    onTestFinished(() => {
      miniAppsStore.set(original);
      medsStore.set(meds);
      localNotificationSettingsStore.set(settings);
    });
    localNotificationSettingsStore.set({ ...settings, enabled: true, meds: true });
    medsStore.set({
      ...meds,
      medications: ['a', 'b', undefined].map((memberId, i) => ({
        id: `med${i}`,
        name: `Test${i}`,
        memberId,
        active: true,
        createdAt: 1,
        dosage: '1',
        schedule: { kind: 'daily', slots: ['noon'] },
      })),
    });
    const names = () =>
      new Set(
        buildCurrentLocalNotifications(new Date(2026, 5, 10, 8))
          .map((x) => x.title)
          .filter((x) => x.includes('Test')),
      );
    expect(names().size).toBe(3);
    miniAppsStore.set({ ...original, builtInMembers: { meds: ['b'] } });
    expect([...names()]).toEqual(['💊 Test1']);
  });
  it('plans reminders, waste evening-before, daily meds and birthdays while respecting quiet hours', () => {
    const now = new Date(2026, 5, 10, 7, 0); // Wed 2026-06-10 07:00
    const settings = { ...defaultLocalNotificationSettings(), enabled: true };
    const sounds = { ...soundSettings.get(), quietEnabled: true, quietFrom: 22, quietTo: 7 };

    const items = planUpcomingLocalNotifications(
      {
        settings,
        sounds,
        reminders: [
          {
            id: 'r1',
            entityId: 'e1',
            title: 'TÜV Termin',
            dueDate: '2026-06-12',
            interval: '2y',
            leadDays: 14,
            active: true,
            createdAt: 1,
          },
        ],
        waste: {
          bins: [
            {
              id: 'b1',
              kind: 'paper',
              name: 'Papier',
              color: '#2563eb',
              active: true,
              schedule: { kind: 'dates', customDates: ['2026-06-11'] },
            },
          ],
          putOut: {},
        },
        wasteSettings: { ...defaultWasteSettings(), remindTime: '19:00' },
        meds: [
          {
            id: 'm1',
            name: 'Vitamin D',
            dosage: '1000 IE',
            active: true,
            schedule: { kind: 'daily', slots: ['morning', 'night'], times: { morning: '08:00', night: '23:00' } },
            createdAt: 1,
          },
        ],
        birthdays: [{ id: 'bd1', name: 'Oma Erna', month: 6, day: 11, createdAt: 1 }],
      },
      now,
      7,
    );

    // Night dose at 23:00 must be suppressed by quiet hours (22..7)
    expect(items.some((i) => new Date(i.triggerAtMs).getHours() === 23)).toBe(false);
    // Morning med at 08:00, waste evening-before on Jun 10 19:00, birthday on Jun 11 09:00, reminder on Jun 12 09:00
    expect(items.some((i) => i.title.includes('Vitamin D'))).toBe(true);
    expect(items.some((i) => i.title.includes('Papier'))).toBe(true);
    expect(items.some((i) => i.title.includes('Oma Erna'))).toBe(true);
    expect(items.some((i) => i.title.includes('TÜV Termin'))).toBe(true);
    // Chronologically sorted
    for (let i = 1; i < items.length; i++) {
      expect(items[i].triggerAtMs).toBeGreaterThanOrEqual(items[i - 1].triggerAtMs);
    }
  });

  it('returns empty list when Master-Toggle is disabled', () => {
    const items = planUpcomingLocalNotifications(
      {
        settings: defaultLocalNotificationSettings(),
        sounds: soundSettings.get(),
        reminders: [],
        waste: { bins: [], putOut: {} },
        wasteSettings: defaultWasteSettings(),
        meds: [],
        birthdays: [{ id: 'bd1', name: 'Max', month: 6, day: 11, createdAt: 1 }],
      },
      new Date(2026, 5, 10, 8, 0),
    );
    expect(items).toEqual([]);
  });

  it('respects waste remindEveningBefore=false, hides reminder notes, and schedules running timers', () => {
    const now = new Date(2026, 5, 10, 10, 0);
    const items = planUpcomingLocalNotifications(
      {
        settings: { ...defaultLocalNotificationSettings(), enabled: true },
        sounds: { ...soundSettings.get(), quietEnabled: false },
        reminders: [
          {
            id: 'r1',
            entityId: 'e1',
            title: 'Vertrag prüfen',
            dueDate: '2026-06-11',
            interval: '1y',
            leadDays: 14,
            notes: 'Geheime Vertragsnummer 999',
            active: true,
            createdAt: 1,
          },
        ],
        waste: {
          bins: [
            {
              id: 'b1',
              kind: 'paper',
              name: 'Papier',
              color: '#2563eb',
              active: true,
              schedule: { kind: 'dates', customDates: ['2026-06-11'] },
            },
          ],
          putOut: {},
        },
        wasteSettings: { ...defaultWasteSettings(), remindEveningBefore: false },
        meds: [],
        birthdays: [],
        timers: [
          {
            id: 'tm1',
            label: 'Nudeln',
            icon: '🍝',
            memberId: '',
            totalSec: 600,
            remainingSec: 600,
            endsAt: now.getTime() + 600_000,
            paused: false,
            started: true,
            done: false,
            pomodoro: false,
          },
        ],
      },
      now,
      7,
    );
    expect(items.some((i) => i.title.includes('Papier'))).toBe(false);
    const rem = items.find((i) => i.title.includes('Vertrag prüfen'));
    expect(rem).toBeDefined();
    expect(rem?.body).not.toContain('999');
    expect(items.some((i) => i.title.includes('Nudeln') && i.triggerAtMs === now.getTime() + 600_000)).toBe(true);
  });
});
