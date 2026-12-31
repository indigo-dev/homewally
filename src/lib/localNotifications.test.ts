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

  it('nudges for training on fixed days and only at the next certain day otherwise', () => {
    const plan = { title: 'Rücken', category: 'mobility' as const, weekday: 3, durationMin: 10, active: true, remindAt: '18:00' };
    const base = {
      sounds: { ...soundSettings.get(), quietEnabled: false },
      reminders: [],
      waste: { bins: [], putOut: {} },
      wasteSettings: defaultWasteSettings(),
      meds: [],
      birthdays: [],
      training: {
        state: {
          plan: [
            { ...plan, id: 'fixed', weekdays: [3, 5] },
            { ...plan, id: 'any', title: 'Egal', perWeek: 2 },
          ],
          logs: [],
        },
        settings: { showInCalendar: true },
      },
    };
    const settings = { ...defaultLocalNotificationSettings(), enabled: true };
    const list = planUpcomingLocalNotifications({ ...base, settings }, new Date(2026, 5, 10, 8), 6);
    expect(list.map((i) => [i.title, new Date(i.triggerAtMs).getDate()])).toEqual([
      ['Rücken', 10],
      ['Egal', 10],
      ['Rücken', 12],
    ]);
    expect(planUpcomingLocalNotifications({ ...base, settings: { ...settings, training: false } }, new Date(2026, 5, 10, 8))).toEqual([]);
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

  it('schedules reminder leadDays at configured nudgeHour and respects deferUntil', () => {
    const now = new Date(2026, 5, 10, 8, 0); // 2026-06-10 08:00
    const items = planUpcomingLocalNotifications(
      {
        settings: { ...defaultLocalNotificationSettings(), enabled: true },
        sounds: { ...soundSettings.get(), quietEnabled: false },
        reminders: [
          {
            id: 'r-lead',
            entityId: 'e1',
            title: 'Pass verlängern',
            dueDate: '2026-06-26', // lead 14d -> 2026-06-12 (within 7d horizon!)
            interval: '10y',
            leadDays: 14,
            active: true,
            createdAt: 1,
          },
          {
            id: 'r-def',
            entityId: 'e1',
            title: 'Vertagt',
            dueDate: '2026-06-12',
            interval: '1y',
            leadDays: 14,
            deferUntil: '2026-06-15',
            active: true,
            createdAt: 1,
          },
        ],
        remindersSettings: { nudgesEnabled: true, nudgeHour: 11 },
        waste: { bins: [], putOut: {} },
        wasteSettings: { ...defaultWasteSettings(), remindEveningBefore: false },
        meds: [],
        birthdays: [],
      },
      now,
      7,
    );
    const leadNotif = items.find((i) => i.title.includes('Pass verlängern'));
    expect(leadNotif).toBeDefined();
    expect(new Date(leadNotif!.triggerAtMs).getDate()).toBe(12);
    expect(new Date(leadNotif!.triggerAtMs).getHours()).toBe(11);
    // Postponed past its deadline: silent until the chosen day, then it speaks up again.
    expect(items.filter((i) => i.title.includes('Vertagt')).map((i) => new Date(i.triggerAtMs).getDate())).toEqual([15]);
  });

  it('schedules birthday heads-up reminders based on configured leadDays', () => {
    const now = new Date(2026, 5, 10, 8, 0); // 2026-06-10
    const items = planUpcomingLocalNotifications(
      {
        settings: { ...defaultLocalNotificationSettings(), enabled: true },
        sounds: { ...soundSettings.get(), quietEnabled: false },
        reminders: [],
        waste: { bins: [], putOut: {} },
        wasteSettings: { ...defaultWasteSettings(), remindEveningBefore: false },
        meds: [],
        birthdays: [{ id: 'b-lead', name: 'Oma', month: 6, day: 20, kind: 'anniversary', createdAt: 1 }],
        birthdaysLeadDays: 7, // 2026-06-13 09:00
      },
      now,
      7,
    );
    const lead = items.find((i) => i.title.includes('Oma'));
    expect(lead).toBeDefined();
    expect(lead?.title).toContain('💍');
    expect(new Date(lead!.triggerAtMs).getDate()).toBe(13);
  });
});
