import { t } from '../i18n';
import { birthdayKindIcon, birthdaySettingsStore, birthdays, type Birthday } from './birthdays';
import { addDays, startOfDay } from './dates';
import { dayKey } from './dates';
import { medsStore, slotTimeOf, visibleMedications, type Medication } from './meds';
import { miniAppsStore } from '../modules/miniAppsStore';
import { isRecord, persisted, storage, usePersisted } from './persisted';
import {
  daysUntilDue,
  formatReminderCountdown,
  reminderWakeDate,
  remindersSettingsStore,
  remindersStore,
  scopedReminders,
  type ReminderItem,
  type RemindersSettings,
} from './reminders';
import { isQuietTime, soundSettings, type SoundSettings } from './sounds';
import {
  isFixedOn,
  isPlanItemPaused,
  nextDueDate,
  participantTraining,
  trainingSettingsStore,
  trainingStore,
  type TrainingSettings,
  type TrainingState,
} from './training';
import { collectionsInRange, parseYmd, wasteSettingsStore, wasteStore, type WasteSettings, type WasteState } from './waste';
import { timerStore } from '../timer/store';
import type { ActiveTimer } from '../timer/types';

export interface LocalNotificationSettings {
  enabled: boolean;
  reminders: boolean;
  waste: boolean;
  meds: boolean;
  birthdays: boolean;
  training: boolean;
}

export interface ScheduledLocalNotification {
  id: number;
  title: string;
  body: string;
  triggerAtMs: number;
}

export function defaultLocalNotificationSettings(): LocalNotificationSettings {
  return {
    enabled: false,
    reminders: true,
    waste: true,
    meds: true,
    birthdays: true,
    training: true,
  };
}

export function sanitizeLocalNotificationSettings(raw: unknown): LocalNotificationSettings {
  const def = defaultLocalNotificationSettings();
  if (!isRecord(raw)) return def;
  return {
    enabled: raw.enabled === true,
    reminders: typeof raw.reminders === 'boolean' ? raw.reminders : def.reminders,
    waste: typeof raw.waste === 'boolean' ? raw.waste : def.waste,
    meds: typeof raw.meds === 'boolean' ? raw.meds : def.meds,
    birthdays: typeof raw.birthdays === 'boolean' ? raw.birthdays : def.birthdays,
    training: typeof raw.training === 'boolean' ? raw.training : def.training,
  };
}

export const localNotificationSettingsStore = persisted<LocalNotificationSettings>(
  'fc.localNotifications',
  sanitizeLocalNotificationSettings,
);

export function useLocalNotificationSettings() {
  const settings = usePersisted(localNotificationSettingsStore);
  return {
    settings,
    update: (patch: Partial<LocalNotificationSettings>) =>
      localNotificationSettingsStore.set((cur) => sanitizeLocalNotificationSettings({ ...cur, ...patch })),
  };
}

function stableAlarmId(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 2_000_000_000) + 1;
}

function parseHm(hm: string, fallbackH = 9, fallbackM = 0): [number, number] {
  const [h, m] = hm.split(':').map(Number);
  return [Number.isFinite(h) ? h : fallbackH, Number.isFinite(m) ? m : fallbackM];
}

export interface NotificationPlannerInput {
  settings: LocalNotificationSettings;
  sounds: SoundSettings;
  reminders: readonly ReminderItem[];
  remindersSettings?: Pick<RemindersSettings, 'nudgesEnabled' | 'nudgeHour'>;
  waste: WasteState;
  wasteSettings: WasteSettings;
  meds: readonly Medication[];
  birthdays: readonly Birthday[];
  birthdaysLeadDays?: number;
  timers?: readonly ActiveTimer[];
  training?: { state: TrainingState; settings: TrainingSettings };
}

/**
 * Computes the next upcoming OS-local Android notifications across Reminders, Waste (evening before),
 * Medications (daily slots), Birthdays (09:00) and Training (chosen time), respecting quiet hours and capping at 48 alarms.
 */
