import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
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
  petTaskUrgency,
  petsSettingsStore,
  petsStore,
  prunePetsMember,
  removePet,
  speciesFields,
  undoPetCareLog,
} from './pets';

const TODAY = new Date(2026, 10, 23); // 2026-11-23

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  petsStore.restore({ pets: [], tasks: [], logs: [] });
  petsSettingsStore.restore({ showInCalendar: true });
});

describe('Pets Wapp library (src/lib/pets.ts)', () => {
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
    expect(events.every((e) => e.allDay && e.key.startsWith('pets:'))).toBe(true);
    expect(expandPetEvents(demo, { showInCalendar: false }, range)).toEqual([]);
  });
});
