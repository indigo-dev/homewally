import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDomainSyncCoordinator } from '../backends/firebase/domain-bridge.mjs';
import { planDomainChange } from '../backends/firebase/domain-sync.mjs';
import { birthdays } from '../src/lib/birthdays';
import { configStore, defaultConfig } from '../src/lib/config';
import { createDomainStoreAdapters } from '../src/lib/familyDomainBridge';
import { localEvents } from '../src/lib/localEvents';
import { defaultMealsState, mealsStore } from '../src/lib/meals';
import { schoolExtrasStore } from '../src/lib/schoolExtras';
import { todos } from '../src/lib/todos';

const emptySchoolExtras = () => ({
  supplies: [],
  exams: [],
  homework: [],
  teachers: [],
  grades: [],
  reportCards: [],
  packHints: {},
});

function makeMockFirestore() {
  const rowsByDomain = {
    members: {},
    todos: {},
    localEvents: {},
    meals: {},
    birthdays: {},
    school: {},
  };
  const cursors = {};
  const watchers = new Map();
  let enabledDomains = ['shopping', 'members', 'todos', 'localEvents', 'meals', 'birthdays', 'school'];
  let offline = false;

  const notify = (domain) => {
    watchers.get(domain)?.forEach((fn) => fn());
  };

  function makeDevice(uid, role) {
    return {
      uid,
      projectId: 'family-live-test',
      epoch: 1,
      isCurrent: () => true,
      async domainSnapshot(domain) {
        if (offline) throw Error('offline');
        if (!enabledDomains.includes(domain)) return { disabled: true, role };
        return {
          role,
          rows: structuredClone(rowsByDomain[domain]),
          cursor: cursors[uid] ? structuredClone(cursors[uid]) : undefined,
          disabled: false,
          revoked: false,
        };
      },
      async applyDomain(domain, action) {
        if (offline) throw Error('offline');
        const old = rowsByDomain[domain][action.recordId];
        const change = planDomainChange(old, action);
        if (change.status !== 'write') return change;
        const revision = (old?.revision ?? 0) + 1;
        rowsByDomain[domain][action.recordId] = {
          revision,
          generation: old?.state === 'active' ? old.generation : action.id,
          state: change.state,
          ...(change.state === 'active' ? { payload: structuredClone(change.payload) } : {}),
        };
        cursors[uid] = { seq: action.seq, actionId: action.id, domain, recordId: action.recordId, revision };
        notify(domain);
        return { status: 'confirmed', revision };
      },
      watchDomain(domain, next) {
        if (!watchers.has(domain)) watchers.set(domain, new Set());
        watchers.get(domain).add(next);
        return () => {
          watchers.get(domain)?.delete(next);
        };
      },
    };
  }

  return {
    rowsByDomain,
    makeDevice,
    setOffline: (v) => {
      offline = v;
    },
    setEnabledDomains: (next) => {
      enabledDomains = next;
    },
  };
}

