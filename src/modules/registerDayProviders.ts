/**
 * Registers all built-in Wapp task providers for "Mein Tag" / "My Day"
 * without coupling My Day UI directly to individual Wapp stores.
 */
import '../lib/myday';
import { addDays, dayKey, parseYmd, startOfDay } from '../lib/dates';
import { playSound } from '../lib/sounds';
import { miniAppsStore } from './miniAppsStore';
import { registerDayTaskProvider, type DayTaskItem, type DayTimeBucket } from './dayProviders';
import { movePinboardNoteDue, pinboardNotes, setPinboardNoteDone } from '../lib/pinboard';
import {
  dueDosesForDay,
  medsStore,
  removeMedLog,
  medParticipantAllowed,
  toggleDoseTaken,
  type MedSlot,
  type ScheduledDose,
} from '../lib/meds';
import {
  completePlannedWorkout,
  isFixedOn,
  isPlanItemPaused,
  nextDueDate,
  participantTraining,
  plannedLog,
  removeWorkoutLog,
  trainingSettingsStore,
  trainingStore,
} from '../lib/training';
import { canUndoCleaning, cleaningAssignee, cleaningStore, completeCleaningTask, isOnPlan, undoCleaningLog } from '../lib/cleaning';
import { canUndoPetCare, petSlots, petTaskKind, petsStore, scopedPets, undoPetCareLog } from '../lib/pets';
import { completeReminderItem, remindersStore, scopedReminders, undoReminderLog } from '../lib/reminders';
import { collectionsInRange, toggleWastePutOut, wasteStore } from '../lib/waste';
import { schoolExtrasStore, toggleSchoolHomework } from '../lib/schoolExtras';
import { studyStore, toggleStudyDeadlineDone } from '../lib/study';
import { bookedCareIds, completeHealthCheckup, healthStore, isHealthHidden, toggleHealthAppointmentDone } from '../lib/health';
import { healthPinStore } from '../lib/healthPin';
import { requestPetTask } from '../lib/petNav';
import { t } from '../i18n';

function slotToBucket(slot: MedSlot): DayTimeBucket {
  if (slot === 'morning') return 'morning';
  if (slot === 'noon') return 'day';
  return 'evening';
}

function hmToBucket(time?: string): DayTimeBucket {
  if (!time) return 'anytime';
  const h = Number(time.split(':')[0]);
  if (!Number.isFinite(h)) return 'anytime';
  if (h < 12) return 'morning';
  if (h < 17) return 'day';
  return 'evening';
}

function matchesViewedDay(dueDate: string, ymd: string, todayYmd: string): boolean {
  if (ymd === todayYmd) return dueDate <= ymd;
  return dueDate === ymd;
}

/* ----------------------------------------------------- 1. Pinboard due sticky notes */