export function planUpcomingLocalNotifications(
  input: NotificationPlannerInput,
  now = new Date(),
  horizonDays = 7,
): ScheduledLocalNotification[] {
  if (!input.settings.enabled) return [];

  const nowMs = now.getTime();
  const start = startOfDay(now);
  const end = addDays(start, horizonDays + 1);
  const endMs = end.getTime();
  const out: ScheduledLocalNotification[] = [];

  const push = (key: string, title: string, body: string, when: Date) => {
    const ms = when.getTime();
    if (ms <= nowMs || ms > endMs) return;
    if (isQuietTime(input.sounds, when)) return;
    out.push({ id: stableAlarmId(key), title, body, triggerAtMs: ms });
  };

  if (input.settings.reminders && input.remindersSettings?.nudgesEnabled !== false) {
    const hour = input.remindersSettings?.nudgeHour ?? 9;
    for (const r of input.reminders) {
      if (!r.active || !r.dueDate) continue;
      const due = parseYmd(r.dueDate);
      const deferKey = r.deferUntil;
      // One notice when it wakes up: at the start of the lead time, on a chosen day or on the day of an arranged appointment.
      const wakeKey = reminderWakeDate(r);
      if (wakeKey !== r.dueDate) {
        const wake = parseYmd(wakeKey);
        push(
          `rem-lead:${r.id}:${wakeKey}`,
          `🔔 ${r.title}`,
          r.appointment === wakeKey ? t('reminders.appointmentToday') : formatReminderCountdown(daysUntilDue(r.dueDate, wake)),
          new Date(wake.getFullYear(), wake.getMonth(), wake.getDate(), hour, 0),
        );
      }
      if (!deferKey || r.dueDate >= deferKey) {
        push(
          `rem:${r.id}:${r.dueDate}`,
          `🔔 ${r.title}`,
          t('titles.reminders'),
          new Date(due.getFullYear(), due.getMonth(), due.getDate(), hour, 0),
        );
      }
    }
  }

  if (input.settings.waste && input.wasteSettings.remindEveningBefore && input.waste.bins.length > 0) {
    const [hh, mm] = parseHm(input.wasteSettings.remindTime, 19, 0);
    const cols = collectionsInRange(input.waste, { start, end: addDays(end, 1) });
    const byDate = new Map<string, string[]>();
    for (const c of cols) {
      const list = byDate.get(c.date) ?? [];
      list.push(c.bin.name);
      byDate.set(c.date, list);
    }
    for (const [ymd, names] of byDate) {
      const ev = addDays(parseYmd(ymd), -1);
      push(
        `waste:${ymd}`,
        t('waste.eveningReminderTitle', { bins: names.join(', ') }),
        t('titles.waste'),
        new Date(ev.getFullYear(), ev.getMonth(), ev.getDate(), hh, mm),
      );
    }
  }

  if (input.settings.meds) {
    for (let dayOffset = 0; dayOffset <= Math.min(horizonDays, 3); dayOffset++) {
      const day = addDays(start, dayOffset);
      const dayYmd = dayKey(day);
      const wd = day.getDay();
      for (const med of input.meds) {
        if (!med.active || med.schedule.kind !== 'daily') continue;
        if (med.schedule.endDate && dayYmd > med.schedule.endDate) continue;
        if (med.schedule.days?.length && !med.schedule.days.includes(wd)) continue;
        for (const slot of med.schedule.slots) {
          const [hh, mm] = parseHm(slotTimeOf(med, slot), 8, 0);
          push(
            `med:${med.id}:${dayOffset}:${slot}`,
            `💊 ${med.name}`,
            med.dosage,
            new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm),
          );
        }
      }
    }
  }

  if (input.settings.birthdays) {
    const leadDays = Math.max(0, Math.round(input.birthdaysLeadDays ?? 0));
    const maxOffset = horizonDays + leadDays;
    for (let dayOffset = 0; dayOffset <= maxOffset; dayOffset++) {
      const day = addDays(start, dayOffset);
      const month = day.getMonth() + 1;
      const dom = day.getDate();
      for (const b of input.birthdays) {
        if (b.month !== month || b.day !== dom) continue;
        const icon = birthdayKindIcon(b.kind);
        if (dayOffset <= horizonDays) {
          push(
            `bday:${b.id}:${day.getFullYear()}`,
            `${icon} ${b.name}`,
            t('birthdays.today'),
            new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0),
          );
        }
        if (leadDays > 0) {
          const leadDate = addDays(day, -leadDays);
          push(
            `bday-lead:${b.id}:${day.getFullYear()}`,
            `${icon} ${b.name}`,
            t('birthdays.inDays', { n: leadDays }),
            new Date(leadDate.getFullYear(), leadDate.getMonth(), leadDate.getDate(), 9, 0),
          );
        }
      }
    }
  }

  if (input.settings.training && input.training) {
    const { state, settings } = input.training;
    for (const item of state.plan) {
      if (!item.remindAt || isPlanItemPaused(item, settings)) continue;
      const [hh, mm] = parseHm(item.remindAt, 18, 0);
      const first = nextDueDate(item, state.logs, start);
      for (let dayOffset = 0; dayOffset <= horizonDays; dayOffset++) {
        const day = addDays(start, dayOffset);
        // "Any day" items move on once they are done, so only the next one is certain.
        if (item.perWeek ? dayKey(day) !== dayKey(first) : day < first || !isFixedOn(item, day)) continue;
        push(
          `training:${item.id}:${dayKey(day)}`,
          item.title,
          t('training.nudgeLead', { n: item.durationMin }),
          new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm),
        );
      }
    }
  }

  if (input.timers?.length) {
    for (const tm of input.timers) {
      if (tm.done || tm.paused || tm.endsAt === null) continue;
      push(`timer:${tm.id}:${tm.endsAt}`, `${tm.icon} ${tm.label}`, t('timer.done'), new Date(tm.endsAt));
    }
  }

  return out.sort((a, b) => a.triggerAtMs - b.triggerAtMs).slice(0, 48);
}

/** Collects current stores and plans upcoming OS-local Android notifications. */
export function buildCurrentLocalNotifications(now = new Date()): ScheduledLocalNotification[] {
  const rawDeviceMember = storage.read('fc.deviceMemberId');
  const deviceMember = typeof rawDeviceMember === 'string' && rawDeviceMember.trim() ? new Set([rawDeviceMember]) : undefined;
  const miniApps = miniAppsStore.get();
  return planUpcomingLocalNotifications(
    {
      settings: localNotificationSettingsStore.get(),
      sounds: soundSettings.get(),
      reminders: scopedReminders(remindersStore.get(), miniApps.builtInMembers?.reminders).items,
      remindersSettings: remindersSettingsStore.get(),
      waste: wasteStore.get(),
      wasteSettings: wasteSettingsStore.get(),
      meds: visibleMedications(medsStore.get().medications, miniApps.builtInMembers?.meds, deviceMember),
      birthdays: birthdays.get(),
      birthdaysLeadDays: birthdaySettingsStore.get().leadDays ?? 7,
      timers: timerStore.get().activeTimers,
      training: {
        state: participantTraining(trainingStore.get(), miniApps.builtInMembers?.training, deviceMember && [...deviceMember][0]),
        settings: trainingSettingsStore.get(),
      },
    },
    now,
  );
}