describe('Live multi-domain sync bridge (all 6 extended family domains)', () => {
  beforeEach(() => {
    localStorage.clear();
    configStore.restore(defaultConfig());
    todos.restore([]);
    localEvents.restore([]);
    mealsStore.restore(defaultMealsState());
    birthdays.restore([]);
    schoolExtrasStore.restore(emptySchoolExtras());
  });

  it('syncs all 6 extended domains cleanly while keeping photos, pinboard coords, grades, and demo items strictly local', async () => {
    const cloud = makeMockFirestore();
    const storage = new IDBFactory();

    configStore.set((cur) => ({
      ...cur,
      members: [
        { id: 'm-anna', name: 'Anna', color: '#e11d48', avatar: { type: 'image', dataUrl: 'data:image/jpeg;base64,SECRET_PHOTO' } },
        { id: 'demo-member', name: 'Demo', color: '#3b82f6', avatar: { type: 'initials' }, demo: true },
      ],
      school: { colors: { math: '#2563eb' }, custom: [{ id: 'robotik', name: 'Robotik', short: 'Rob', color: '#7c3aed' }] },
    }));
    todos.set([
      { id: 't-1', text: 'Ranzen packen', memberIds: ['m-anna'], done: false, createdAt: 100, x: 42, y: 88, size: 1.2, z: 5 },
      { id: 'demo-todo', text: 'Demo Task', memberIds: [], done: false, createdAt: 100 },
    ]);
    localEvents.set([
      {
        id: 'ev-1',
        title: 'Klavier',
        date: '2026-12-21',
        allDay: false,
        startTime: '15:00',
        endTime: '16:00',
        timeZone: 'Europe/Berlin',
        repeat: 'weekly',
        until: '2027-06-30',
        exdates: ['2026-12-28'],
        memberIds: ['m-anna'],
        createdAt: 100,
      },
    ]);
    mealsStore.set({
      recipes: [
        {
          id: 'r-chili',
          name: 'Familien-Chili',
          emoji: '🍲',
          color: '#ea580c',
          prepMin: 25,
          servings: 4,
          tags: ['quick'],
          ingredients: [{ name: 'Bohnen', amount: '2 Dosen' }],
        },
      ],
      favoriteIds: ['builtin-pasta'],
      plan: { '2026-12-21:dinner': { recipeId: 'r-chili', cookMemberId: 'm-anna' } },
    });
    birthdays.set([
      { id: 'b-oma', name: 'Oma', month: 5, day: 12, year: 1954, createdAt: 100 },
      { id: 'demo-bday', name: 'Demo', month: 1, day: 1, demo: true, createdAt: 100 },
    ]);
    schoolExtrasStore.set({
      ...emptySchoolExtras(),
      teachers: [{ id: 'teach-1', memberId: 'm-anna', name: 'Frau Meyer', subjectIds: ['math'], isClassTeacher: true }],
      exams: [{ id: 'ex-1', title: 'Mathearbeit', date: '2026-12-22', kind: 'exam', memberId: 'm-anna', grade: 1.3, createdAt: 100 }],
      grades: [{ id: 'gr-1', memberId: 'm-anna', subjectId: 'math', value: 1.3, kind: 'written', title: 'Test', date: '2026-12-10' }],
      reportCards: [{ id: 'rc-1', memberId: 'm-anna', title: '2026 Halbjahr', date: '2026-07-15', grades: { math: 1.5 } }],
      packHints: { sport: 'Hallenschuhe' },
    });

    const coordinator = createDomainSyncCoordinator({
      device: cloud.makeDevice('dev-admin', 'admin'),
      domains: createDomainStoreAdapters(),
      storage,
      debounceMs: 0,
    });

    await coordinator.reconcile(['shopping', 'members', 'todos', 'localEvents', 'meals', 'birthdays', 'school'], 'admin');

    // Verify all 6 domains pushed cleanly to Firestore
    expect(Object.keys(cloud.rowsByDomain.members)).toEqual(['m-anna']);
    expect(JSON.stringify(cloud.rowsByDomain.members)).not.toContain('SECRET_PHOTO');
    expect(cloud.rowsByDomain.members['m-anna'].payload).toMatchObject({ name: 'Anna', avatar: { type: 'initials' } });

    expect(Object.keys(cloud.rowsByDomain.todos)).toEqual(['t-1']);
    expect(cloud.rowsByDomain.todos['t-1'].payload).toEqual({ text: 'Ranzen packen', memberIds: ['m-anna'], done: false });

    expect(Object.keys(cloud.rowsByDomain.localEvents)).toEqual(['ev-1']);
    expect(cloud.rowsByDomain.localEvents['ev-1'].payload).toMatchObject({
      title: 'Klavier',
      timeZone: 'Europe/Berlin',
      until: '2027-06-30',
      exdates: ['2026-12-28'],
    });

    expect(Object.keys(cloud.rowsByDomain.meals).sort()).toEqual(['recipe:r-chili', 'slot:2026-12-21:dinner']);
    expect(Object.keys(cloud.rowsByDomain.birthdays)).toEqual(['b-oma']);

    expect(Object.keys(cloud.rowsByDomain.school).sort()).toEqual(['exam:ex-1', 'pack:sport', 'subjects', 'teacher:teach-1']);
    // Strictly verify achieved grades and report cards NEVER leave the device
    expect(JSON.stringify(cloud.rowsByDomain.school)).not.toContain('1.3');
    expect(JSON.stringify(cloud.rowsByDomain.school)).not.toContain('Halbjahr');

    // Local-only data remained completely intact after sync
    expect(configStore.get().members.find((m) => m.id === 'm-anna')?.avatar).toEqual({
      type: 'image',
      dataUrl: 'data:image/jpeg;base64,SECRET_PHOTO',
    });
    expect(todos.get().find((t) => t.id === 't-1')).toMatchObject({ x: 42, y: 88, size: 1.2, z: 5 });
    expect(schoolExtrasStore.get().grades).toHaveLength(1);
    expect(schoolExtrasStore.get().reportCards).toHaveLength(1);
    expect(schoolExtrasStore.get().exams[0].grade).toBe(1.3);

    // Remote edit from another device pulls live AND preserves local photo, pinboard coords & local exam grade
    const dev2 = cloud.makeDevice('dev-partner', 'editor');
    await dev2.applyDomain('todos', {
      id: '00000000-0000-4000-8000-000000000001',
      recordId: 't-1',
      seq: 1,
      type: 'put',
      baseRevision: 1,
      baseGeneration: cloud.rowsByDomain.todos['t-1'].generation,
      payload: { text: 'Ranzen gepackt!', memberIds: ['m-anna'], done: true, doneAt: 999 },
    });
    await coordinator.flush();

    const updatedTodo = todos.get().find((t) => t.id === 't-1');
    expect(updatedTodo).toMatchObject({ text: 'Ranzen gepackt!', done: true, x: 42, y: 88, size: 1.2, z: 5 });

    // Local edit while offline is persisted in IndexedDB and synced once back online
    cloud.setOffline(true);
    birthdays.set((cur) => [...cur, { id: 'b-opa', name: 'Opa', month: 9, day: 3, createdAt: 200 }]);
    await coordinator.flush();
    expect(cloud.rowsByDomain.birthdays['b-opa']).toBeUndefined();

    cloud.setOffline(false);
    await coordinator.flush();
    expect(cloud.rowsByDomain.birthdays['b-opa'].payload).toMatchObject({ name: 'Opa', month: 9, day: 3 });

    coordinator.stop();
  });

  it('enforces read-only sync for reader devices (pulls updates, never pushes local edits)', async () => {
    const cloud = makeMockFirestore();
    const storage = new IDBFactory();

    const adminDev = cloud.makeDevice('dev-admin', 'admin');
    await adminDev.applyDomain('todos', {
      id: '00000000-0000-4000-8000-000000000002',
      recordId: 't-remote',
      seq: 1,
      type: 'put',
      baseRevision: 0,
      baseGeneration: null,
      payload: { text: 'Vom Admin', memberIds: [], done: false },
    });

    const readerCoord = createDomainSyncCoordinator({
      device: cloud.makeDevice('dev-kid', 'reader'),
      domains: createDomainStoreAdapters(),
      storage,
      debounceMs: 0,
    });

    await readerCoord.reconcile(['shopping', 'members', 'todos'], 'reader');
    expect(todos.get().map((t) => t.text)).toEqual(['Vom Admin']);

    // Local edit on reader device must NOT be pushed to Firestore
    todos.set((cur) => [...cur, { id: 't-local-kid', text: 'Nur lokal', memberIds: [], done: false, createdAt: 300 }]);
    await readerCoord.flush();
    expect(cloud.rowsByDomain.todos['t-local-kid']).toBeUndefined();

    readerCoord.stop();
  });
});