registerDayTaskProvider({
  source: 'pinboard',
  moduleId: 'pinboard',
  subscribe: (fn) => pinboardNotes.subscribe(fn),
  getSnapshot: () => pinboardNotes.get(),
  collect: ({ ymd, todayYmd }) => {
    const items = pinboardNotes.get();
    const out: DayTaskItem[] = [];
    for (const note of items) {
      if (!note.text.trim() || !note.due) continue;
      if (note.done) {
        const doneYmd = note.doneAt ? dayKey(new Date(note.doneAt)) : note.due;
        if (doneYmd !== ymd) continue;
      } else {
        if (!matchesViewedDay(note.due, ymd, todayYmd)) continue;
      }
      out.push({
        id: `pinboard:${note.id}`,
        source: 'pinboard',
        moduleId: 'pinboard',
        title: note.text.trim(),
        subtitle: t('nav.pinboard'),
        iconName: 'pinboard',
        emoji: '📌',
        dueDate: note.due,
        bucket: 'anytime',
        overdue: !note.done && note.due < ymd,
        done: note.done,
        doneAt: note.doneAt,
        memberIds: note.memberIds,
        canMoveDate: true,
        complete: () => {
          if (!setPinboardNoteDone(note.id, true)) return false;
          return () => {
            setPinboardNoteDone(note.id, false);
          };
        },
        undo: () => {
          setPinboardNoteDone(note.id, false);
        },
        moveToDate: (nextYmd) => {
          movePinboardNoteDue(note.id, nextYmd);
        },
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 2. Medications */

// A delayed check must never toggle a newer dose off or follow a reassigned medication.
function recordDoses(doses: ScheduledDose[], ymd: string) {
  const state = medsStore.get();
  const allowed = miniAppsStore.get().builtInMembers?.meds;
  const pending = doses.filter((d) => !d.log);
  if (
    !pending.length ||
    pending.some(
      (d) =>
        !state.medications.some(
          (m) =>
            m.id === d.med.id &&
            m.active &&
            m.memberId === d.med.memberId &&
            m.schedule === d.med.schedule &&
            medParticipantAllowed(m.memberId, allowed),
        ),
    )
  )
    return false;
  const recorded: string[] = [];
  for (const d of pending) {
    const same = (l: { medId: string; date: string; slot: string }) => l.medId === d.med.id && l.date === ymd && l.slot === d.slot;
    if (medsStore.get().logs.some(same)) continue;
    if (toggleDoseTaken(d.med.id, ymd, d.slot)) {
      const log = medsStore.get().logs.find(same);
      if (log) recorded.push(log.id);
    }
  }
  if (!recorded.length) return false;
  playSound('todoDone');
  return () => {
    for (const id of recorded) removeMedLog(id);
  };
}

registerDayTaskProvider({
  source: 'meds',
  moduleId: 'meds',
  subscribe: (fn) => medsStore.subscribe(fn),
  getSnapshot: () => medsStore.get(),
  collect: ({ date, ymd, groupMeds, singlePersonSelected }) => {
    const state = medsStore.get();
    const allowed = miniAppsStore.get().builtInMembers?.meds;
    const active = state.medications.filter((m) => m.active && (!allowed || (!!m.memberId && allowed.includes(m.memberId))));
    const doses = dueDosesForDay(active, state.logs, date);
    if (doses.length === 0) return [];
    const discreet = singlePersonSelected !== true;

    if (groupMeds !== false || discreet) {
      const groups = new Map<string, ScheduledDose[]>();
      for (const d of doses) {
        const key = `${d.med.memberId ?? ''}|${d.slot}`;
        const list = groups.get(key);
        if (list) list.push(d);
        else groups.set(key, [d]);
      }
      const out: DayTaskItem[] = [];
      for (const [key, list] of groups) {
        const first = list[0];
        const allDone = list.every((d) => Boolean(d.log));
        const slotLabel = t(`meds.slots.${first.slot}`);
        const names = list.map((d) => (d.med.dosage ? `${d.med.name} (${d.med.dosage})` : d.med.name)).join(' · ');
        const title = discreet
          ? `${slotLabel} · ${t('meds.discreetDose')}`
          : list.length === 1
            ? first.med.name
            : `${slotLabel} · ${t('myday.medsCount', { n: list.length })}`;
        const subtitle = discreet
          ? t('myday.medsCount', { n: list.length })
          : list.length === 1
            ? [slotLabel, first.med.dosage].filter(Boolean).join(' · ')
            : names;
        const memberIds = first.med.memberId ? [first.med.memberId] : [];
        out.push({
          id: `meds:slot:${key}:${ymd}`,
          source: 'meds',
          moduleId: 'meds',
          title,
          subtitle,
          iconName: 'meds',
          emoji: '💊',
          dueDate: ymd,
          time: first.time,
          bucket: slotToBucket(first.slot),
          overdue: false,
          done: allDone,
          doneAt: allDone ? Math.max(...list.map((d) => d.log?.takenAt ?? 0)) : undefined,
          memberIds,
          complete: () => recordDoses(list, ymd),
          undo: () => {
            for (const d of list) if (d.log) removeMedLog(d.log.id);
          },
        });
      }
      return out;
    }

    return doses.map((d) => {
      const slotLabel = t(`meds.slots.${d.slot}`);
      return {
        id: `meds:${d.med.id}:${d.slot}:${ymd}`,
        source: 'meds',
        moduleId: 'meds',
        title: d.med.name,
        subtitle: [slotLabel, d.med.dosage].filter(Boolean).join(' · '),
        iconName: 'meds',
        emoji: '💊',
        dueDate: ymd,
        time: d.time,
        bucket: slotToBucket(d.slot),
        overdue: false,
        done: Boolean(d.log),
        doneAt: d.log?.takenAt,
        memberIds: d.med.memberId ? [d.med.memberId] : [],
        complete: () => recordDoses([d], ymd),
        undo: () => {
          if (d.log) removeMedLog(d.log.id);
        },
      };
    });
  },
});

/* ----------------------------------------------------- 3. Training */

let trainingDay: [unknown, unknown] = [undefined, undefined];
/** a new reference only when plan, entries or the pause changed */
function trainingDaySnapshot() {
  const now: [unknown, unknown] = [trainingStore.get(), trainingSettingsStore.get()];
  if (now.some((v, i) => v !== trainingDay[i])) trainingDay = now;
  return trainingDay;
}

registerDayTaskProvider({
  source: 'training',
  moduleId: 'training',
  subscribe: (fn) => {
    const stops = [trainingStore.subscribe(fn), trainingSettingsStore.subscribe(fn)];
    return () => stops.forEach((stop) => stop());
  },
  getSnapshot: trainingDaySnapshot,
  collect: ({ date, ymd, todayYmd }) => {
    const allowed = miniAppsStore.get().builtInMembers?.training;
    const state = participantTraining(trainingStore.get(), allowed);
    const settings = trainingSettingsStore.get();
    const today = parseYmd(todayYmd);
    // "Any day" items show up on the day they are next due, and stay visible once done.
    const planned = state.plan.filter(
      (p) =>
        !isPlanItemPaused(p, settings) &&
        (isFixedOn(p, date) || plannedLog(state.logs, p, ymd) || (p.perWeek && dayKey(nextDueDate(p, state.logs, today)) === ymd)),
    );
    const out: DayTaskItem[] = [];

    for (const item of planned) {
      const existingLog = plannedLog(state.logs, item, ymd);
      out.push({
        id: `training:${item.id}:${ymd}`,
        source: 'training',
        moduleId: 'training',
        title: item.title,
        subtitle: item.durationMin ? `${item.durationMin} min` : t('nav.training'),
        iconName: 'training',
        emoji: '🏋️',
        dueDate: ymd,
        bucket: 'day',
        overdue: false,
        done: Boolean(existingLog),
        doneAt: existingLog?.loggedAt,
        memberIds: item.memberId ? [item.memberId] : [],
        complete: () => {
          if (ymd > todayYmd || existingLog) return false;
          const saved = completePlannedWorkout(item, ymd);
          if (!saved) return false;
          playSound('todoDone');
          return () => {
            removeWorkoutLog(saved.id);
          };
        },
        undo: existingLog
          ? () => {
              removeWorkoutLog(existingLog.id);
            }
          : undefined,
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 4. Cleaning */

registerDayTaskProvider({
  source: 'cleaning',
  moduleId: 'cleaning',
  subscribe: (fn) => cleaningStore.subscribe(fn),
  getSnapshot: () => cleaningStore.get(),
  collect: ({ date, ymd, todayYmd, memberIds: allMemberIds }) => {
    const state = cleaningStore.get();
    const allowed = miniAppsStore.get().builtInMembers?.cleaning;
    if (allowed?.length === 0) return [];
    const activeMembers = allowed ? allMemberIds.filter((id) => allowed.includes(id)) : [...allMemberIds];
    const out: DayTaskItem[] = [];
    const seenTaskIds = new Set<string>();

    // Completed logs on the viewed day
    for (const log of state.logs) {
      if (log.date !== ymd) continue;
      const task = state.tasks.find((x) => x.id === log.taskId);
      const assignee = log.memberId && log.memberId !== 'household' ? [log.memberId] : [];
      seenTaskIds.add(log.taskId);
      out.push({
        id: `cleaning:done:${log.id}`,
        source: 'cleaning',
        moduleId: 'cleaning',
        title: log.taskTitle,
        subtitle: t('nav.cleaning'),
        iconName: 'cleaning',
        emoji: '🧽',
        dueDate: ymd,
        bucket: 'anytime',
        overdue: false,
        done: true,
        doneAt: log.completedAt,
        memberIds: assignee,
        complete: () => false,
        undo:
          task && canUndoCleaning(state, log)
            ? () => {
                undoCleaningLog(log.id);
              }
            : undefined,
      });
    }

    // Open due tasks
    for (const task of state.tasks) {
      if (!isOnPlan(task) || (seenTaskIds.has(task.id) && !task.noticedAt)) continue;
      if (!matchesViewedDay(task.dueDate, ymd, todayYmd)) continue;
      const assignee = cleaningAssignee(task);
      if (allowed && assignee && !allowed.includes(assignee)) continue;
      const stepsHint = task.steps.length > 0 ? `${task.stepsDone.length}/${task.steps.length}` : undefined;
      out.push({
        id: `cleaning:${task.id}:${task.dueDate}`,
        source: 'cleaning',
        moduleId: 'cleaning',
        title: task.title,
        subtitle: stepsHint ? `${t('nav.cleaning')} · ${stepsHint}` : t('nav.cleaning'),
        iconName: 'cleaning',
        emoji: '🧽',
        dueDate: task.dueDate,
        bucket: 'anytime',
        // the cleaning plan never scolds: it may be done later, so it is not late here either
        overdue: false,
        done: false,
        memberIds: assignee ? [assignee] : [],
        complete: (actorMemberId) => {
          const who =
            actorMemberId && activeMembers.includes(actorMemberId)
              ? actorMemberId
              : assignee && activeMembers.includes(assignee)
                ? assignee
                : (activeMembers[0] ?? 'household');
          const log = completeCleaningTask(task.id, who, activeMembers, date, task);
          if (!log) return false;
          playSound('todoDone');
          return () => {
            undoCleaningLog(log.id);
          };
        },
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 5. Pets */

registerDayTaskProvider({
  source: 'pets',
  moduleId: 'pets',
  subscribe: (fn) => petsStore.subscribe(fn),
  getSnapshot: () => petsStore.get(),
  collect: ({ ymd, todayYmd }) => {
    const state = scopedPets(petsStore.get(), miniAppsStore.get().builtInMembers?.pets);
    const petById = new Map(state.pets.map((p) => [p.id, p]));
    const out: DayTaskItem[] = [];
    const seenTaskIds = new Set<string>();

    for (const log of state.logs) {
      // walks are a record, not a task
      if (log.date !== ymd || log.walk) continue;
      const pet = petById.get(log.petId);
      seenTaskIds.add(log.taskId);
      out.push({
        id: `pets:done:${log.id}`,
        source: 'pets',
        moduleId: 'pets',
        title: log.title + (log.slot ? ' · ' + t(`pets.${log.slot}`) : ''),
        subtitle: pet?.name ?? log.petName ?? t('nav.pets'),
        iconName: 'pets',
        emoji: '🐾',
        dueDate: ymd,
        bucket: 'anytime',
        overdue: false,
        done: true,
        doneAt: log.completedAt,
        memberIds: log.confirmedActor && log.memberId ? [log.memberId] : [],
        complete: () => false,
        undo: canUndoPetCare(state, log)
          ? () => {
              undoPetCareLog(log.id);
            }
          : undefined,
      });
    }

    for (const task of state.tasks) {
      if (!task.active || (task.endDate && task.endDate < ymd) || (task.interval !== 'twiceDaily' && seenTaskIds.has(task.id))) continue;
      const slots = petSlots(state.logs, task.id, ymd);
      const nextSlot = slots.ambiguous
        ? t('pets.checkHistory')
        : slots.morning
          ? t('pets.evening')
          : slots.evening
            ? t('pets.morning')
            : t('pets.intervals.twiceDaily');
      if (!matchesViewedDay(task.dueDate, ymd, todayYmd)) continue;
      const pet = petById.get(task.petId);
      const who = task.memberId ?? pet?.memberId;
      out.push({
        id: `pets:${task.id}:${task.dueDate}:${slots.entries.length}`,
        review: () => requestPetTask(task.id),
        source: 'pets',
        moduleId: 'pets',
        title: task.title + (task.interval === 'twiceDaily' ? ' · ' + nextSlot : ''),
        subtitle: (pet?.name ?? t('nav.pets')) + (task.time ? ` · ${task.time}` : ''),
        iconName: 'pets',
        emoji: '🐾',
        dueDate: task.dueDate,
        bucket: 'anytime',
        // yesterday's meal cannot be made up for
        overdue: task.dueDate < ymd && !['feed', 'water'].includes(petTaskKind(task)),
        done: false,
        memberIds: who ? [who] : [],
        complete: () => false,
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 6. Reminders */

registerDayTaskProvider({
  source: 'reminders',
  moduleId: 'reminders',
  subscribe: (fn) => remindersStore.subscribe(fn),
  getSnapshot: () => remindersStore.get(),
  collect: ({ date, ymd, todayYmd }) => {
    const state = scopedReminders(remindersStore.get(), miniAppsStore.get().builtInMembers?.reminders);
    const entityById = new Map(state.entities.map((e) => [e.id, e]));
    const out: DayTaskItem[] = [];
    const seenIds = new Set<string>();

    for (const log of state.logs) {
      if (log.date !== ymd) continue;
      seenIds.add(log.itemId);
      out.push({
        id: `reminders:done:${log.id}`,
        source: 'reminders',
        moduleId: 'reminders',
        title: log.title,
        subtitle: log.entityName || t('nav.reminders'),
        iconName: 'reminders',
        emoji: '🔔',
        dueDate: ymd,
        bucket: 'anytime',
        overdue: false,
        done: true,
        doneAt: log.completedAt,
        memberIds: log.memberId ? [log.memberId] : [],
        complete: () => false,
        undo: () => {
          undoReminderLog(log.id);
        },
      });
    }

    for (const item of state.items) {
      if (!item.active || seenIds.has(item.id)) continue;
      if (!matchesViewedDay(item.dueDate, ymd, todayYmd)) continue;
      const entity = entityById.get(item.entityId);
      const who = item.memberId ?? entity?.memberId;
      out.push({
        id: `reminders:${item.id}:${item.dueDate}`,
        source: 'reminders',
        moduleId: 'reminders',
        title: item.title,
        subtitle: entity?.name ?? t('nav.reminders'),
        iconName: 'reminders',
        emoji: '🔔',
        dueDate: item.dueDate,
        bucket: 'anytime',
        overdue: item.dueDate < ymd,
        done: false,
        memberIds: who ? [who] : [],
        complete: () => {
          const log = completeReminderItem(item.id, date, item);
          if (!log) return false;
          playSound('todoDone');
          return () => {
            undoReminderLog(log.id);
          };
        },
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 7. Waste (put bin out) */

registerDayTaskProvider({
  source: 'waste',
  moduleId: 'waste',
  subscribe: (fn) => wasteStore.subscribe(fn),
  getSnapshot: () => wasteStore.get(),
  collect: ({ date, ymd }) => {
    const state = wasteStore.get();
    const start = startOfDay(date);
    const tomorrowYmd = dayKey(addDays(start, 1));
    // Collections today (morning check) and tomorrow (evening put-out!)
    const cols = collectionsInRange(state, { start, end: addDays(start, 2) });
    const out: DayTaskItem[] = [];

    for (const col of cols) {
      const isTomorrow = col.date === tomorrowYmd;
      const isToday = col.date === ymd;
      if (!isToday && !isTomorrow) continue;
      out.push({
        id: `waste:${col.bin.id}:${col.date}`,
        source: 'waste',
        moduleId: 'waste',
        title: t('myday.wastePutOut', { bin: col.bin.name }),
        subtitle: isTomorrow ? t('myday.wasteTomorrow') : t('myday.wasteToday'),
        iconName: 'waste',
        emoji: '🗑️',
        dueDate: ymd,
        bucket: isTomorrow ? 'evening' : 'morning',
        overdue: false,
        done: col.putOut,
        doneAt: col.putOutAt ? Date.parse(col.putOutAt) : undefined,
        memberIds: col.bin.memberId ? [col.bin.memberId] : [],
        objectColor: col.bin.color,
        complete: () => {
          if (col.putOut) return false;
          toggleWastePutOut(col.bin.id, col.date);
          playSound('todoDone');
          return () => {
            toggleWastePutOut(col.bin.id, col.date);
          };
        },
        undo: col.putOut
          ? () => {
              toggleWastePutOut(col.bin.id, col.date);
            }
          : undefined,
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 8. School homework */

registerDayTaskProvider({
  source: 'timetable',
  moduleId: 'timetable',
  subscribe: (fn) => schoolExtrasStore.subscribe(fn),
  getSnapshot: () => schoolExtrasStore.get(),
  collect: ({ ymd, todayYmd }) => {
    const state = schoolExtrasStore.get();
    const out: DayTaskItem[] = [];
    for (const hw of state.homework) {
      if (!hw.title.trim()) continue;
      if (hw.done) {
        if (hw.dueDate !== ymd) continue;
      } else if (!matchesViewedDay(hw.dueDate, ymd, todayYmd)) {
        continue;
      }
      out.push({
        id: `school:hw:${hw.id}`,
        source: 'timetable',
        moduleId: 'timetable',
        title: hw.title,
        subtitle: t('myday.sourceSchool'),
        iconName: 'timetable',
        emoji: '🎒',
        dueDate: hw.dueDate,
        bucket: 'day',
        overdue: !hw.done && hw.dueDate < ymd,
        done: hw.done,
        memberIds: hw.memberId ? [hw.memberId] : [],
        complete: () => {
          if (hw.done) return false;
          toggleSchoolHomework(hw.id);
          playSound('todoDone');
          return () => {
            toggleSchoolHomework(hw.id);
          };
        },
        undo: hw.done
          ? () => {
              toggleSchoolHomework(hw.id);
            }
          : undefined,
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 9. Study deadlines */

registerDayTaskProvider({
  source: 'study',
  moduleId: 'study',
  subscribe: (fn) => studyStore.subscribe(fn),
  getSnapshot: () => studyStore.get(),
  collect: ({ ymd, todayYmd }) => {
    const state = studyStore.get();
    const allowed = miniAppsStore.get().builtInMembers?.study;
    const out: DayTaskItem[] = [];
    for (const dl of state.deadlines) {
      if (!dl.title.trim()) continue;
      if (allowed && (!dl.memberId || !allowed.includes(dl.memberId))) continue;
      if (dl.done) {
        if (dl.date !== ymd) continue;
      } else if (!matchesViewedDay(dl.date, ymd, todayYmd)) {
        continue;
      }
      out.push({
        id: `study:dl:${dl.id}`,
        source: 'study',
        moduleId: 'study',
        title: dl.title,
        subtitle: t('nav.study'),
        iconName: 'study',
        emoji: '🎓',
        dueDate: dl.date,
        time: dl.time,
        bucket: hmToBucket(dl.time),
        overdue: !dl.done && dl.date < ymd,
        done: dl.done,
        memberIds: dl.memberId ? [dl.memberId] : [],
        complete: () => {
          if (dl.done) return false;
          toggleStudyDeadlineDone(dl.id);
          playSound('todoDone');
          return () => {
            toggleStudyDeadlineDone(dl.id);
          };
        },
        undo: dl.done
          ? () => {
              toggleStudyDeadlineDone(dl.id);
            }
          : undefined,
      });
    }
    return out;
  },
});

/* ----------------------------------------------------- 10. Health (confidential opt-in) */

let healthSnapshot: { state: unknown; pins: unknown } | undefined;
function healthDaySnapshot() {
  const state = healthStore.get();
  const pins = healthPinStore.get();
  if (healthSnapshot?.state !== state || healthSnapshot.pins !== pins) healthSnapshot = { state, pins };
  return healthSnapshot;
}

registerDayTaskProvider({
  source: 'health',
  moduleId: 'health',
  confidential: true,
  subscribe: (fn) => {
    const u1 = healthStore.subscribe(fn);
    const u2 = healthPinStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: healthDaySnapshot,
  collect: ({ date, ymd, todayYmd }) => {
    const state = healthStore.get();
    const booked = bookedCareIds(state);
    const allowed = miniAppsStore.get().builtInMembers?.health;
    const out: DayTaskItem[] = [];

    for (const apt of state.appointments) {
      if (allowed && !allowed.includes(apt.memberId)) continue;
      if (apt.done) {
        if (apt.date !== ymd) continue;
      } else if (!matchesViewedDay(apt.date, ymd, todayYmd)) {
        continue;
      }
      out.push({
        id: `health:apt:${apt.id}`,
        source: 'health',
        moduleId: 'health',
        // With a PIN the title would tell what the closed record keeps.
        title: isHealthHidden(apt) ? t('health.privateAppointment') : apt.title,
        subtitle: (!isHealthHidden(apt) && apt.doctor) || t('nav.health'),
        iconName: 'health',
        emoji: '🩺',
        dueDate: apt.date,
        time: apt.time,
        bucket: hmToBucket(apt.time),
        overdue: !apt.done && apt.date < ymd,
        done: Boolean(apt.done),
        memberIds: [apt.memberId],
        confidential: true,
        complete: () => {
          if (apt.done) return false;
          toggleHealthAppointmentDone(apt.id);
          playSound('todoDone');
          return () => {
            toggleHealthAppointmentDone(apt.id);
          };
        },
        undo: apt.done
          ? () => {
              toggleHealthAppointmentDone(apt.id);
            }
          : undefined,
      });
    }

    for (const chk of state.checkups) {
      if (booked.has(chk.id) || (allowed && !allowed.includes(chk.memberId))) continue;
      if (!matchesViewedDay(chk.dueDate, ymd, todayYmd)) continue;
      out.push({
        id: `health:chk:${chk.id}:${chk.dueDate}`,
        source: 'health',
        moduleId: 'health',
        title: isHealthHidden(chk) ? t('health.privateAppointment') : chk.title,
        subtitle: t('nav.health'),
        iconName: 'health',
        emoji: '🩺',
        dueDate: chk.dueDate,
        bucket: 'anytime',
        overdue: chk.dueDate < ymd,
        done: false,
        memberIds: [chk.memberId],
        confidential: true,
        complete: () => {
          const undo = completeHealthCheckup(chk.id, date);
          playSound('todoDone');
          return undo;
        },
      });
    }
    return out;
  },
});
