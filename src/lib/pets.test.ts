import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDomainStoreAdapters } from './familyDomainBridge';
import { fakeStorage } from '../test/fakeStorage';
import {
  canUndoPetCare,
  logPetWalk,
  mergePets,
  targetNames,
  upsertPetSupply,
  petOrder,
  petSlots,
  upsertPet,
  buildDemoPets,
  completePetCareTask,
  createPetWithTasks,
  expandPetEvents,
  findPetCareTaskByQuery,
  nextPetDueDate,
  parsePetsSettings,
  parsePetsState,
  PET_SPECIES,
  PET_SPECIES_PRESETS,
  petDaysUntil,
  petCareRows,
  petTaskUrgency,
  petsSettingsStore,
  petsStore,
  prunePetsMember,
  removePet,
  scopedPets,
  speciesFields,
  petMates,
  firstMateId,
  setPetHistory,
  undoPetCareLog,
  upsertPetCareTask,
} from './pets';

const TODAY = new Date(2026, 10, 23); // 2026-11-23

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  petsStore.restore({ pets: [], tasks: [], logs: [], supplies: [] });
  petsSettingsStore.restore({ showInCalendar: true });
});

describe('Pets Wapp library (src/lib/pets.ts)', () => {
  const cat = { name: 'Luna', species: 'cat' as const, color: '#8b5cf6', memberId: 'ben' };
  const food = { title: 'Abendfütterung', interval: 'daily' as const, leadDays: 0, dueDate: '2026-11-23' };

  it('does not partially create a pet when a selected suggestion is incomplete', () => {
    for (const bad of [{ dueDate: '' }, { dueDate: '2026-02-29' }, { title: ' ' }]) {
      expect(() => createPetWithTasks(cat, [food, { ...food, ...bad }])).toThrow();
      expect(petsStore.get()).toEqual({ pets: [], tasks: [], logs: [], supplies: [] });
    }
    createPetWithTasks(cat, []);
    expect(petsStore.get().pets).toHaveLength(1);
  });

  it('keeps daily tasks separate, rejects repeats across reload and restores only the unchanged latest completion', () => {
    createPetWithTasks(cat, [food, { ...food, title: 'Morgenfütterung' }]);
    const [evening, morning] = petsStore.get().tasks;
    const log = completePetCareTask(evening.id, TODAY)!;
    petsStore.restore(JSON.parse(JSON.stringify(petsStore.get())));
    expect(completePetCareTask(evening.id, TODAY)).toBeNull();
    expect(completePetCareTask(morning.id, TODAY)).not.toBeNull();
    expect(undoPetCareLog(log.id)).toBe(true);
    const first = completePetCareTask(evening.id, TODAY)!;
    const tomorrow = new Date(2026, 10, 24);
    expect(completePetCareTask(evening.id, tomorrow, undefined, evening)).toBeNull();
    const second = completePetCareTask(evening.id, tomorrow)!;
    expect(undoPetCareLog(first.id)).toBe(false);
    expect(petsStore.get().tasks[0].dueDate).toBe('2026-11-25');
    upsertPetCareTask({ ...petsStore.get().tasks[0], dueDate: '2026-11-27' });
    expect(undoPetCareLog(second.id)).toBe(false);
    expect(petsStore.get().tasks[0].dueDate).toBe('2026-11-27');
  });

  it('requires a unique pet and task, and respects inherited and explicit participants in calendar and care rows', () => {
    createPetWithTasks(cat, [food, { ...food, title: 'Krallen', memberId: 'mia' }]);
    createPetWithTasks({ ...cat, name: 'Bruno', memberId: 'mia' }, [food]);
    const state = petsStore.get();
    expect(findPetCareTaskByQuery(state, 'Abendfütterung')).toBeNull();
    expect(findPetCareTaskByQuery(state, 'Bruno Krallen')).toBeNull();
    expect(findPetCareTaskByQuery(state, 'Luna Abendfütterung')?.task).toBe(state.tasks[0]);
    const scoped = scopedPets(state, ['ben']);
    expect(findPetCareTaskByQuery(scoped, 'Bruno Abendfütterung')).toBeNull();
    expect(petCareRows(scoped, TODAY)).toMatchObject([{ ownerId: 'ben', task: { id: state.tasks[0].id } }]);
    const events = expandPetEvents(state, { showInCalendar: true }, { start: TODAY, end: new Date(2026, 10, 24) }, ['ben']);
    expect(events).toMatchObject([{ petTaskId: state.tasks[0].id, memberIds: ['ben'] }]);
  });

  it('provides species-specific fields and tailored care presets for every species', () => {
    for (const sp of PET_SPECIES) {
      expect(PET_SPECIES_PRESETS[sp].length).toBeGreaterThan(0);
    }
    expect(speciesFields('dog')).toMatchObject({ chip: true, insurance: true, vet: true, ring: false, tank: false });
    expect(speciesFields('bird')).toMatchObject({ ring: true, vet: true, chip: false });
    expect(speciesFields('fish')).toMatchObject({ tank: true, climate: true, vet: false });
    expect(PET_SPECIES_PRESETS.bird.some((p) => p.de.includes('Käfig'))).toBe(true);
    expect(PET_SPECIES_PRESETS.bird.some((p) => p.de.includes('Krallen'))).toBe(true);
    expect(PET_SPECIES_PRESETS.dog.some((p) => p.de.includes('Wurmkur'))).toBe(true);
    expect(PET_SPECIES_PRESETS.dog.some((p) => p.de.includes('Impfung'))).toBe(true);
  });

  it('parses states and settings defensively and drops orphan tasks', () => {
    const parsed = parsePetsState({
      pets: [
        { id: 'p1', name: 'Bello', species: 'dog', chipNumber: '276098106543210', color: '#b45309' },
        { id: '', name: 'Broken' },
      ],
      tasks: [
        { id: 't1', petId: 'p1', title: 'Wurmkur', dueDate: '2026-12-01', interval: '3m', leadDays: 7 },
        { id: 't-orphan', petId: 'missing', title: 'Orphan', dueDate: '2026-12-01', interval: '1m', leadDays: 3 },
      ],
      logs: [{ id: 'l1', taskId: 't1', petId: 'p1', petName: 'Bello', species: 'dog', title: 'Wurmkur', date: '2026-09-01' }],
    });
    expect(parsed.pets).toHaveLength(1);
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.logs).toHaveLength(1);
    expect(parsePetsSettings(null)).toEqual({ showInCalendar: true });
    expect(parsePetsSettings({ showInCalendar: false })).toEqual({ showInCalendar: false });
  });

  it('computes due countdowns, urgency, completion cycles, undo, and member pruning', () => {
    const pet = createPetWithTasks({ name: 'Kiwi', species: 'bird', color: '#16a34a', ringNumber: 'DE-AZ-1234', memberId: 'm1' }, [
      { title: 'Käfig gründlich reinigen', dueDate: '2026-11-23', interval: 'weekly', leadDays: 2, memberId: 'm1' },
      { title: 'Krallen kontrollieren', dueDate: '2026-12-10', interval: 'once', leadDays: 5, memberId: 'm2' },
    ]);
    const tasks = petsStore.get().tasks;
    expect(tasks).toHaveLength(2);
    expect(petDaysUntil(tasks[0].dueDate, TODAY)).toBe(0);
    expect(petTaskUrgency(tasks[0], TODAY)).toBe('due');
    expect(nextPetDueDate('weekly', TODAY)).toBe('2026-11-30');
    expect(nextPetDueDate('once', TODAY)).toBeNull();

    // Complete recurring task -> advances due date + writes log
    const log = completePetCareTask(tasks[0].id, TODAY, 'm1');
    expect(log).not.toBeNull();
    expect(petsStore.get().tasks.find((x) => x.id === tasks[0].id)?.dueDate).toBe('2026-11-30');
    expect(petsStore.get().logs).toHaveLength(1);

    // Undo restores previous dueDate and removes log
    undoPetCareLog(log!.id);
    expect(petsStore.get().tasks.find((x) => x.id === tasks[0].id)?.dueDate).toBe('2026-11-23');
    expect(petsStore.get().logs).toHaveLength(0);

    // Complete one-time task -> marks inactive
    const onceLog = completePetCareTask(tasks[1].id, TODAY, 'm2');
    expect(petsStore.get().tasks.find((x) => x.id === tasks[1].id)?.active).toBe(false);
    expect(completePetCareTask(tasks[1].id, new Date(2026, 10, 24))).toBeNull();
    undoPetCareLog(onceLog!.id);
    expect(petsStore.get().tasks.find((x) => x.id === tasks[1].id)?.active).toBe(true);

    // Voice query matching
    const found = findPetCareTaskByQuery(petsStore.get(), 'Kiwi Käfig reinigen');
    expect(found?.task.id).toBe(tasks[0].id);
    expect(found?.pet.id).toBe(pet.id);

    // Prune member clears memberId references without deleting pets/tasks
    prunePetsMember('m1');
    expect(petsStore.get().pets[0].memberId).toBeUndefined();
    expect(petsStore.get().tasks[0].memberId).toBeUndefined();

    // Remove pet cascades to its tasks
    removePet(pet.id);
    expect(petsStore.get().pets).toHaveLength(0);
    expect(petsStore.get().tasks).toHaveLength(0);
  });

  it('expands active pet care tasks into calendar events when showInCalendar is enabled', () => {
    const demo = buildDemoPets(['m1', 'm2'], 'de', TODAY);
    const range = { start: new Date(2026, 10, 1), end: new Date(2027, 0, 15) };
    const events = expandPetEvents(demo, { showInCalendar: true }, range);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.key.startsWith('pets:') && e.allDay === !e.title.includes('Tierarzt'))).toBe(true);
    expect(expandPetEvents(demo, { showInCalendar: false }, range)).toEqual([]);
  });

  it('requires an explicit actor and slot, undoes only the latest entry and stops after five days', () => {
    createPetWithTasks(cat, [{ ...food, interval: 'twiceDaily', endDate: '2026-11-27' }]);
    const id = petsStore.get().tasks[0].id;
    for (let i = 0; i < 5; i++) {
      const d = new Date(2026, 10, 23 + i);
      expect(completePetCareTask(id, d, 'ben')).toBeNull();
      expect(completePetCareTask(id, d, undefined, undefined, 'morning')).toBeNull();
      const m = completePetCareTask(id, d, 'ben', undefined, 'morning')!;
      expect(completePetCareTask(id, d, 'lea', undefined, 'morning')).toBeNull();
      const e = completePetCareTask(id, d, 'lea', undefined, 'evening')!;
      petsStore.restore(JSON.parse(JSON.stringify(petsStore.get())));
      expect(canUndoPetCare(petsStore.get(), m)).toBe(false);
      expect(undoPetCareLog(e.id)).toBe(true);
      expect(petsStore.get().logs[0].id).toBe(m.id);
      expect(petsStore.get().tasks[0]).toMatchObject({ active: true, dueDate: m.date });
      expect(completePetCareTask(id, d, 'lea', undefined, 'evening')?.slot).toBe('evening');
    }
    expect(petsStore.get().logs).toHaveLength(10);
    expect(petCareRows(petsStore.get(), new Date(2026, 10, 28))).toEqual([]);
    expect(completePetCareTask(id, new Date(2026, 10, 28), 'ben', undefined, 'morning')).toBeNull();
  });
  it('merges offline slots once, can undo the latest and flags conflicting bookings', () => {
    createPetWithTasks(cat, [{ ...food, interval: 'twiceDaily' }]);
    const initial = petsStore.get();
    const id = initial.tasks[0].id;
    const adapter = createDomainStoreAdapters().pets;
    const morning = completePetCareTask(id, TODAY, 'ben', undefined, 'morning')!;
    const remote = adapter.read();
    remote['log:' + morning.id].completedAt = 1;
    petsStore.restore(initial);
    const evening = completePetCareTask(id, TODAY, 'lea', undefined, 'evening')!;
    adapter.apply(remote, []);
    const merged = petsStore.get();
    expect(merged.tasks[0].dueDate).toBe('2026-11-24');
    expect(merged.logs).toHaveLength(2);
    const filtered = scopedPets(merged, ['ben']);
    expect(petSlots(filtered.logs, id, morning.date).evening).toMatchObject({ confirmedActor: false, memberId: undefined });
    expect(undoPetCareLog(evening.id)).toBe(true);
    expect(petsStore.get().tasks[0]).toMatchObject({ dueDate: morning.date, undoLogId: morning.id });
    petsStore.restore(initial);
    completePetCareTask(id, TODAY, 'lea', undefined, 'morning');
    adapter.apply(remote, []);
    expect(petSlots(petsStore.get().logs, id, morning.date).ambiguous).toBe(true);
    expect(completePetCareTask(id, TODAY, 'lea', undefined, 'evening')).toBeNull();
  });
  it('records a named sitter separately from the assignee and rejects empty or conflicting actors', () => {
    createPetWithTasks(cat, [{ ...food, interval: 'twiceDaily' }]);
    const task = petsStore.get().tasks[0];
    expect(completePetCareTask(task.id, TODAY, undefined, task, 'morning', '  ')).toBeNull();
    expect(completePetCareTask(task.id, TODAY, 'ben', task, 'morning', 'Sam')).toBeNull();
    completePetCareTask(task.id, TODAY, undefined, task, 'morning', ' Sam ');
    const [log] = parsePetsState(petsStore.get()).logs;
    expect(log).toMatchObject({ sitter: true, confirmedActor: true, sitterName: 'Sam' });
    expect(log.memberId).toBeUndefined();
  });
  it('keeps explicit sitter notes and dated weight history, without treating legacy records as verified', () => {
    const p = createPetWithTasks({ ...cat, weight: '5 kg', allergies: 'Fish', sitterNotes: 'No treats' }, [food]);
    upsertPet({ ...p, weight: '6 kg' });
    const log = completePetCareTask(petsStore.get().tasks[0].id, TODAY)!;
    const restored = parsePetsState(JSON.parse(JSON.stringify(petsStore.get())));
    expect(restored.pets[0].weightHistory?.map((x) => x.weight)).toEqual(['5 kg', '6 kg']);
    expect(restored.pets[0].sitterNotes).toBe('No treats');
    expect(log.memberId).toBeUndefined();
    expect(petSlots(restored.logs, log.taskId, log.date).ambiguous).toBe(true);
    expect(petOrder(parsePetsSettings({ featureOrder: ['profiles', 'care', 'profiles'] }))).toEqual(['profiles', 'care']);
  });
  it('allows twice-daily routines to be logged twice per day with real caregiver attribution', () => {
    const pet = createPetWithTasks({ name: 'Bello', species: 'dog', color: '#d97706', memberId: 'm1' }, [
      { title: 'Füttern', dueDate: '2026-11-23', interval: 'twiceDaily', leadDays: 0 },
    ]);
    const task = petsStore.get().tasks[0];
    const morning = completePetCareTask(task.id, TODAY, 'm2', undefined, 'morning');
    expect(morning?.memberId).toBe('m2');
    // Still due today after 1st feeding
    expect(petsStore.get().tasks[0].dueDate).toBe('2026-11-23');

    const evening = completePetCareTask(task.id, TODAY, 'm1', undefined, 'evening');
    expect(evening?.memberId).toBe('m1');
    // Advances to tomorrow after 2nd feeding
    expect(petsStore.get().tasks[0].dueDate).toBe('2026-11-24');

    // 3rd attempt same day is blocked
    expect(completePetCareTask(task.id, TODAY, 'm2')).toBeNull();
    expect(pet.id).toBeTruthy();
  });
});

