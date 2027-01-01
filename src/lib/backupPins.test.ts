import { beforeEach, describe, expect, it } from 'vitest';
import { applyBackup, buildBackup, parseBackup, protectedEntries } from './backup';
import { cycleSettingsStore, cycleStore, defaultCycleSettings } from './cycle';
import { cyclePinStore, setPin } from './cyclePin';
import { configStore } from './config';
import { getCalendarProviders } from '../modules/calendarProviders';

const cfg = () => ({
  ...configStore.get(),
  members: ['mia', 'lena'].map((id) => ({ id, name: id, color: '#327ac7' })) as never,
});
const log = (memberId: string, date: string) => ({ memberId, date, flow: 'medium' as const });
const people = () => [...new Set(cycleStore.get().logs.map((l) => l.memberId))].sort();
const file = (opened?: ReadonlySet<string>) => parseBackup(JSON.parse(JSON.stringify(buildBackup(cfg(), opened))));

beforeEach(() => {
  cyclePinStore.set({});
  cycleSettingsStore.set(defaultCycleSettings());
  cycleStore.set({ logs: [log('mia', '2026-06-01'), log('lena', '2026-06-03')] });
});

describe('backup with protected cycle data', () => {
  it('leaves protected people out unless their PIN was entered, and never contains a PIN', () => {
    setPin('mia', '2580');
    expect(protectedEntries(cfg()).map((e) => e.member.id)).toEqual(['mia']);
    expect(buildBackup(cfg()).data.cycle.logs.map((l) => l.memberId)).toEqual(['lena']);
    expect(buildBackup(cfg(), new Set(['cycle:mia'])).data.cycle.logs).toHaveLength(2);
    expect(JSON.stringify(buildBackup(cfg(), new Set(['cycle:mia'])))).not.toContain(cyclePinStore.get().mia.hash);
  });

  it('keeps protected data on this device when the file does not know them', () => {
    setPin('mia', '2580');
    const without = file();
    cycleStore.set({ logs: [log('mia', '2026-07-01')] });
    applyBackup(without, () => {});
    expect(people()).toEqual(['lena', 'mia']);
    expect(cycleStore.get().logs.find((l) => l.memberId === 'mia')?.date).toBe('2026-07-01');
    expect(cyclePinStore.get().mia).toBeDefined();
  });

  it('replaces them when the file does contain them', () => {
    setPin('mia', '2580');
    const complete = file(new Set(['cycle:mia']));
    cycleStore.set({ logs: [log('mia', '2026-07-01')] });
    applyBackup(complete, () => {});
    expect(
      cycleStore
        .get()
        .logs.filter((l) => l.memberId === 'mia')
        .map((l) => l.date),
    ).toEqual(['2026-06-01']);
  });

  it('keeps protected people out of the shared calendar, whoever switches the reminder on', () => {
    configStore.set(cfg());
    const participants = () =>
      [
        ...(
          getCalendarProviders()
            .find((p) => p.moduleId === 'cycle')!
            .getSnapshot() as { participants: Set<string> }
        ).participants,
      ].sort();
    expect(participants()).toEqual(['lena', 'mia']);
    setPin('mia', '2580');
    expect(participants()).toEqual(['lena']);
  });
});
