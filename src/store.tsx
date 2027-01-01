import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { AppConfig, CalendarSource, Member, SchoolConfig, Settings } from './types';
import { configStore } from './lib/config';
import { pruneLocalEventsMember } from './lib/localEvents';
import { pruneBirthdaysMember } from './lib/birthdays';
import { prunePinboardFactsMember, prunePinboardNotesMember } from './lib/pinboard';
import { pruneMyDayMember } from './lib/myday';
import { pruneMedsMember } from './lib/meds';
import { pruneSchoolExtrasMember } from './lib/schoolExtras';
import { pruneWasteMember } from './lib/waste';
import { pruneCycleMember } from './lib/cycle';
import { removePin } from './lib/cyclePin';
import { pruneMealsMember } from './lib/meals';
import { pruneTrainingMember } from './lib/training';
import { pruneStudyMember } from './lib/study';
import { pruneTimerMember } from './timer/store';
import { pruneDeparturesMember } from './lib/departures';
import { pruneFinanceMember } from './lib/finance';
import { pruneFlatshareMember } from './lib/flatshare';
import { pruneCleaningMember } from './lib/cleaning';
import { pruneRemindersMember } from './lib/reminders';
import { prunePetsMember } from './lib/pets';
import { prunePresenceMember } from './lib/presence';
import { pruneHealthMember } from './lib/health';
import { pruneHealthConnectMember } from './native/healthConnect';
import { pruneStudyFocusMember } from './lib/studyFocus';
import { pruneMiniAppsMember } from './modules/miniAppsStore';
import { GUEST, pruneGamesRecordsMember, setPlayer } from './games/store';
import { colorScheme, painter, stylePalette, type Paint } from './lib/colors';
import { arrayOf, isString, persisted, storage, usePersisted, withStorageBatch } from './lib/persisted';
import { useTryLook, withTryLook } from './lib/tryLook';
import { clearSessionState } from './lib/hooks';
import { resolveLanguage, setLanguage, t } from './i18n';

// the removed WebUntis sync stored a school login on this device: do not leave it behind
storage.remove('fc.timetable.webuntis');

/* ---------------------------------------------------------------- language */

// The active language follows the setting (and the device language for 'auto'). It is switched in the
// store listener – before React re-renders – so every text of the next render is in the new language.
const syncLanguage = () => {
  setLanguage(resolveLanguage(configStore.get().settings.language));
  if (typeof document !== 'undefined') document.title = `${t('app.title')} — ${t('app.tagline')}`;
};
syncLanguage();
configStore.subscribe(syncLanguage);
if (typeof window !== 'undefined') window.addEventListener('languagechange', syncLanguage);

/** person filter: empty = all members, otherwise only these members (per device) */
export const selectedStore = persisted('fc.selectedMembers', (raw) => arrayOf(raw, isString));

/** optional default person assigned to this device (per device, null = whole family / wall tablet) */
export const deviceMemberStore = persisted<string | null>('fc.deviceMemberId', (raw) =>
  typeof raw === 'string' && raw.trim() ? raw : null,
);

/* ---------------------------------------------------------------- actions (stable module functions) */

const update = (fn: (c: AppConfig) => AppConfig) => configStore.set(fn);