describe('animals that live together', () => {
  const find = (id: string) => petsStore.get().pets.find((p) => p.id === id)!;

  it('reads a joined name as two, but not for dogs', () => {
    const names = (name: string, species: 'bird' | 'dog') => petMates({ id: 'p', name, species }).map((m) => m.name);
    expect(names('Kiwi', 'bird')).toEqual([]);
    expect(names('Kiwi & Koko', 'bird')).toEqual(['Kiwi', 'Koko']);
    expect(names('Kiwi, Koko und Pip', 'bird')).toEqual(['Kiwi', 'Koko', 'Pip']);
    expect(names('Tim und Struppi', 'dog')).toEqual([]);
  });

  it('keeps what was noted when one moves in and another one moves out', () => {
    const pet = createPetWithTasks({ name: 'Kiwi', species: 'bird', color: '#16a34a', ringNumber: 'A1', weight: '40 g' }, []);
    setPetHistory(pet.id, () => [{ id: 'h1', date: '2026-01-02', title: 'Kralle' }]);
    const first = { id: firstMateId(pet.id), name: 'Kiwi', ringNumber: 'A1', weight: '42 g' };
    upsertPet({
      id: pet.id,
      createdAt: pet.createdAt,
      name: '',
      species: 'bird',
      color: pet.color,
      mates: [first, { id: 'm2', name: 'Koko' }],
    });
    const pair = find(pet.id);
    expect(pair.name).toBe('Kiwi & Koko');
    expect(pair.weight).toBeUndefined();
    expect(pair.mates?.[0].weightHistory?.map((w) => w.weight)).toEqual(['40 g', '42 g']);
    expect(pair.history).toEqual([{ id: 'h1', date: '2026-01-02', title: 'Kralle', who: first.id }]);
    // survives being saved and read again
    expect(
      parsePetsState(JSON.parse(JSON.stringify(petsStore.get())))
        .pets.find((p) => p.id === pet.id)
        ?.mates?.map((m) => m.name),
    ).toEqual(['Kiwi', 'Koko']);

    upsertPet({ ...pair, name: '', mates: [pair.mates![1]] });
    const left = find(pet.id);
    expect(left.mates).toBeUndefined();
    expect(left.name).toBe('Koko');
    expect(left.ringNumber).toBeUndefined();
    expect(left.history).toEqual([{ id: 'h1', date: '2026-01-02', title: 'Kiwi: Kralle' }]);
  });
});

