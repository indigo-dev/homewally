import { requestWasteView } from '../lib/wasteNav';
import { requestWeatherDetail } from '../lib/weatherNav';
import { pilotItem } from '../lib/familyShopping';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useStore } from '../store';
import { shoppingSaved, BUILTIN, useShopping } from '../lib/shopping';
import { usePinboardNotes } from '../lib/pinboard';
import { schoolFreeMap, useLocalEvents } from '../lib/localEvents';
import { useBirthdays } from '../lib/birthdays';
import { cleaningMembers, cleaningStore, completeCleaningTask, noteCleaning, undoCleaningLog } from '../lib/cleaning';
import { presenceStore, setPresence } from '../lib/presence';
import { requestCleaningView } from '../lib/cleaningNav';
import { completeReminderItem, remindersStore, scopedReminders, undoReminderLog } from '../lib/reminders';
import { reviewReminderCommand, type ReminderDraft } from './reminderDraft';
import { SNOOZE_MINUTES } from '../lib/reminderSnooze';
import { completePetCareTask, findPetCareTaskByQuery, petSlots, petsStore, scopedPets, undoPetCareLog } from '../lib/pets';
import { requestPetTask, requestPetView } from '../lib/petNav';
import { useWeatherSettings } from '../lib/weather';
import { requestCalendar } from '../lib/calendarNav';
import { requestTimetable } from '../lib/timetableNav';
import { requestTraining } from '../lib/trainingNav';
import { requestStudy } from '../lib/studyNav';
import { requestGame } from '../lib/gamesNav';
import { useGamesSettings } from '../games/store';
import { clearTimer, startTimerIfFree } from '../timer/store';
import { useMiniApps } from '../modules/miniAppsStore';
import { pickLocalized } from '../modules/manifest';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, toMiniAppModuleId } from '../modules/registry';
import { addDays, dayKey, fmt, startOfDay } from '../lib/dates';
import { holidayMarks, loadHolidays, type Holiday } from '../lib/holidays';
import { subjectMap } from '../lib/school';
import { SCHOOL_LOOKAHEAD, schoolOffReason } from '../lib/schoolDay';
import {
  addSchoolHomework,
  isSchoolFeatureEnabled,
  removeSchoolHomework,
  schoolExtrasStore,
  schoolSettingsStore,
} from '../lib/schoolExtras';
import { planHomework, taughtSubjects, type HomeworkPlan } from './homework';
import { MODULES, type ModuleId } from '../components/ModuleNav';
import { OverlayToast } from '../components/OverlayToast';
import { buildPrompt, parseCommand, isEmpty, resolveGameFromText, type Command } from './command';
import { connectLive } from './liveSession';
import { searchRecipes, draftMeal, commitMeal } from './liveMeals';
import { applyCommand, shoppingForCommand, findInstalledApp, joinAnd, missingWho, resolveShowMembers, type Applied } from './apply';
import {
  CleaningAnswer,
  DeparturesAnswer,
  EventsAnswer,
  HealthAnswer,
  HighscoresAnswer,
  PetsAnswer,
  RemindersAnswer,
  RouteAnswer,
  ShoppingAnswer,
  TimetableAnswer,
  TodosAnswer,
  WeatherAnswer,
} from './answers';
import { activeApiKey, isVoiceConfigured, updateVoiceSettings, useVoiceSettings } from './settings';
import './voice.css';
import { locale, t, useLanguage } from '../i18n';

import { capabilities } from '../native/platform';
import { getApps, launchApp, onAppsChanged, openAndroidSettings, type InstalledApp } from '../native/launcher';
import { consumePendingAssist, onAndroidAssist, onWakeWord, setWakeWordPaused } from '../native/wakeword';
import { useTapOrLongPress } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { requestFinanceTab } from '../lib/financeNav';
import { requestPrepTarget } from '../lib/prepNav';
import { requestMedView } from '../lib/medsNav';
import { requestFlatshareView } from '../lib/flatshareNav';
import { requestDashboardPage, requestDashboardScreen } from '../lib/dashboardNav';
import { isMedFeatureEnabled, medsStore } from '../lib/meds';

type Phase =
  | { s: 'idle' }
  | { s: 'listening' }
  | { s: 'typing' }
  | { s: 'thinking' }
  | { s: 'result'; cmd: Command; applied: Applied; undone?: boolean; shown?: string }
  | { s: 'error'; message: string; settings?: boolean; appSettings?: boolean };

/** how long the "Hey Wally on/off" confirmation pill stays visible above the FAB */
const WAKE_TOAST_MS = 2_500;
const DRAFT_TTL_MS = 120_000;
/** Holidays are usually on the device already; a slow network must not hold up the conversation. */
const HOLIDAY_WAIT_MS = 3_000;

const MicIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

const WakeWaveIcon = () => (
  <svg
    className="voice-wave-svg"
    viewBox="0 0 24 24"
    width="26"
    height="26"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden
  >
    <line x1="4" y1="10" x2="4" y2="14" />
    <line x1="8" y1="7" x2="8" y2="17" />
    <line x1="12" y1="4.5" x2="12" y2="19.5" />
    <line x1="16" y1="7" x2="16" y2="17" />
    <line x1="20" y1="10" x2="20" y2="14" />
  </svg>
);

const fromYmd = (s: string) => new Date(`${s}T00:00`);

