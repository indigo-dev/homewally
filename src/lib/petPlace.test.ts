import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { createDomainStoreAdapters } from './familyDomainBridge';
import { petBowl, petDirt, petFoodDays, petHeads, petSupplyLow } from './petPlace';
import {
  changePetSupply,
  completePetCareTask,
  createPetWithTasks,
  logPetWalk,
  parsePetsState,
  petsSettingsStore,
  petsStore,
  removePet,
  trimPetLogs,
  undoPetCareLog,
  upsertPetSupply,
  type PetCareLog,
} from './pets';

const at = (h: number, m = 0, day = 23) => new Date(2026, 10, day, h, m);
const feed = { title: 'Füttern', interval: 'twiceDaily' as const, leadDays: 0, dueDate: '2026-11-23' };
const clean = { title: 'Käfig reinigen', interval: '2w' as const, leadDays: 2, dueDate: '2026-12-07' };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at(8));
  vi.stubGlobal('localStorage', fakeStorage());
  petsStore.restore({ pets: [], tasks: [], logs: [], supplies: [] });
  petsSettingsStore.restore({ showInCalendar: true });
  return () => vi.useRealTimers();
});

function balu(tasks = [feed]) {
  createPetWithTasks({ name: 'Balu', species: 'dog', color: '#b45309', walks: true }, tasks);
  return petsStore.get().pets[0].id;
}
const bowl = (id: string) => petBowl(petsStore.get(), id, 'feed', new Date());

describe('the bowl', () => {
  it('is empty in the morning, full after a meal and empty again in the evening', () => {
    const id = balu();
    const task = petsStore.get().tasks[0].id;
    expect(bowl(id)).toMatchObject({ tracked: true, full: false, slot: 'morning' });
    const log = completePetCareTask(task, new Date(), 'ben', undefined, 'morning')!;
    expect(bowl(id)).toMatchObject({ full: true, last: { id: log.id, memberId: 'ben' } });
    expect(completePetCareTask(task, new Date(), 'lea', undefined, 'morning')).toBeNull();
    vi.setSystemTime(at(18));
    expect(bowl(id)).toMatchObject({ full: false, slot: 'evening' });
  });

  it('stays full right after a late breakfast, so that nobody feeds twice around noon', () => {
    const id = balu();
    vi.setSystemTime(at(11, 50));
    completePetCareTask(petsStore.get().tasks[0].id, new Date(), 'ben', undefined, 'morning');
    vi.setSystemTime(at(12, 10));
    expect(bowl(id).full).toBe(true);
    vi.setSystemTime(at(17));
    expect(bowl(id).full).toBe(false);
  });

  it('is not there without a feeding task', () => {
    expect(bowl(balu([])).tracked).toBe(false);
  });
});

describe('walks', () => {
  it('counts every walk of the day, ignores a double tap and can be undone', () => {
    const id = balu([]);
    const first = logPetWalk(id, 'Gassi', 'ben', undefined, at(7))!;
    expect(logPetWalk(id, 'Gassi', 'lea', undefined, at(7, 3))).toBeNull();
    expect(logPetWalk(id, 'Gassi', 'lea', undefined, at(13))).not.toBeNull();
    const last = logPetWalk(id, 'Gassi', undefined, 'Oma', at(19))!;
    expect(last).toMatchObject({ sitterName: 'Oma', walk: true });
    expect(logPetWalk(id, 'Gassi', undefined, undefined, at(22))).toBeNull();
    expect(petsStore.get().logs).toHaveLength(3);
    expect(undoPetCareLog(last.id)).toBe(true);
    expect(parsePetsState(JSON.parse(JSON.stringify(petsStore.get()))).logs.map((l) => l.id)).toContain(first.id);
    expect(petsStore.get().logs).toHaveLength(2);
  });
});

describe('supplies', () => {
  const pack = { name: 'Trockenfutter', kind: 'bulk' as const, amount: 1000, pack: 5000, portion: 100 };

  it('takes a portion with a meal, gives it back and tells how long the food lasts', () => {
    const id = balu();
    const supply = upsertPetSupply({ petId: id, ...pack })!;
    expect(petFoodDays(petsStore.get(), id)).toBe(5);
    expect(petSupplyLow(petsStore.get(), supply)).toBe(true);
    const log = completePetCareTask(petsStore.get().tasks[0].id, new Date(), 'ben', undefined, 'morning')!;
    expect(petsStore.get().supplies[0].amount).toBe(900);
    expect(undoPetCareLog(log.id)).toBe(true);
    expect(petsStore.get().supplies[0].amount).toBe(1000);
  });

  it('never goes below zero and undo returns only what was really taken', () => {
    const id = balu();
    upsertPetSupply({ petId: id, ...pack, amount: 30 });
    const log = completePetCareTask(petsStore.get().tasks[0].id, new Date(), 'ben', undefined, 'morning')!;
    expect(petsStore.get().supplies[0].amount).toBe(0);
    undoPetCareLog(log.id);
    expect(petsStore.get().supplies[0].amount).toBe(30);
    const millet = upsertPetSupply({ petId: id, name: 'Hirse', kind: 'count', amount: 1, pack: 6 })!;
    expect(changePetSupply(millet.id, -1)).toBe(true);
    expect(changePetSupply(millet.id, -1)).toBe(false);
  });

  it('travels with the family sync and leaves together with the pet', () => {
    const id = balu();
    const supply = upsertPetSupply({ petId: id, ...pack })!;
    const adapter = createDomainStoreAdapters().pets;
    const remote = JSON.parse(JSON.stringify(adapter.read()));
    expect(remote['supply:' + supply.id]).toMatchObject({ amount: 1000 });
    remote['supply:' + supply.id].amount = 700;
    adapter.apply(remote, []);
    expect(petsStore.get().supplies[0].amount).toBe(700);
    removePet(id);
    expect(petsStore.get().supplies).toEqual([]);
  });

  it('reads data from before there were supplies', () => {
    expect(parsePetsState({ pets: [], tasks: [], logs: [] }).supplies).toEqual([]);
  });
});

describe('the cage', () => {
  it('gets dirtier day by day and clean at once', () => {
    createPetWithTasks({ name: 'Kiwi & Koko', species: 'bird', color: '#16a34a' }, [clean]);
    const id = petsStore.get().pets[0].id;
    const level = (day: number) => petDirt(petsStore.get(), id, new Date(2026, 10, day))!.level;
    expect(level(23)).toBe(0);
    expect(level(30)).toBeCloseTo(0.5);
    expect(level(50)).toBe(1);
    completePetCareTask(petsStore.get().tasks[0].id, new Date(2026, 10, 30), 'ben');
    expect(level(30)).toBeLessThan(0.05);
  });
  it('keeps the last cleaning although daily things fill the log', () => {
    const log = (n: number, taskId: string): PetCareLog => ({
      id: `l${n}`,
      taskId,
      petId: 'p',
      petName: 'Kiwi',
      species: 'bird',
      color: '#16a34a',
      title: taskId,
      date: '2026-11-23',
      completedAt: n,
    });
    const logs = [log(1, 'cage'), ...Array.from({ length: 400 }, (_, i) => log(i + 2, 'feed'))];
    const kept = trimPetLogs(logs);
    expect(kept).toHaveLength(300);
    expect(kept.some((l) => l.taskId === 'cage')).toBe(true);
  });
  it('draws a pair for a shared profile', () => {
    expect([petHeads('Balu'), petHeads('Kiwi & Koko'), petHeads('Tim und Struppi')]).toEqual([1, 2, 2]);
  });
});