describe('one task for several animals', () => {
  const two = () => {
    const a = upsertPet({ name: 'Balu', species: 'dog', color: '#d97706', walks: true });
    const b = upsertPet({ name: 'Luna', species: 'dog', color: '#d97706', walks: true });
    const feed = upsertPetCareTask({
      petId: a.id,
      petIds: [a.id, b.id],
      title: 'Füttern',
      dueDate: '2026-11-23',
      interval: 'daily',
      leadDays: 0,
      active: true,
    });
    return { a, b, feed };
  };

  it('counts once for all, takes from every pack and gives it back', () => {
    const { a, b, feed } = two();
    for (const pet of [a, b]) upsertPetSupply({ petId: pet.id, name: 'Futter', kind: 'bulk', amount: 1000, pack: 1000, portion: 200 });
    const log = completePetCareTask(feed.id, TODAY, 'm1')!;
    expect(log.petName).toBe('Balu & Luna');
    expect(petsStore.get().supplies.map((x) => x.amount)).toEqual([800, 800]);
    expect(parsePetsState(JSON.parse(JSON.stringify(petsStore.get()))).logs[0]).toMatchObject({ petIds: [a.id, b.id] });
    expect(undoPetCareLog(log.id)).toBe(true);
    expect(petsStore.get().supplies.map((x) => x.amount)).toEqual([1000, 1000]);
  });

  it('keeps the task for whoever stays', () => {
    const { a, b, feed } = two();
    removePet(a.id);
    const task = petsStore.get().tasks.find((x) => x.id === feed.id)!;
    expect([task.petId, task.petIds]).toEqual([b.id, undefined]);
    removePet(b.id);
    expect(petsStore.get().tasks).toEqual([]);
  });

  it('notes one walk for everyone who goes along', () => {
    const { a, b } = two();
    const noon = new Date(2026, 10, 23, 12);
    expect(logPetWalk(a.id, 'Gassi', 'm1', undefined, noon)?.petName).toBe('Balu & Luna');
    expect(logPetWalk(b.id, 'Gassi', 'm1', undefined, new Date(noon.getTime() + 60_000))).toBeNull();
    upsertPet({ ...b, walksAlone: true });
    expect(logPetWalk(a.id, 'Gassi', 'm1', undefined, new Date(noon.getTime() + 3_600_000))?.petName).toBe('Balu');
  });

  it('lets two animals move in together without losing what belongs to each', () => {
    const kiwi = upsertPet({ name: 'Kiwi', species: 'bird', color: '#8b5cf6', ringNumber: 'A1', foodNotes: 'Hirse' });
    const koko = upsertPet({ name: 'Koko', species: 'bird', color: '#8b5cf6', ringNumber: 'B2', foodNotes: 'Körner' });
    setPetHistory(koko.id, () => [{ id: 'h', date: '2026-01-01', title: 'Flügel' }]);
    const task = (petId: string, title: string, interval: 'daily' | 'once') =>
      upsertPetCareTask({ petId, title, dueDate: '2026-11-23', interval, leadDays: 0, active: true });
    task(kiwi.id, 'Füttern', 'daily');
    task(koko.id, 'Füttern', 'daily');
    const vet = task(koko.id, 'Tierarzt', 'once');
    upsertPetSupply({ petId: koko.id, name: 'Cracker', kind: 'count', amount: 2, pack: 2 });
    const home = mergePets(kiwi.id, koko.id)!;
    const state = parsePetsState(JSON.parse(JSON.stringify(petsStore.get())));
    expect(state.pets).toHaveLength(1);
    expect(home.name).toBe('Kiwi & Koko');
    expect(petMates(state.pets[0]).map((m) => m.ringNumber)).toEqual(['A1', 'B2']);
    expect(state.pets[0].foodNotes).toBe('Hirse · Koko: Körner');
    expect(state.pets[0].history).toEqual([{ id: 'h', date: '2026-01-01', title: 'Flügel', who: firstMateId(koko.id) }]);
    expect(state.tasks.map((x) => x.title)).toEqual(['Füttern', 'Tierarzt']);
    expect(
      targetNames(
        state.tasks.find((x) => x.id === vet.id)!,
        state.pets,
      ),
    ).toBe('Koko');
    expect(state.supplies[0].petId).toBe(kiwi.id);
    expect(mergePets(kiwi.id, 'nobody')).toBeNull();
  });
});