/** Always reachable microphone button plus the card that shows what was understood and done. */
export function VoiceButton({
  backRef,
  wakeStarted,
  healthProfile,
  onOpenModule,
  onOpenWappStore,
  onStartScreensaver,
  onStopScreensaver,
  onSettings,
  onWakeActivity,
  onActiveChange,
  wakeQuiet = false,
  wakeTestActive = false,
  wakeError = null,
  onDismissWakeError,
}: {
  backRef: RefObject<(() => void) | null>;
  wakeStarted: boolean;
  onOpenModule: (id: ModuleId) => void;
  onOpenWappStore: () => void;
  /** starts the photo frame screensaver; returns true if it opened or false if setup is needed */
  onStartScreensaver?: () => boolean;
  /** closes the photo frame screensaver and wakes the display */
  onStopScreensaver?: () => void;
  onSettings: () => void;
  onWakeActivity?: () => void;
  onActiveChange?: (active: boolean) => void;
  healthProfile?: string | null;
  wakeQuiet?: boolean;
  wakeTestActive?: boolean;
  wakeError?: 'permission' | 'failed' | null;
  onDismissWakeError?: () => void;
}) {
  const voice = useVoiceSettings();
  const voiceKey = isVoiceConfigured(voice) ? activeApiKey(voice) : '';

  const { members, memberById, settings, selectMembers, deviceMemberId, school, paint } = useStore();
  const shop = useShopping();
  const pinboard = usePinboardNotes();
  const localCal = useLocalEvents();
  const bdays = useBirthdays();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const { places } = useWeatherSettings();
  const [phase, setPhase] = useState<Phase>({ s: 'idle' });
  const [typed, setTyped] = useState('');
  const [transcript, setTranscript] = useState('');
  const [summary, setSummary] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [mic, setMic] = useState(false);
  const session = useRef<AbortController | null>(null);
  const [sendText, setSendText] = useState<((text: string) => boolean) | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const keepAlive = useRef<() => void>(() => {});
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const draft = useRef<ReturnType<typeof draftMeal> | null>(null);
  const undo = useRef<(() => void) | undefined>(undefined);
  const answers = useRef<((text: string) => void) | null>(null);
  const [answerKey, nextAnswer] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const revision = useRef(0);
  const userTurn = useRef(0);
  const draftTurn = useRef(0);
  const reminderDraft = useRef<ReminderDraft | null>(null);
  const [denied, setDenied] = useState(false);
  const [preview, setPreview] = useState<ReturnType<typeof draftMeal> | null>(null);
  const [wakeToast, setWakeToast] = useState<string | null>(null);
  const wakeToastTimer = useRef<number | undefined>(undefined);
  const confirmWake = useRef(false);
  const installedAppsRef = useRef<InstalledApp[]>([]);

  // keep lightweight list of installed Android apps (without icons) ready for voice launching
  useEffect(() => {
    if (!capabilities.appLauncher || !voiceKey) return;
    let cancelled = false;
    const load = () => {
      void getApps(false)
        .then((list) => {
          if (!cancelled) installedAppsRef.current = list;
        })
        .catch(() => {});
    };
    load();
    const unsub = onAppsChanged(load);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [voiceKey]);

  const showWakeToast = useCallback((msg: string) => {
    window.clearTimeout(wakeToastTimer.current);
    setWakeToast(msg);
    wakeToastTimer.current = window.setTimeout(() => setWakeToast(null), WAKE_TOAST_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(wakeToastTimer.current), []);

  const endSession = useCallback(
    (keepDraft: boolean) => {
      session.current?.abort();
      session.current = null;
      setSendText(null);
      clearTimeout(timeout.current);
      answers.current?.('Conversation closed');
      answers.current = null;
      draft.current = null;
      reminderDraft.current = null;
      undo.current = undefined;
      setCanUndo(false);
      setPreview(null);
      setTranscript('');
      setSummary('');
      setMic(false);
      setSpeaking(false);
      setPhase({ s: 'idle' });
      if (!keepDraft) setTyped('');
      onDismissWakeError?.();
    },
    [onDismissWakeError],
  );
  const close = useCallback(() => endSession(false), [endSession]);
  const hasDraft = typed.length > 0;
  useEffect(() => {
    if (!hasDraft || (phase.s !== 'idle' && phase.s !== 'error')) return;
    const timer = window.setTimeout(() => setTyped(''), DRAFT_TTL_MS);
    return () => window.clearTimeout(timer);
  }, [hasDraft, phase.s]);

  const effectivePhase = useMemo<Phase>(
    () =>
      phase.s === 'idle' && wakeError
        ? {
            s: 'error',
            message: wakeError === 'permission' ? t('voice.wakePermDenied') : t('voice.wakeStartFailed'),
            settings: wakeError === 'failed',
            appSettings: wakeError === 'permission' && capabilities.wakeWord,
          }
        : phase,
    [phase, wakeError],
  );

  // report active voice session to App so auto-sleep never fires mid-command
  useEffect(() => {
    onActiveChange?.(effectivePhase.s !== 'idle');
  }, [effectivePhase.s, onActiveChange]);

  // pause native wake-word audio capture while WebView records a command or TTS is speaking
  const micBusy = effectivePhase.s !== 'idle' && effectivePhase.s !== 'error';
  useEffect(() => {
    if (!capabilities.wakeWord) return;
    setWakeWordPaused(micBusy);
  }, [micBusy]);
  useEffect(() => () => setWakeWordPaused(false), []);

  const open = effectivePhase.s !== 'idle';
  useLayoutEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const trigger = fab.current;
    card.current?.focus({ preventScroll: true });
    return () => {
      const target = previous instanceof HTMLElement && previous !== document.body && previous.isConnected ? previous : trigger;
      target?.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    backRef.current = close;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      backRef.current = null;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, close, backRef]);

  const speak = useCallback((text: string) => {
    answers.current?.(text);
  }, []);
  useEffect(
    () => () => {
      session.current?.abort();
      clearTimeout(timeout.current);
      answers.current?.('Conversation closed');
    },
    [],
  );
  useEffect(() => {
    const hide = () => {
      if (document.hidden) close();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', close);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', close);
    };
  }, [close]);
  const lang = useLanguage();
  const conversationLanguage = voice.conversationLanguage === 'auto' ? lang : voice.conversationLanguage;
  const moduleLabel = (id: ModuleId) => {
    if (isMiniAppModuleId(id)) {
      const extId = miniAppIdOf(id);
      const ext = miniApps.installed.find((m) => m.manifest.id === extId);
      if (ext) return pickLocalized(ext.manifest.name, ext.manifest.id, lang);
    }
    return MODULES.find((m) => m.id === id)?.label ?? id;
  };

  const timetableOn = isAnyModuleEnabled('timetable', settings.schoolEnabled, games.enabled, miniApps);
  /** spoken homework → entries with the next lesson as due date, or what has to be asked first */
  const matchHomework = async (cmd: Command) => {
    if (!timetableOn) return { clarify: t('voice.moduleOff', { module: moduleLabel('timetable') }) };
    if (!isSchoolFeatureEnabled(schoolSettingsStore.get(), 'tasks')) return { clarify: t('voice.homeworkOff') };
    const now = new Date();
    const range = { start: startOfDay(now), end: addDays(startOfDay(now), SCHOOL_LOOKAHEAD + 1) };
    const { region } = settings.holidays;
    const years = [...new Set([range.start.getFullYear(), range.end.getFullYear()])];
    const holidays: Holiday[] = region
      ? await Promise.race([
          loadHolidays(region, years).catch(() => []),
          new Promise<Holiday[]>((resolve) => window.setTimeout(() => resolve([]), HOLIDAY_WAIT_MS)),
        ])
      : [];
    const marks = holidayMarks(holidays, settings.holidays, range);
    const free = schoolFreeMap(localCal.events, range, settings.localCalendarEnabled);
    return planHomework(cmd.addHomework, {
      members,
      subjects: subjectMap(school, paint),
      now,
      offOn: (kid, date) => schoolOffReason(kid, date, marks, free),
      dayOverrides: schoolExtrasStore.get().dayOverrides,
      deviceMemberId,
    });
  };

  /** carries out a complete command: changes, screen, answers */
  const finish = async (cmd: Command, homework: HomeworkPlan[] = []) => {
    const origin = session.current;
    const applied = applyCommand(cmd, {
      ...shoppingForCommand(),
      members,
      todos: pinboard.notes,
      upsertTodo: pinboard.upsert,
      removeTodo: pinboard.remove,
      homework,
      addHomework: (entry) => addSchoolHomework({ ...entry, showInCalendar: true }),
      removeHomework: removeSchoolHomework,
      localCalendarEnabled: settings.localCalendarEnabled,
      localEvents: localCal.events,
      upsertLocalEvent: localCal.upsert,
      removeLocalEvent: localCal.remove,
      birthdaysCalendarEnabled: isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps),
      birthdays: bdays.birthdays,
      upsertBirthday: bdays.upsert,
      removeBirthday: bdays.remove,
      startTimer: startTimerIfFree,
      cancelTimer: clearTimer,
      cleaningEnabled: isAnyModuleEnabled('cleaning', settings.schoolEnabled, games.enabled, miniApps),
      cleaningTasks: cleaningStore.get().tasks,
      cleaningMembers: cleaningMembers(members, miniApps.builtInMembers?.cleaning),
      cleaningScoped: !!miniApps.builtInMembers?.cleaning,
      completeCleaning: (taskId, byId) =>
        completeCleaningTask(
          taskId,
          byId,
          cleaningMembers(members, miniApps.builtInMembers?.cleaning).map((m) => m.id),
        ),
      undoCleaning: undoCleaningLog,
      noteCleaning,
      presence: presenceStore.get(),
      setPresence,
      remindersEnabled: isAnyModuleEnabled('reminders', settings.schoolEnabled, games.enabled, miniApps),
      remindersState: scopedReminders(remindersStore.get(), miniApps.builtInMembers?.reminders),
      completeReminder: (itemId) => completeReminderItem(itemId),
      undoReminder: undoReminderLog,
      petsEnabled: isAnyModuleEnabled('pets', settings.schoolEnabled, games.enabled, miniApps),
      petsState: scopedPets(petsStore.get(), miniApps.builtInMembers?.pets),
      completePetTask: (taskId) => (deviceMemberId ? completePetCareTask(taskId, new Date(), deviceMemberId) : null),
      undoPetTask: undoPetCareLog,
      deviceMemberId,
    });

    if ((cmd.clearShopping || cmd.addShopping.length || cmd.checkShopping.length) && !(await shoppingSaved())) {
      const text = t('voice.shoppingRejected');
      applied.lines = [{ icon: '⚠️', text }];
      applied.speech = [text];
      applied.undo = undefined;
    }
    let shown: string | undefined;
    if (cmd.openWappStore) {
      onOpenWappStore();
      shown = t('voice.opened', { module: t('wappsStore.title') });
    }
    if (cmd.show) {
      const { module, view, date, game, financeTab } = cmd.show;
      if (module === 'games' && !games.enabled) {
        const msg = t('voice.gamesOff');
        applied.lines.push({ icon: '🎲', text: msg });
        applied.speech.push(msg);
      } else if (!isAnyModuleEnabled(module, settings.schoolEnabled, games.enabled, miniApps)) {
        const msg = t('voice.moduleOff', { module: moduleLabel(module) });
        applied.lines.push({ icon: MODULES.find((m) => m.id === module)?.icon ?? '🧩', text: msg });
        applied.speech.push(msg);
      } else if (module === 'dashboard' && cmd.show.dashboardScreen) {
        const direction = cmd.show.dashboardScreen;
        if (requestDashboardScreen(direction)) {
          shown = t(direction === 'next' ? 'dashboard.nextScreen' : 'dashboard.previousScreen');
        } else {
          const msg = t('dashboard.noScreen');
          applied.lines.push({ icon: '🏠', text: msg });
          applied.speech.push(msg);
        }
      } else if (module === 'dashboard' && cmd.show.dashboardPage && !requestDashboardPage(cmd.show.dashboardPage)) {
        const msg = t('dashboard.unknownPage');
        applied.lines.push({ icon: '🏠', text: msg });
        applied.speech.push(msg);
      } else if (module === 'meds' && cmd.show.medView === 'history' && !isMedFeatureEnabled(medsStore.get().settings, 'history')) {
        const msg = t('meds.historyOff');
        applied.lines.push({ icon: '💊', text: msg });
        applied.speech.push(msg);
      } else {
        const who = resolveShowMembers(members, cmd);
        if (module === 'meds' && cmd.show.medView) requestMedView(cmd.show.medView);
        if (module === 'waste') requestWasteView(cmd.show.wasteView ?? 'upcoming');
        if (module === 'weather' && cmd.show.weatherView) requestWeatherDetail(cmd.show.weatherView);
        if (module === 'cleaning') requestCleaningView(cmd.show.cleaningView ?? 'todo', who.length === 1 ? who[0].id : undefined);
        if (module === 'flatshare' && cmd.show.flatshareView) requestFlatshareView(cmd.show.flatshareView);
        // "Stundenplan von Jan": update person filter and explicitly target TimetableModule (never overwrite global filter for games)
        if (module !== 'games' && who.length) selectMembers(who.map((m) => m.id));
        if (module === 'training' && cmd.show.trainingView) requestTraining(cmd.show.trainingView);
        if (module === 'pets' && cmd.show.petView) requestPetView(cmd.show.petView);
        if (module === 'study' && cmd.show.studyView) requestStudy(cmd.show.studyView);
        if (module === 'calendar') requestCalendar({ view, date: date ? fromYmd(date) : undefined });
        if (module === 'finance' && financeTab) requestFinanceTab(financeTab);
        if (module === 'prepping' && cmd.show.prepView) requestPrepTarget(cmd.show.prepView);
        if (module === 'timetable' && (who.length || cmd.show.schoolView)) {
          requestTimetable(
            who.length === members.length ? [] : who.map((m) => m.id),
            cmd.show.schoolView === 'subjects' ? 'grades' : cmd.show.schoolView,
          );
        }
        const resolvedGame = module === 'games' ? (game ?? resolveGameFromText(cmd.transcript)) : undefined;
        if (module === 'games') {
          const records = /\b(rekorde?|highscores?|rangliste|records?|leaderboard)\b/i.test(cmd.transcript);
          requestGame(resolvedGame ?? (records ? 'records' : null), who.length === 1 ? who[0].id : undefined);
        }
        onOpenModule(module);
        const label = module === 'waste' && cmd.show.wasteView ? t(`waste.voice.${cmd.show.wasteView}`) : moduleLabel(module);
        const gameLabel = module === 'games' && resolvedGame ? t(`games.${resolvedGame}.name`) : undefined;
        shown = gameLabel
          ? t('voice.opened', { module: gameLabel })
          : who.length && who.length < members.length
            ? t('voice.openedFor', { module: label, names: joinAnd(who.map((m) => m.name)) })
            : t('voice.opened', { module: label });
        if (view) shown += ` · ${t(`calendar.views.${view}`)}`;
        if (date) shown += ` · ${fmt(fromYmd(date), { day: 'numeric', month: 'long', year: 'numeric' })}`;
      }
    }

    if (cmd.openMiniApp) {
      const q = cmd.openMiniApp.trim().toLowerCase();
      const found = miniApps.installed.find((m) => {
        const name = pickLocalized(m.manifest.name, m.manifest.id, lang).trim().toLowerCase();
        return name === q || m.manifest.id.toLowerCase() === q || name.includes(q);
      });
      if (found) {
        const name = pickLocalized(found.manifest.name, found.manifest.id, lang);
        const modId = toMiniAppModuleId(found.manifest.id);
        if (!found.enabled) {
          const msg = t('voice.moduleOff', { module: name });
          applied.lines.push({ icon: found.manifest.icon || '🧩', text: msg });
          applied.speech.push(msg);
        } else {
          onOpenModule(modId);
          shown = t('voice.opened', { module: name });
        }
      }
    }

    if (cmd.screensaver === 'start') {
      const started = onStartScreensaver?.() ?? false;

      shown = started ? t('voice.screensaverStarted') : t('voice.screensaverSetup');
    } else if (cmd.screensaver === 'stop') {
      onStopScreensaver?.();
      shown = shown ?? t('voice.screensaverStopped');
    }

    let launched = false;
    if (cmd.launchApp) {
      const nativeMatch = capabilities.appLauncher ? findInstalledApp(installedAppsRef.current, cmd.launchApp) : undefined;
      const fallbackGame = !nativeMatch ? resolveGameFromText(cmd.launchApp) : undefined;
      if (fallbackGame) {
        if (!games.enabled || !isAnyModuleEnabled('games', settings.schoolEnabled, games.enabled, miniApps)) {
          const msg = t('voice.gamesOff');
          applied.lines.push({ icon: '🎲', text: msg });
          applied.speech.push(msg);
        } else {
          const who = resolveShowMembers(members, {
            transcript: cmd.transcript,
            show: { module: 'games', members: [], game: fallbackGame },
          });
          requestGame(fallbackGame, who.length === 1 ? who[0].id : undefined);
          onOpenModule('games');
          shown = t('voice.opened', { module: t(`games.${fallbackGame}.name`) });
        }
      } else if (!capabilities.appLauncher) {
        const msg = t('voice.appWebOnly');
        applied.lines.push({ icon: '📱', text: msg });
        applied.speech.push(msg);
      } else if (nativeMatch) {
        launched = true;
        onStopScreensaver?.();
        shown = t('voice.appLaunched', { name: nativeMatch.label });
        try {
          await launchApp(nativeMatch);
        } catch {
          shown = t('apps.startFailed', { name: nativeMatch.label });
        }
      } else {
        const msg = t('voice.appNotFound', { name: cmd.launchApp });
        applied.lines.push({ icon: '📱', text: msg });
        applied.speech.push(msg);
      }
    }

    if (!origin || origin !== session.current || origin.signal.aborted) return { error: 'Closed' };
    if (applied.undo) {
      undo.current = applied.undo;
      setCanUndo(true);
    }
    const message = [...applied.lines.map((l) => l.text), shown].filter(Boolean).join(' · ');
    if (message) setSummary((prev) => [prev, message].filter(Boolean).join(' · '));
    if (applied.lines.length || launched) playSound('voiceOk');
    nextAnswer((k) => k + 1);
    setPhase({ s: 'result', cmd, applied, shown });
    const count =
      cmd.askWeather.length +
      cmd.askEvents.length +
      cmd.askTodos.length +
      cmd.askCleaning.length +
      cmd.askReminders.length +
      cmd.askPets.length +
      cmd.askHealth.length +
      cmd.askTimetable.length +
      [cmd.askShopping, cmd.askHighscores, cmd.askDepartures, cmd.askRoute].filter(Boolean).length;
    if (count) {
      return new Promise<string>((resolve) => {
        const parts: string[] = [];
        let settled = false;
        const finishResolve = (text: string) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(fallbackTimer);
          if (answers.current === onAnswer) answers.current = null;
          resolve(text);
        };
        const onAnswer = (text: string) => {
          parts.push(text);
          if (parts.length >= count || origin.signal.aborted) {
            finishResolve(parts.join(' '));
          }
        };
        // Never leave a prior pending answer unresolved if a second tool overwrites answers.current.
        if (answers.current) answers.current('');
        const fallbackTimer = window.setTimeout(() => finishResolve(parts.join(' ')), 10_000);
        origin.signal.addEventListener('abort', () => finishResolve(parts.join(' ')), { once: true });
        answers.current = onAnswer;
      });
    }
    return { result: message || applied.speech.join(' ') };
  };
  const handleTool = async (name: string, args: Record<string, unknown>) => {
    const previous = reminderDraft.current;
    reminderDraft.current = null;
    if (name === 'endConversation') {
      close();
      return { closed: true };
    }
    if (name === 'snoozeReminder') {
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.reminder-stack .reminder-snooze')).filter(
        (button) => button.getClientRects().length && !button.disabled,
      );
      if (buttons.length !== 1) return { error: 'Snooze requires exactly one visible reminder. Use the button on the desired banner.' };
      buttons[0].click();
      return { snoozedMinutes: SNOOZE_MINUTES };
    }
    if (name === 'undo') {
      if (!undo.current) return { error: 'No change to undo' };
      undo.current();
      undo.current = undefined;
      setCanUndo(false);
      setSummary(t('voice.undone'));
      return { undone: true };
    }
    if (['recipes', 'draftMeal', 'commitMeal'].includes(name)) {
      if (!isAnyModuleEnabled('meals', settings.schoolEnabled, games.enabled, miniApps)) return { error: 'Meal plan disabled' };
      if (name === 'recipes') return searchRecipes(String(args.query ?? ''));
      if (name === 'draftMeal') {
        draft.current = null;
        setPreview(null);
        const d = draftMeal(args);
        draft.current = d;
        setPreview(d);
        draftTurn.current = userTurn.current;
        revision.current++;
        return {
          name: d.name,
          date: d.date,
          slot: d.slot,
          ingredients: d.ingredients.map((i) => i.name),
          replaces: d.replaces,
          revision: revision.current,
        };
      }
      const d = draft.current;
      if (!d) return { error: 'No pending draft' };
      if (args.revision !== revision.current || userTurn.current <= draftTurn.current)
        return { error: 'Ask for confirmation of the latest draft' };
      undo.current = commitMeal(d);
      setCanUndo(true);
      draft.current = null;
      setPreview(null);
      setSummary(t('voice.mealSaved', { name: d.name }));
      return { saved: d.name, date: d.date };
    }
    const cmd = parseCommand({ [name]: args.value });
    if (isEmpty(cmd)) return { error: 'Invalid action or arguments' };
    if (cmd.checkPets.length && isAnyModuleEnabled('pets', settings.schoolEnabled, games.enabled, miniApps)) {
      const state = scopedPets(petsStore.get(), miniApps.builtInMembers?.pets);
      const day = dayKey(new Date());
      for (const { query } of cmd.checkPets) {
        const match = findPetCareTaskByQuery(state, query);
        if (!match) return { clarify: t('voice.petNotFound', { query }) };
        const slots = petSlots(state.logs, match.task.id, day);
        if (match.task.interval === 'twiceDaily' && slots.ambiguous) return { error: t('pets.checkHistory') };
        const count = slots.entries.length;
        if (count >= (match.task.interval === 'twiceDaily' ? 2 : 1)) return { error: t('pets.doneToday') };
        if (
          !deviceMemberId ||
          !memberById.has(deviceMemberId) ||
          match.task.interval === 'twiceDaily' ||
          match.task.endDate ||
          match.task.interval === 'once' ||
          match.task.dueDate > day
        ) {
          requestPetTask(match.task.id);
          onOpenModule('pets');
          return { result: t('pets.reviewFirst', { name: match.pet.name, title: match.task.title }) };
        }
      }
    }
    if (cmd.checkReminders.length && isAnyModuleEnabled('reminders', settings.schoolEnabled, games.enabled, miniApps)) {
      const state = scopedReminders(remindersStore.get(), miniApps.builtInMembers?.reminders);
      const review = reviewReminderCommand(state, cmd.checkReminders, previous, userTurn.current);
      if (review) {
        reminderDraft.current = review.draft;
        return review.response;
      }
    }
    if (missingWho(cmd, members)) return { clarify: t('voice.whoQuestion') };
    if (cmd.addHomework.length) {
      const origin = session.current;
      const matched = await matchHomework(cmd);
      // The conversation may have ended while the holidays were loading: then nothing may be written any more.
      if (!origin || origin !== session.current || origin.signal.aborted) return { error: 'Closed' };
      return 'clarify' in matched ? matched : finish(cmd, matched.plans);
    }
    return finish(cmd);
  };
  const latest = useRef(handleTool);
  useEffect(() => {
    latest.current = handleTool;
  });
  const listen = async (manual = false) => {
    if (session.current) return;
    if (!manual) setTyped('');
    onDismissWakeError?.();
    const ctrl = new AbortController();
    session.current = ctrl;
    setPhase({ s: 'thinking' });
    setTranscript('');
    setSummary('');
    setDenied(false);
    reminderDraft.current = null;
    undo.current = undefined;
    setCanUndo(false);
    setWakeWordPaused(true);
    const activity = () => {
      if (ctrl.signal.aborted) return;
      clearTimeout(timeout.current);
      timeout.current = setTimeout(() => endSession(true), 30000);
    };
    keepAlive.current = activity;
    activity();
    const hidden = new Set(shop.hidden);
    const error = (message: string) => {
      if (ctrl.signal.aborted) return;
      ctrl.abort();
      clearTimeout(timeout.current);
      session.current = null;
      setSendText(null);
      setMic(false);
      setSpeaking(false);
      setCanUndo(false);
      setSummary('');
      draft.current = null;
      setPreview(null);
      answers.current?.('Disconnected');
      answers.current = null;
      setPhase({ s: 'error', message, settings: true });
    };
    try {
      if (capabilities.wakeWord) {
        await new Promise((resolve) => window.setTimeout(resolve, 80));
        ctrl.signal.throwIfAborted();
      }
      const sender = await connectLive({
        provider: voice.provider,
        key: voiceKey,
        speak: voice.speak,
        signal: ctrl.signal,
        languageCode: conversationLanguage === lang ? locale() : conversationLanguage === 'de' ? 'de-DE' : 'en-GB',
        voiceName: voice.provider === 'gemini' ? voice.geminiVoice : voice.openaiVoice,
        instructions:
          buildPrompt(
            {
              now: new Date(),
              members: members.map((m) => m.name),
              places: places.map((p) => p.name),
              pantry: [...BUILTIN.filter((i) => (!shop.family || pilotItem(i.id)) && !hidden.has(i.id)), ...shop.custom].map((i) => i.name),
              todos: pinboard.notes
                .filter((x) => !x.done)
                .slice(0, 40)
                .map((x) => x.text),
              schoolSubjects:
                timetableOn && isSchoolFeatureEnabled(schoolSettingsStore.get(), 'tasks')
                  ? [...new Set(members.flatMap((m) => taughtSubjects(m, subjectMap(school, paint)).map((s) => s.name)))]
                  : [],
              cleaningTasks: isAnyModuleEnabled('cleaning', settings.schoolEnabled, games.enabled, miniApps)
                ? cleaningStore
                    .get()
                    .tasks.filter((x) => x.active)
                    .slice(0, 40)
                    .map((x) => x.title)
                : [],
              reminders: isAnyModuleEnabled('reminders', settings.schoolEnabled, games.enabled, miniApps)
                ? (() => {
                    const st = scopedReminders(remindersStore.get(), miniApps.builtInMembers?.reminders);
                    const em = new Map(st.entities.map((e) => [e.id, e.name]));
                    return st.items
                      .filter((x) => x.active)
                      .slice(0, 40)
                      .map((x) => `${em.get(x.entityId) ?? ''}: ${x.title} (${x.dueDate})`);
                  })()
                : [],
              petTasks: isAnyModuleEnabled('pets', settings.schoolEnabled, games.enabled, miniApps)
                ? (() => {
                    const st = scopedPets(petsStore.get(), miniApps.builtInMembers?.pets);
                    const pm = new Map(st.pets.map((p) => [p.id, p.name]));
                    return st.tasks
                      .filter((x) => x.active && (!x.endDate || x.endDate >= dayKey(new Date())))
                      .slice(0, 40)
                      .map((x) => `${pm.get(x.petId) ?? ''}: ${x.title} (${x.dueDate})`);
                  })()
                : [],
              localEvents: settings.localCalendarEnabled ? localCal.events.slice(0, 40).map((e) => `${e.title} (${e.date})`) : [],
              localCalendarEnabled: settings.localCalendarEnabled,
              birthdays: isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps)
                ? bdays.birthdays.slice(0, 40).map((b) => `${b.name} (${b.day}.${b.month}.)`)
                : [],
              birthdaysCalendarEnabled: isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps),
              apps: capabilities.appLauncher ? installedAppsRef.current.map((a) => a.label) : undefined,
              miniApps: miniApps.installed.filter((m) => m.enabled).map((m) => pickLocalized(m.manifest.name, m.manifest.id, lang)),
              deviceOwnerName: deviceMemberId ? memberById.get(deviceMemberId)?.name : undefined,
            },
            conversationLanguage,
          ) +
          '\nUse the named tools for every app action and data lookup. Report their actual results. If a requested action has no tool, explain what is available and offer to open the Wapp. Use the requested conversation language even when tool results or recipe titles are in the app language. For meals search recipes then draftMeal; show the draft and ask for confirmation, explicitly mentioning any existing meal being replaced. Change the draft on corrections. Only commitMeal after explicit confirmation. Use undo on request and endConversation on goodbye. Speak briefly in ' +
          conversationLanguage,
        activity,
        speaking: setSpeaking,
        userInput: () => {
          userTurn.current++;
        },
        ready: (microphone) => {
          if (!ctrl.signal.aborted) {
            setMic(microphone);
            setDenied(!microphone);
            setPhase({ s: microphone ? 'listening' : 'typing' });
          }
        },
        transcript: (text, fresh) => {
          if (!ctrl.signal.aborted) setTranscript((prev) => (fresh ? text : prev + text));
        },
        error,
        run: (n, a) => latest.current(n, a),
      });
      if (!ctrl.signal.aborted) {
        setSendText(() => (text: string) => {
          if (ctrl.signal.aborted) return false;
          try {
            sender(text);
            return !ctrl.signal.aborted;
          } catch {
            error(t('voice.wentWrong'));
            return false;
          }
        });
      }
    } catch (e) {
      error(e instanceof Error ? e.message : t('voice.wentWrong'));
    }
  };
  const onFab = () => {
    if (session.current) close();
    else void listen(true);
  };

  const toggleWakeWord = () => {
    if (!capabilities.wakeWord) return;
    const next = !voice.wakeWord;
    confirmWake.current = next && !wakeQuiet;
    updateVoiceSettings({ wakeWord: next });
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(15);
      } catch {
        // vibration optional
      }
    }
    playSound(next ? 'voiceStart' : 'shopPop');
    if (!next || wakeQuiet) showWakeToast(next ? t('voice.wakeOnQuietToast') : t('voice.wakeOffToast'));
  };

  useEffect(() => {
    if (wakeError || !voice.wakeWord) confirmWake.current = false;
    if (wakeStarted && confirmWake.current) {
      confirmWake.current = false;
      showWakeToast(t('voice.wakeOnToast'));
    }
  }, [wakeStarted, wakeError, voice.wakeWord, showWakeToast]);

  // keep latest refs so native wakeword & Android Assist subscriptions never drop events during re-renders
  const wakeReady = wakeStarted && voice.wakeWord && !wakeQuiet && !wakeTestActive && !micBusy;
  const wakeRef = useRef({ listen, onWakeActivity, onSettings, voiceKey, wakeReady });
  useEffect(() => {
    wakeRef.current = { listen, onWakeActivity, onSettings, voiceKey, wakeReady };
  });

  useEffect(() => {
    if (!capabilities.wakeWord || !voiceKey) return;
    let settleTimer: number | undefined;
    const unsub = onWakeWord(() => {
      const cur = wakeRef.current;
      if (!cur.wakeReady) return;
      cur.onWakeActivity?.();
      if (session.current) return;
      // brief settle so Android AudioFlinger finishes releasing the native AudioRecord before getUserMedia opens it
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (wakeRef.current.wakeReady) void wakeRef.current.listen();
      }, 70);
    });
    return () => {
      window.clearTimeout(settleTimer);
      unsub();
    };
  }, [voiceKey]);

  // Android Digital Assistant launch (ACTION_ASSIST: power-button hold / corner swipe / headset trigger)
  useEffect(() => {
    if (!capabilities.wakeWord) return;
    let assistTimer: number | undefined;
    const triggerAssist = () => {
      const cur = wakeRef.current;
      cur.onWakeActivity?.();
      if (!cur.voiceKey) {
        cur.onSettings();
        return;
      }
      if (session.current) return;
      window.clearTimeout(assistTimer);
      assistTimer = window.setTimeout(() => {
        if (!session.current) void wakeRef.current.listen();
      }, 70);
    };
    const unsub = onAndroidAssist(triggerAssist);
    void consumePendingAssist().then((pending) => {
      if (pending) triggerAssist();
    });
    return () => {
      window.clearTimeout(assistTimer);
      unsub();
    };
  }, []);

  const fabPress = useTapOrLongPress(onFab, toggleWakeWord, 550);

  if (!voiceKey && effectivePhase.s === 'idle') return null;

  const fabWakeOn = wakeReady && !open;
  const fabWakeQuiet = capabilities.wakeWord && voice.wakeWord && !wakeTestActive && !open && wakeQuiet;
  const connected = micBusy && effectivePhase.s !== 'thinking';
  const fabLabel = micBusy
    ? t('voice.endLabel')
    : fabWakeOn
      ? t('voice.wakeActiveLabel')
      : fabWakeQuiet
        ? t('voice.wakeQuietLabel')
        : capabilities.wakeWord && !voice.wakeWord
          ? t('voice.wakeHoldHint')
          : t('voice.command');

  return (
    <>
      {open && (
        <div ref={card} tabIndex={-1} className="voice-card" role="dialog" aria-label={t('voice.title')}>
          <header className="voice-head">
            <strong className="voice-session-state" role="status">
              {effectivePhase.s === 'error' ? (
                t('voice.title')
              ) : effectivePhase.s === 'thinking' ? (
                t('voice.moment')
              ) : speaking ? (
                <>
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    stroke="currentColor"
                    fill="none"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12" />
                  </svg>
                  {t('voice.liveSpeaking')}
                </>
              ) : mic ? (
                <>
                  <MicIcon />
                  {t('voice.listening')}
                </>
              ) : (
                t('voice.type')
              )}
            </strong>
            <button className="voice-close" onClick={close} aria-label={t('common.close')}>
              ×
            </button>
          </header>
          <div className="voice-body" aria-live="polite">
            {connected && (
              <>
                {transcript && <p>{transcript}</p>}
                {preview && (
                  <section className="voice-meal-draft">
                    <strong>{preview.name}</strong> · {fmt(fromYmd(preview.date), { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
                    {t(`meals.slots.${preview.slot}`)}
                    {preview.ingredients.length > 0 && <p>🛒 {preview.ingredients.map((i) => i.name).join(', ')}</p>}
                    {preview.replaces && <p>{t('voice.mealReplaces', { name: preview.replaces })}</p>}
                    <button
                      className="btn primary"
                      onClick={() => {
                        userTurn.current++;
                        void handleTool('commitMeal', { revision: revision.current }).catch(() => setTranscript(t('voice.wentWrong')));
                      }}
                    >
                      {t('common.done')}
                    </button>
                  </section>
                )}
              </>
            )}
            {connected && denied && (
              <p className="voice-mic-hint">
                {t('voice.micFailed')}{' '}
                {capabilities.wakeWord && (
                  <button className="btn" onClick={() => void openAndroidSettings('app')}>
                    {t('voice.openAppSettings')}
                  </button>
                )}
              </p>
            )}
            {summary && <p>{summary}</p>}
            {canUndo && (
              <button className="btn" onClick={() => void handleTool('undo', {}).catch(() => setTranscript(t('voice.wentWrong')))}>
                {t('dashboard.undo')}
              </button>
            )}
            {effectivePhase.s === 'error' && (
              <div className="voice-status">
                <strong>{effectivePhase.message}</strong>
                <div className="voice-actions">
                  {voiceKey && phase.s === 'error' && (
                    <button className="btn primary" onClick={() => void listen(true)}>
                      {t('voice.again')}
                    </button>
                  )}
                  {effectivePhase.settings && (
                    <button
                      className="btn"
                      onClick={() => {
                        close();
                        onSettings();
                      }}
                    >
                      {t('common.settings')}
                    </button>
                  )}
                  {effectivePhase.appSettings && capabilities.wakeWord && (
                    <button
                      className="btn"
                      onClick={() => {
                        close();
                        void openAndroidSettings('app');
                      }}
                    >
                      {t('voice.openAppSettings')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {effectivePhase.s === 'result' && (
              <div className="voice-result" key={answerKey}>
                {effectivePhase.cmd.transcript && <p className="voice-transcript">„{effectivePhase.cmd.transcript}“</p>}
                {effectivePhase.cmd.askShopping && <ShoppingAnswer speak={speak} />}
                {effectivePhase.cmd.askTodos.map((q, i) => (
                  <TodosAnswer key={`t${i}`} req={q} speak={speak} />
                ))}
                {effectivePhase.cmd.askCleaning.map((q, i) => (
                  <CleaningAnswer key={`cl${i}`} req={q} speak={speak} />
                ))}
                {effectivePhase.cmd.askReminders.map((q, i) => (
                  <RemindersAnswer key={`rm${i}`} req={q} speak={speak} />
                ))}
                {effectivePhase.cmd.askPets.map((q, i) => (
                  <PetsAnswer key={`pt${i}`} req={q} speak={speak} />
                ))}
                {effectivePhase.cmd.askHealth.map((q, i) => (
                  <HealthAnswer key={`hl${i}`} profile={healthProfile} req={q} speak={speak} />
                ))}
                {effectivePhase.cmd.askTimetable.map((q, i) => (
                  <TimetableAnswer key={`s${i}`} req={q} speak={speak} />
                ))}
                {effectivePhase.cmd.askWeather.map((w, i) => (
                  <WeatherAnswer key={`w${i}`} req={w} speak={speak} />
                ))}
                {effectivePhase.cmd.askEvents.map((ev, i) => (
                  <EventsAnswer key={`e${i}`} req={ev} speak={speak} />
                ))}
                {effectivePhase.cmd.askHighscores && <HighscoresAnswer speak={speak} />}
                {effectivePhase.cmd.askDepartures && <DeparturesAnswer speak={speak} />}
                {effectivePhase.cmd.askRoute && <RouteAnswer query={effectivePhase.cmd.askRoute} speak={speak} />}
              </div>
            )}
          </div>
          {connected && (
            <form
              className="voice-type"
              onSubmit={(e) => {
                e.preventDefault();
                const text = typed.trim();
                if (text && sendText?.(text)) setTyped('');
              }}
            >
              <input
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  keepAlive.current();
                }}
                aria-label={t('voice.typeLabel')}
                placeholder={t('voice.typePlaceholder')}
              />
              <button className={`btn${typed.trim() && sendText ? ' primary' : ''}`} disabled={!typed.trim() || !sendText}>
                {t('voice.go')}
              </button>
            </form>
          )}
        </div>
      )}

      {wakeToast && effectivePhase.s === 'idle' && <OverlayToast tone="info">{wakeToast}</OverlayToast>}

      {voiceKey && (
        <button
          ref={fab}
          className={`voice-fab ${micBusy ? 'listening' : fabWakeOn ? 'wake-on' : fabWakeQuiet ? 'wake-quiet' : ''}`}
          {...(capabilities.wakeWord && !micBusy ? fabPress : { onClick: onFab })}
          aria-label={fabLabel}
          title={fabLabel}
        >
          {micBusy ? <span className="voice-stop" aria-hidden /> : fabWakeOn ? <WakeWaveIcon /> : <MicIcon />}
        </button>
      )}
    </>
  );
}
