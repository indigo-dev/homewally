import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDomainSyncCoordinator } from '../backends/firebase/domain-bridge.mjs';
import { planDomainChange } from '../backends/firebase/domain-sync.mjs';
import { birthdays } from '../src/lib/birthdays';
import { configStore, defaultConfig } from '../src/lib/config';
import { cycleStore, defaultCycleState } from '../src/lib/cycle';
import {
  clearSyncedDomainStores,
  createActiveDomainsSource,
  createDomainStoreAdapters,
  getActiveSyncDomains,
  hasLocalSyncedData,
} from '../src/lib/familyDomainBridge';
import { financeStore } from '../src/lib/finance';
import { cleaningStore } from '../src/lib/cleaning';
import { remindersStore } from '../src/lib/reminders';
import { petsStore } from '../src/lib/pets';
import { healthStore } from '../src/lib/health';
import { flatshareStore } from '../src/lib/flatshare';
import { localEvents } from '../src/lib/localEvents';
import { defaultMealsState, mealsStore } from '../src/lib/meals';
import { medsStore } from '../src/lib/meds';
import { preppingStore } from '../src/lib/prepping';
import { schoolExtrasStore } from '../src/lib/schoolExtras';
import { studyStore } from '../src/lib/study';
import { pinboardNotes as todos } from '../src/lib/pinboard';
import { trainingStore } from '../src/lib/training';
import { wasteStore } from '../src/lib/waste';
import { weatherSettings } from '../src/lib/weather';
import { departuresStore } from '../src/lib/departures';
import { gamesRecordsStore } from '../src/games/store';
import { timerStore } from '../src/timer/store';
import { setBuiltInMiniAppEnabled } from '../src/modules/miniAppsStore';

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
    pinboard: {},
    localEvents: {},
    meals: {},
    birthdays: {},
    school: {},
    waste: {},
    prepping: {},
    cleaning: {},
    reminders: {},
    pets: {},
    health: {},
    flatshare: {},
    games: {},
    weather: {},
    departures: {},
    study: {},
    timer: {},
    finance: {},
    meds: {},
    training: {},
    myday: {},
    sharedCalendars: {},
  };
  const cursors = {};
  const watchers = new Map();
  let enabledDomains = ['shopping', ...Object.keys(rowsByDomain)];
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

    await coordinator.reconcile(['shopping', 'members', 'pinboard', 'localEvents', 'meals', 'birthdays', 'school'], 'admin');

    // Verify all 6 domains pushed cleanly to Firestore
    expect(Object.keys(cloud.rowsByDomain.members)).toEqual(['m-anna']);
    expect(JSON.stringify(cloud.rowsByDomain.members)).not.toContain('SECRET_PHOTO');
    expect(cloud.rowsByDomain.members['m-anna'].payload).toMatchObject({ name: 'Anna', avatar: { type: 'initials' } });

    expect(Object.keys(cloud.rowsByDomain.pinboard)).toEqual(['t-1']);
    expect(cloud.rowsByDomain.pinboard['t-1'].payload).toEqual({ text: 'Ranzen packen', memberIds: ['m-anna'], done: false });

    expect(Object.keys(cloud.rowsByDomain.localEvents)).toEqual(['ev-1']);
    expect(cloud.rowsByDomain.localEvents['ev-1'].payload).toMatchObject({
      title: 'Klavier',
      timeZone: 'Europe/Berlin',
      until: '2027-06-30',
      exdates: ['2026-12-28'],
    });

    expect(Object.keys(cloud.rowsByDomain.meals).sort()).toEqual(['recipe:r-chili', 'slot:2026-12-21:dinner']);
    expect(Object.keys(cloud.rowsByDomain.birthdays)).toEqual(['b-oma']);

    expect(Object.keys(cloud.rowsByDomain.school).sort()).toEqual([
      'exam:ex-1',
      'grade:gr-1',
      'pack:sport',
      'report:rc-1',
      'subjects',
      'teacher:teach-1',
    ]);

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
    await dev2.applyDomain('pinboard', {
      id: '00000000-0000-4000-8000-000000000001',
      recordId: 't-1',
      seq: 1,
      type: 'put',
      baseRevision: 1,
      baseGeneration: cloud.rowsByDomain.pinboard['t-1'].generation,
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
    await adminDev.applyDomain('pinboard', {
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

    await readerCoord.reconcile(['shopping', 'members', 'pinboard'], 'reader');
    expect(todos.get().map((t) => t.text)).toEqual(['Vom Admin']);

    // Local edit on reader device must NOT be pushed to Firestore
    todos.set((cur) => [...cur, { id: 't-local-kid', text: 'Nur lokal', memberIds: [], done: false, createdAt: 300 }]);
    await readerCoord.flush();
    expect(cloud.rowsByDomain.pinboard['t-local-kid']).toBeUndefined();

    readerCoord.stop();
  });

  it('syncs all 11 additional Wapps (waste, prepping, flatshare, games, weather, departures, study, timer, finance, meds, training) and activates lazily per device', async () => {
    const cloud = makeMockFirestore();
    const storage = new IDBFactory();

    wasteStore.set({
      bins: [{ id: 'bin-1', kind: 'paper', name: 'Papier', color: '#2563eb', schedule: { kind: 'biweekly', weekday: 2 } }],
      putOut: {},
    });
    preppingStore.set({
      items: [
        {
          id: 'prep-1',
          slotId: 'chk-water-store',
          name: 'Wasser',
          category: 'water',
          quantity: 12,
          unit: 'L',
          target: 20,
          location: 'cellar',
          createdAt: 1,
        },
      ],
      checkedIds: ['chk-light-led'],
      customChecklist: [],
      scenarioChecked: [],
      plan: {
        meetingPointNear: 'Park',
        meetingPointFar: '',
        radioStation: '',
        waterShutoff: '',
        fuseBox: '',
        gasShutoff: '',
        fireExtinguisher: '',
        firstAidLocation: '',
        documentsLocation: '',
        contacts: [],
      },
    });
    cleaningStore.set({
      tasks: [
        {
          id: 'cl-1',
          title: 'Bad putzen',
          icon: 'bath',
          color: '#0ea5e9',
          points: 3,
          frequency: 'weekly',
          dueDate: '2026-12-20',
          taskAssign: 'rotation',
          rotationOrder: [],
          steps: [],
          stepsDone: [],
          active: true,
          createdAt: 1,
        },
      ],
      logs: [],
    });
    remindersStore.set({
      entities: [{ id: 're-1', kind: 'caravan', name: 'Wohnwagen', color: '#0d9488', createdAt: 1 }],
      items: [
        {
          id: 'ri-1',
          entityId: 're-1',
          title: 'Gasprüfung',
          dueDate: '2027-05-01',
          interval: '2y',
          leadDays: 60,
          active: true,
          createdAt: 1,
        },
      ],
      logs: [],
    });
    flatshareStore.set({
      supplies: [{ id: 'fs-1', name: 'Spülmittel', emoji: '🧴', status: 'low' }],
      rules: [],
      notes: [],
      replies: {},
    });
    gamesRecordsStore.set({ gems: { 'm-anna': 4200 } });
    weatherSettings.set({ places: [{ id: 'pl-1', name: 'Frankfurt', lat: 50.11, lon: 8.68 }] });
    departuresStore.set({
      stops: [{ id: 'de:06412:10/A', name: 'Hauptwache', walkMin: 4, products: ['suburban'], memberIds: [] }],
      routes: [],
    });
    studyStore.set({
      courses: [
        {
          id: 'c-1',
          title: 'Mathe I',
          short: 'MA1',
          kind: 'lecture',
          color: '#2563eb',
          weekday: 1,
          start: '10:00',
          end: '11:30',
          credits: 6,
        },
      ],
      deadlines: [],
      sessions: [],
    });
    timerStore.set({
      activeTimers: [],
      sessions: [{ id: 'ts-1', subject: 'Lesen', icon: '📚', category: 'family', memberId: '', minutes: 15, at: 100 }],
      favorites: [{ id: 'fav-1', label: 'Stoßlüften', icon: '🪟', minutes: 8 }],
    });
    financeStore.set({
      plans: [],
      paid: [],
      expenses: [
        {
          id: 'exp-1',
          group: 'Urlaub',
          title: 'Bäcker',
          cents: 650,
          date: '2026-12-18',
          payer: { id: 'm-anna', name: 'Anna', memberId: 'm-anna' },
          participants: [{ id: 'm-anna', name: 'Anna', memberId: 'm-anna' }],
          settlement: false,
        },
      ],
      groups: [],
      chores: [],
      choreLogs: [],
    });
    medsStore.set({
      medications: [
        {
          id: 'med-1',
          name: 'Vitamin D',
          dosage: '1000 IE',
          memberId: 'm-anna',
          color: '#f59e0b',
          schedule: { kind: 'daily', slots: ['morning'] },
          design: { shape: 'round', colorA: '#f59e0b' },
        },
      ],
      logs: [],
      settings: { showInCalendar: true, calendarMode: 'grouped' },
    });
    trainingStore.set({
      plan: [{ id: 'wp-1', title: 'Laufen', category: 'cardio', weekday: 2, durationMin: 30, active: true }],
      logs: [
        {
          id: 'wl-1',
          date: '2026-12-18',
          planId: 'wp-1',
          title: 'Laufen',
          category: 'cardio',
          durationMin: 32,
          distanceKm: 5.4,
          loggedAt: 100,
        },
      ],
    });
    petsStore.set({
      pets: [{ id: 'pet-1', name: 'Bello', species: 'dog', color: '#b45309', createdAt: 100 }],
      tasks: [
        { id: 'pt-1', petId: 'pet-1', title: 'Wurmkur', dueDate: '2027-01-10', interval: '3m', leadDays: 7, active: true, createdAt: 100 },
      ],
      logs: [],
      supplies: [],
    });
    healthStore.set({
      profiles: { 'm-anna': { memberId: 'm-anna', bloodType: 'A+' } },
      vaccines: [{ id: 'hv-1', memberId: 'm-anna', name: 'Tetanus', lastDate: '2020-05-01', validUntil: '2030-05-01', createdAt: 100 }],
      allergies: [],
      conditions: [],
      checkups: [],
      appointments: [],
    });

    const extraDomains = [
      'waste',
      'prepping',
      'cleaning',
      'reminders',
      'pets',
      'health',
      'flatshare',
      'games',
      'weather',
      'departures',
      'study',
      'timer',
      'finance',
      'meds',
      'training',
    ];
    const coord = createDomainSyncCoordinator({
      device: cloud.makeDevice('dev-all', 'admin'),
      domains: createDomainStoreAdapters(),
      storage,
      debounceMs: 0,
    });
    await coord.reconcile(extraDomains, 'admin');

    expect(Object.keys(cloud.rowsByDomain.waste)).toEqual(['bin:bin-1']);
    expect(Object.keys(cloud.rowsByDomain.prepping).sort()).toEqual(['item:prep-1', 'state:meta']);
    expect(Object.keys(cloud.rowsByDomain.cleaning)).toEqual(['task:cl-1']);
    expect(Object.keys(cloud.rowsByDomain.reminders).sort()).toEqual(['ent:re-1', 'item:ri-1']);
    expect(Object.keys(cloud.rowsByDomain.pets).sort()).toEqual(['pet:pet-1', 'task:pt-1']);
    expect(Object.keys(cloud.rowsByDomain.health).sort()).toEqual(['prof:m-anna', 'vac:hv-1']);
    expect(Object.keys(cloud.rowsByDomain.flatshare)).toEqual(['supply:fs-1']);
    expect(Object.keys(cloud.rowsByDomain.games)).toEqual(['rec:gems']);
    expect(Object.keys(cloud.rowsByDomain.weather)).toEqual(['place:pl-1']);
    // Stop ID with slash is sanitized into a Firestore-safe record key while preserving full stop.id in payload
    const depKeys = Object.keys(cloud.rowsByDomain.departures);
    expect(depKeys).toHaveLength(1);
    expect(depKeys[0]).toMatch(/^stop:[a-zA-Z0-9:_-]+$/);
    expect(cloud.rowsByDomain.departures[depKeys[0]].payload.id).toBe('de:06412:10/A');
    expect(Object.keys(cloud.rowsByDomain.study)).toEqual(['course:c-1']);
    expect(Object.keys(cloud.rowsByDomain.timer).sort()).toEqual(['favorite:fav-1', 'session:ts-1']);
    expect(Object.keys(cloud.rowsByDomain.finance)).toEqual(['expense:exp-1']);
    expect(Object.keys(cloud.rowsByDomain.meds)).toEqual(['med:med-1']);
    expect(Object.keys(cloud.rowsByDomain.training).sort()).toEqual(['log:wl-1', 'plan:wp-1']);

    // Verify lazy per-device domain discovery tracks enabled Wapps automatically
    const src = createActiveDomainsSource();
    let notified = 0;
    const off = src.subscribe(() => {
      notified++;
    });
    expect(getActiveSyncDomains()).toContain('members');
    expect(getActiveSyncDomains()).not.toContain('prepping');
    setBuiltInMiniAppEnabled('prepping', true);
    expect(getActiveSyncDomains()).toContain('prepping');
    expect(notified).toBe(1);
    off();
    coord.stop();
  });

  it('detects and clears local synced data while preserving strictly local settings, calendars, and cycle logs', () => {
    cycleStore.restore(defaultCycleState());
    clearSyncedDomainStores();
    expect(hasLocalSyncedData()).toBe(false);

    // Demo-only entries do not trigger the standalone backup warning
    configStore.set((cur) => ({
      ...cur,
      members: [{ id: 'demo-m', name: 'Demo', color: '#3b82f6', avatar: { type: 'initials' }, demo: true }],
    }));
    expect(hasLocalSyncedData()).toBe(false);

    // Real standalone data + strictly local settings/calendars/cycle
    configStore.set((cur) => ({
      ...cur,
      settings: { ...cur.settings, style: 'aurora', language: 'en' },
      calendars: [
        { id: 'cal-1', name: 'Work ICS', url: 'https://example.invalid/work.ics', color: '#2563eb', memberIds: [], enabled: true },
      ],
      members: [{ id: 'm-local', name: 'Local User', color: '#e11d48', avatar: { type: 'initials' } }],
    }));
    todos.set([{ id: 't-local', text: 'Standalone task', memberIds: ['m-local'], done: false, createdAt: 100 }]);
    cycleStore.set({ logs: [{ date: '2026-12-18', flow: 'light' }] });

    expect(hasLocalSyncedData()).toBe(true);

    clearSyncedDomainStores();

    expect(hasLocalSyncedData()).toBe(false);
    expect(configStore.get().members).toEqual([]);
    expect(todos.get()).toEqual([]);
    // Strictly local data stays intact
    expect(configStore.get().settings.style).toBe('aurora');
    expect(configStore.get().settings.language).toBe('en');
    expect(configStore.get().calendars).toHaveLength(1);
    expect(cycleStore.get().logs).toEqual([{ date: '2026-12-18', flow: 'light' }]);
  });

  it('replaces standalone local data cleanly on guest join (adoptLocal: false) and still syncs new editor edits', async () => {
    const cloud = makeMockFirestore();
    const storage = new IDBFactory();

    // Existing family already lives in Firestore
    const adminDev = cloud.makeDevice('dev-admin', 'admin');
    await adminDev.applyDomain('members', {
      id: '00000000-0000-4000-8000-000000000010',
      recordId: 'm-family',
      seq: 1,
      type: 'put',
      baseRevision: 0,
      baseGeneration: null,
      payload: { name: 'Familie Mama', color: '#10b981', avatar: { type: 'initials' } },
    });
    await adminDev.applyDomain('pinboard', {
      id: '00000000-0000-4000-8000-000000000011',
      recordId: 't-family',
      seq: 2,
      type: 'put',
      baseRevision: 0,
      baseGeneration: null,
      payload: { text: 'Familien-Aufgabe', memberIds: ['m-family'], done: false },
    });

    // Standalone phone previously accumulated local data before joining
    configStore.set((cur) => ({
      ...cur,
      members: [{ id: 'm-old-standalone', name: 'Alter Einzel-Nutzer', color: '#e11d48', avatar: { type: 'initials' } }],
    }));
    todos.set([{ id: 't-old-standalone', text: 'Alte lokale Notiz', memberIds: [], done: false, createdAt: 50 }]);

    // Guest joins existing family: wipe local synced stores and reconcile without adopting local leftovers
    clearSyncedDomainStores();
    const guestCoord = createDomainSyncCoordinator({
      device: cloud.makeDevice('dev-guest', 'editor'),
      domains: createDomainStoreAdapters(),
      storage,
      debounceMs: 0,
    });
    await guestCoord.reconcile(['shopping', 'members', 'pinboard'], 'editor', { adoptLocal: false });

    // Old standalone records must NEVER be pushed into the family backend
    expect(Object.keys(cloud.rowsByDomain.members)).toEqual(['m-family']);
    expect(Object.keys(cloud.rowsByDomain.pinboard)).toEqual(['t-family']);
    // Guest now reflects the exact family state 1:1
    expect(configStore.get().members.map((m) => m.id)).toEqual(['m-family']);
    expect(todos.get().map((t) => t.id)).toEqual(['t-family']);

    // Subsequent edits made by the joined editor DO sync live to Firestore
    todos.set((cur) => [...cur, { id: 't-guest-new', text: 'Neu nach Beitritt', memberIds: ['m-family'], done: false, createdAt: 200 }]);
    await guestCoord.flush();
    expect(cloud.rowsByDomain.pinboard['t-guest-new']?.payload).toMatchObject({
      text: 'Neu nach Beitritt',
      memberIds: ['m-family'],
      done: false,
    });

    guestCoord.stop();
  });
});