const actions = {
  updateSettings(patch: Partial<Settings>) {
    update((c) => ({ ...c, settings: { ...c.settings, ...patch } }));
  },
  upsertMember(m: Member) {
    update((c) => {
      const idx = c.members.findIndex((x) => x.id === m.id);
      const members = [...c.members];
      if (idx >= 0) members[idx] = m;
      else members.push(m);
      return { ...c, members };
    });
  },
  patchMember(id: string, patch: Partial<Member>) {
    update((c) => ({ ...c, members: c.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
  },
  /** removes the person; subscribed calendars drop the assignment, local events prune the member */
  removeMember(id: string) {
    withStorageBatch(() => {
      update((c) => ({
        ...c,
        members: c.members.filter((m) => m.id !== id),
        calendars: c.calendars.map((cal) => ({ ...cal, memberIds: cal.memberIds.filter((x) => x !== id) })),
      }));
      pruneLocalEventsMember(id);
      pruneBirthdaysMember(id);
      prunePinboardNotesMember(id);
      prunePinboardFactsMember(id);
      pruneMyDayMember(id);
      prunePresenceMember(id);
      pruneMedsMember(id);
      pruneSchoolExtrasMember(id);
      pruneWasteMember(id);
      pruneCycleMember(id);
      removePin(id);
      pruneMealsMember(id);
      pruneTrainingMember(id);
      pruneStudyMember(id);
      pruneStudyFocusMember(id);
      pruneTimerMember(id);
      pruneDeparturesMember(id);
      pruneFinanceMember(id);
      pruneFlatshareMember(id);
      pruneCleaningMember(id);
      pruneRemindersMember(id);
      prunePetsMember(id);
      pruneHealthMember(id);
      pruneHealthConnectMember(id);
      pruneMiniAppsMember(id);
      pruneGamesRecordsMember(id);
      selectedStore.set((cur) => cur.filter((x) => x !== id));
      if (deviceMemberStore.get() === id) deviceMemberStore.set(null);
    });
  },
  moveMember(id: string, dir: -1 | 1) {
    update((c) => {
      const i = c.members.findIndex((m) => m.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= c.members.length) return c;
      const members = [...c.members];
      [members[i], members[j]] = [members[j], members[i]];
      return { ...c, members };
    });
  },
  /** change a member based on its current state (safe for many quick updates in a row) */
  updateMember(id: string, fn: (m: Member) => Partial<Member>) {
    update((c) => ({ ...c, members: c.members.map((m) => (m.id === id ? { ...m, ...fn(m) } : m)) }));
  },
  upsertCalendar(cal: CalendarSource) {
    update((c) => {
      const exists = c.calendars.some((x) => x.id === cal.id);
      return { ...c, calendars: exists ? c.calendars.map((x) => (x.id === cal.id ? cal : x)) : [...c.calendars, cal] };
    });
  },
  patchCalendar(id: string, patch: Partial<CalendarSource>) {
    update((c) => ({ ...c, calendars: c.calendars.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  },
  removeCalendar(id: string) {
    update((c) => ({ ...c, calendars: c.calendars.filter((x) => x.id !== id) }));
  },
  toggleCalendarMember(calendarId: string, memberId: string) {
    update((c) => ({
      ...c,
      calendars: c.calendars.map((x) =>
        x.id !== calendarId
          ? x
          : {
              ...x,
              memberIds: x.memberIds.includes(memberId) ? x.memberIds.filter((id) => id !== memberId) : [...x.memberIds, memberId],
            },
      ),
    }));
  },
  /** family-wide subject colours and own subjects */
  updateSchool(patch: Partial<SchoolConfig>) {
    update((c) => ({ ...c, school: { ...c.school, ...patch } }));
  },
  /** import of a backup */
  replaceConfig(cfg: AppConfig) {
    clearSessionState();
    configStore.set(cfg);
    const owner = deviceMemberStore.get();
    const stillExists = owner && cfg.members.some((m) => m.id === owner);
    if (!stillExists) deviceMemberStore.set(null);
    selectedStore.set(stillExists ? [owner] : []);
  },
  /** assign this device to one family member (or null = whole family) and apply consistent filtering */
  setDeviceMember(id: string | null) {
    const valid = id && configStore.get().members.some((m) => m.id === id) ? id : null;
    clearSessionState();
    deviceMemberStore.set(valid);
    selectedStore.set(valid ? [valid] : []);
    setPlayer(valid ?? GUEST);
  },
  /** reset person filter back to this device's default owner (or all if unassigned) */
  resetMemberFilter() {
    const owner = deviceMemberStore.get();
    const valid = owner && configStore.get().members.some((m) => m.id === owner) ? owner : null;
    selectedStore.set(valid ? [valid] : []);
  },
  /** tap: show only this member (tapping the only selected member again goes back to all) */
  selectOnly(id: string) {
    selectedStore.set((cur) => (cur.length === 1 && cur[0] === id ? [] : [id]));
  },
  /** long press: add/remove this member to/from the selection */
  toggleSelected(id: string) {
    selectedStore.set((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  },
  showAll() {
    selectedStore.set([]);
  },
  /** show exactly these members (voice control: "Stundenplan von Jan") */
  selectMembers(ids: string[]) {
    selectedStore.set(ids);
  },
};
export const storeActions = actions;

/* ---------------------------------------------------------------- store */

interface Store extends Readonly<typeof actions> {
  config: AppConfig;
  /** people with their colour in the palette of the style (`config.members` keeps the stored colours) */
  members: Member[];
  calendars: CalendarSource[];
  settings: Settings;
  memberById: Map<string, Member>;
  /** maps stored colours (people, subjects, departments) to the palette of the style */
  paint: Paint;
  school: SchoolConfig;
  /** person filter: empty = all members, otherwise only these members */
  selectedIds: Set<string>;
  /** optional person assigned to this device (null = whole family / all) */
  deviceMemberId: string | null;
}

const Ctx = createContext<Store | null>(null);

/**
 * Makes the configuration available to the app. The data itself lives in persisted stores
 * (saved on every change, synced with other tabs); the provider adds the derived values once.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const config = usePersisted(configStore);
  const selected = usePersisted(selectedStore);
  const rawDeviceMember = usePersisted(deviceMemberStore);

  const trying = useTryLook();
  const settings = useMemo(() => withTryLook(config.settings, trying), [config.settings, trying]);
  const paint = useMemo(() => painter(colorScheme(stylePalette(settings.style))), [settings.style]);
  const members = useMemo(() => config.members.map((m) => ({ ...m, color: paint(m.color) })), [config.members, paint]);
  const deviceMemberId = useMemo(
    () => (rawDeviceMember && config.members.some((m) => m.id === rawDeviceMember) ? rawDeviceMember : null),
    [rawDeviceMember, config.members],
  );
  // only existing members count; everyone selected is the same as "Alle"
  const selectedIds = useMemo(() => {
    const ids = new Set(selected.filter((id) => config.members.some((m) => m.id === id)));
    return ids.size === config.members.length ? new Set<string>() : ids;
  }, [selected, config.members]);

  const value = useMemo<Store>(
    () => ({
      ...actions,
      config,
      members,
      calendars: config.calendars,
      settings,
      memberById: new Map(members.map((m) => [m.id, m])),
      paint,
      school: config.school,
      selectedIds,
      deviceMemberId,
    }),
    [config, settings, members, paint, selectedIds, deviceMemberId],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}
