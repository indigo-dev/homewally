import { setSymbolChoice } from './lib/symbolChoice';
import { demoEmbed, demoWapp, publicDemo } from './lib/publicDemo';
import { getTryLook, setTryLook, useTryLook } from './lib/tryLook';
import { activateDesign } from './wapps/designs';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useGamesSettings } from './games/store';
import { useStore } from './store';
import { oneOf, onStorageWriteError, persisted, usePersisted } from './lib/persisted';
import { OverlayToast } from './components/OverlayToast';
import { useStudyFocusAlarm } from './lib/studyFocus';
import { clearSessionState, useIsPhone, useWakeLock } from './lib/hooks';
import { Arrival } from './lib/useArriving';
import { pushTrail, stepPhoneHeadroom, type PhoneHeadroomState } from './components/frameLayout';
import type { MedSlot } from './lib/meds';
import { onMinute, useMinute } from './lib/clock';
import { ModuleHeader } from './components/Header';
import { MODULES, ModuleNav, navIndex, type ModuleId } from './components/ModuleNav';
import { switchModule } from './lib/transition';
import type { SettingsTab } from './settings/SettingsPanel';
import type { WappStoreTarget } from './wapps/WappsStore';
import type { FrameMode } from './frame/PhotoFrame';
import { orderedSelectedIds, useFrameSettings, usePhotos } from './lib/frame';
import { lazyNamed, preloadWhenIdle } from './lib/lazy';
import { Dashboard } from './dashboard/Dashboard';
import { GlyphIcon } from './components/Icon';
import { ErrorBoundary } from './components/ErrorBoundary';
import { VoiceButton } from './voice/VoiceButton';
import { requestCalendar } from './lib/calendarNav';
import { requestMealImportUrl } from './lib/mealsNav';
import { requestTimetable } from './lib/timetableNav';
import { EventReminders } from './components/EventReminders';
import { ReminderSnoozeProvider } from './components/ReminderSnooze';
import type { GameNavigation } from './games/GamesModule';
import { LifeReminderBanner } from './reminders/LifeReminderBanner';
import { TrainingNudge } from './training/TrainingNudge';
import { TimerAlertBanner } from './timer/TimerAlertBanner';
import { useBatteryMonitor } from './lib/battery';
import { isQuietTime, playSound, soundSettings, useSoundSettings } from './lib/sounds';
import { buildCurrentLocalNotifications, localNotificationSettingsStore } from './lib/localNotifications';
import { remindersStore } from './lib/reminders';
import { wasteStore, wasteSettingsStore } from './lib/waste';
import { startWasteIcsRefresh } from './lib/wasteIcsRefresh';
import { startCalendarSharing } from './lib/sharedCalendarPublisher';
import { medsStore } from './lib/meds';
import { birthdays as birthdaysStore, nextBirthdayInfo } from './lib/birthdays';
import { specialDay } from './lib/specialDay';
import { trainingSettingsStore, trainingStore } from './lib/training';
import { clearAndroidLocalNotifications, syncAndroidLocalNotifications } from './native/notifications';
import { useOnboardingOpen, useOnboardingRequest } from './lib/onboarding';
import { computeWakeServiceConfig, shouldKeepScreenAwake, usePowerSettings } from './lib/power';
import { isVoiceConfigured, updateVoiceSettings, useVoiceSettings } from './voice/settings';
import { startBootDismiss } from './lib/boot';
import { capabilities, platform } from './native/platform';
import { consumeSharedUrl, onAndroidBack, onAndroidHome, onSharedUrl, setSystemBars } from './native/launcher';
import { onSoundActivity, setScreenDim, startWakeWord, stopWakeWord, wakeScreen } from './native/wakeword';
import {
  DEFAULT_CONCEPT_ACCENT,
  DEFAULT_MINIMUM_ACCENT,
  DEFAULT_ROBOT_ACCENT,
  accentInk,
  contrastInk,
  normalizeHexColor,
} from './lib/colors';
import { t, useLanguage } from './i18n';
import { idleResetApplies } from './lib/config';
import { useWebBack } from './lib/webBack';
import { pickLocalized } from './modules/manifest';
import { ParticipantSetup } from './components/ParticipantSetup';
import { hasNoParticipants, miniAppsStore, useMiniApps } from './modules/miniAppsStore';
import { ensureTimerWatcher, setTimerMemberNameResolver, timerStore } from './timer/store';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, settingsTabForModule, toMiniAppModuleId } from './modules/registry';

function dismissFrameOverlay() {
  const dismiss = document.querySelector<HTMLButtonElement>(
    '.wapps-sheet-close, .member-drop-btn[aria-expanded="true"], .wapp-more[aria-expanded="true"]',
  );
  dismiss?.click();
  return Boolean(dismiss);
}

/** the open module, per device */
const MINIAPP_MODULE_RE = /^miniapp:[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const moduleStore = persisted<ModuleId>(
  'fc.module',
  (raw) => {
    if (typeof raw === 'string' && MINIAPP_MODULE_RE.test(raw)) return raw as ModuleId;
    return oneOf(
      raw,
      MODULES.map((m) => m.id),
      demoWapp ?? 'dashboard',
    );
  },
  { syncTabs: false },
);
const setModule = (id: ModuleId) => moduleStore.set(id);

// The dashboard is the start page and loads with the app; everything else is loaded on first use
// (and fetched in the background shortly after the start, see preloadWhenIdle).
const CalendarModule = lazyNamed(() => import('./CalendarModule'), 'CalendarModule');
const WeatherModule = lazyNamed(() => import('./weather/WeatherModule'), 'WeatherModule');
const TimetableModule = lazyNamed(() => import('./timetable/TimetableModule'), 'TimetableModule');
const MyDayModule = lazyNamed(() => import('./myday/MyDayModule'), 'MyDayModule');
const PinboardModule = lazyNamed(() => import('./pinboard/PinboardModule'), 'PinboardModule');
const ShoppingModule = lazyNamed(() => import('./shopping/ShoppingModule'), 'ShoppingModule');
const BirthdaysModule = lazyNamed(() => import('./birthdays/BirthdaysModule'), 'BirthdaysModule');
const MedsModule = lazyNamed(() => import('./meds/MedsModule'), 'MedsModule');
const WasteModule = lazyNamed(() => import('./waste/WasteModule'), 'WasteModule');
const CycleModule = lazyNamed(() => import('./cycle/CycleModule'), 'CycleModule');
const MealsModule = lazyNamed(() => import('./meals/MealsModule'), 'MealsModule');
const TrainingModule = lazyNamed(() => import('./training/TrainingModule'), 'TrainingModule');
const StudyModule = lazyNamed(() => import('./study/StudyModule'), 'StudyModule');
const TimerModule = lazyNamed(() => import('./timer/TimerModule'), 'TimerModule');
const DeparturesModule = lazyNamed(() => import('./departures/DeparturesModule'), 'DeparturesModule');
const FinanceModule = lazyNamed(() => import('./finance/FinanceModule'), 'FinanceModule');
const PreppingModule = lazyNamed(() => import('./prepping/PreppingModule'), 'PreppingModule');
const CleaningModule = lazyNamed(() => import('./cleaning/CleaningModule'), 'CleaningModule');
const RemindersModule = lazyNamed(() => import('./reminders/RemindersModule'), 'RemindersModule');
const PetsModule = lazyNamed(() => import('./pets/PetsModule'), 'PetsModule');
const HealthModule = lazyNamed(() => import('./health/HealthModule'), 'HealthModule');
const FlatshareModule = lazyNamed(() => import('./flatshare/FlatshareModule'), 'FlatshareModule');
const FrameModule = lazyNamed(() => import('./frame/FrameModule'), 'FrameModule');
const PhotoFrame = lazyNamed(() => import('./frame/PhotoFrame'), 'PhotoFrame');
const SettingsPanel = lazyNamed(() => import('./settings/SettingsPanel'), 'SettingsPanel');
const DesignFitting = lazyNamed(() => import('./wapps/DesignFitting'), 'DesignFitting');
const WappsStoreModal = lazyNamed(() => import('./wapps/WappsStoreModal'), 'WappsStoreModal');
const AppsModule = lazyNamed(() => import('./apps/AppsModule'), 'AppsModule');
const GamesModule = lazyNamed(() => import('./games/GamesModule'), 'GamesModule');
const MiniAppHost = lazyNamed(() => import('./modules/MiniAppHost'), 'MiniAppHost');
const OnboardingWizard = lazyNamed(() => import('./components/OnboardingWizard'), 'OnboardingWizard');
// Warm the core calendar and settings. Optional Wapps preload on navigation intent.
const LAZY = [CalendarModule, SettingsPanel];
const MODULE_LOADER: Partial<Record<string, { preload: () => Promise<void>; isLoaded: () => boolean }>> = {
  calendar: CalendarModule,
  weather: WeatherModule,
  timetable: TimetableModule,
  myday: MyDayModule,
  pinboard: PinboardModule,
  shopping: ShoppingModule,
  birthdays: BirthdaysModule,
  meds: MedsModule,
  waste: WasteModule,
  cycle: CycleModule,
  meals: MealsModule,
  training: TrainingModule,
  study: StudyModule,
  timer: TimerModule,
  departures: DeparturesModule,
  finance: FinanceModule,
  prepping: PreppingModule,
  cleaning: CleaningModule,
  reminders: RemindersModule,
  pets: PetsModule,
  health: HealthModule,
  flatshare: FlatshareModule,
  frame: FrameModule,
  games: GamesModule,
  ...(capabilities.appLauncher ? { apps: AppsModule } : {}),
};

export function App() {
  useStudyFocusAlarm();
  const { config, settings, members, resetMemberFilter } = useStore();
  // re-render everything when the language changes (also with the 'auto' setting and a new device language)
  useLanguage();
  const module = usePersisted(moduleStore);
  const [healthProfile, setHealthProfile] = useState<string | null>(null);
  const onboarding = useOnboardingOpen(config);
  const [checkFailed, setCheckFailed] = useState(false);
  useEffect(() => {
    const show = () => setCheckFailed(true);
    window.addEventListener('hw-check-failed', show);
    return () => window.removeEventListener('hw-check-failed', show);
  }, []);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(() => members.length === 0 && !onboarding.open);
  const [wappStoreOpen, setWappStoreOpen] = useState(false);
  const storeBack = useRef<(() => boolean) | null>(null);
  const appsBack = useRef<(() => boolean) | null>(null);
  const settingsBack = useRef<(() => boolean) | null>(null);
  const [wappStoreTarget, setWappStoreTarget] = useState<WappStoreTarget | undefined>(undefined);
  const wappStoreNonce = useRef(0);
  useOnboardingRequest(() => {
    setSettingsOpen(false);
    setWappStoreOpen(false);
  });
  const overlayOpen = settingsOpen || wappStoreOpen;
  const [settingsView, setSettingsView] = useState<{ tab?: SettingsTab; revision: number }>({ revision: 0 });
  const [extSettingsTarget, setExtSettingsTarget] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [dashEditing, setDashEditing] = useState(false);
  const isPhone = useIsPhone();
  const appRef = useRef<HTMLDivElement>(null);
  const [medSlot, setMedSlot] = useState<MedSlot>();
  const [mountedAt] = useState(Date.now);
  const lastInteraction = useRef(mountedAt);
  const frameCfg = useFrameSettings();
  const photos = usePhotos();
  const [frame, setFrame] = useState<{ mode: FrameMode; startId?: string } | null>(null);
  // selected photos that still exist, in the user's custom album order
  const frameIds = orderedSelectedIds(photos ?? [], frameCfg);

  // Phone Headroom (DESIGN_SYSTEM §2): GPU-composited FLIP slide for `.topbar` on scroll down/up
  // (single layout commit + WAAPI transform/opacity in lockstep, avoiding per-frame flexbox reflow & overlap).
  useEffect(() => {
    const appEl = appRef.current;
    if (!appEl) return;
    let runningAnims: Animation[] = [];
    const cancelAnims = () => {
      for (const a of runningAnims) a.cancel();
      runningAnims = [];
    };
    const reset = () => {
      cancelAnims();
      appEl.classList.remove('phone-topbar-hidden');
      appEl.style.removeProperty('--headroom-shift');
    };
    reset();
    if (!isPhone || overlayOpen || !!frame || dashEditing || module === 'pinboard' || module === 'games') return;

    let state: PhoneHeadroomState = { hidden: false, lastTop: 0, accum: 0, lockedUntil: 0 };
    let activeScroller: HTMLElement | null = null;
    let lastShift = 54;

    const applyHidden = (nextHidden: boolean, animate: boolean) => {
      cancelAnims();
      const topbar = appEl.querySelector<HTMLElement>(':scope > .topbar');
      if (!topbar) {
        appEl.classList.toggle('phone-topbar-hidden', nextHidden);
        return;
      }
      if (nextHidden) {
        const gap = parseFloat(getComputedStyle(appEl).rowGap) || 10;
        const measured = Math.round(topbar.getBoundingClientRect().height + gap);
        if (measured > 0) lastShift = measured;
        appEl.style.setProperty('--headroom-shift', `${lastShift}px`);
      }
      appEl.classList.toggle('phone-topbar-hidden', nextHidden);

      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
      if (!animate || reduced || typeof topbar.animate !== 'function') return;

      const shift = lastShift;
      const fromY = nextHidden ? shift : -shift;
      const dur = nextHidden ? 240 : 220;
      const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
      runningAnims.push(
        topbar.animate(
          nextHidden
            ? [
                { transform: `translateY(${shift}px)`, opacity: 1, visibility: 'visible' },
                { transform: `translateY(${Math.round(shift * 0.25)}px)`, opacity: 0, visibility: 'visible', offset: 0.72 },
                { transform: 'translateY(0px)', opacity: 0, visibility: 'visible' },
              ]
            : [
                { transform: `translateY(${-shift}px)`, opacity: 0, visibility: 'visible' },
                { transform: `translateY(${Math.round(-shift * 0.65)}px)`, opacity: 0, visibility: 'visible', offset: 0.22 },
                { transform: 'translateY(0px)', opacity: 1, visibility: 'visible' },
              ],
          { duration: dur, easing },
        ),
      );
      for (const child of Array.from(appEl.children)) {
        if (child instanceof HTMLElement && child !== topbar) {
          runningAnims.push(
            child.animate([{ transform: `translateY(${fromY}px)` }, { transform: 'translateY(0px)' }], {
              duration: dur,
              easing,
            }),
          );
        }
      }
    };

    const show = (animate = true) => {
      if (!state.hidden) return;
      state = { ...state, hidden: false, accum: 0, lockedUntil: performance.now() + 260 };
      applyHidden(false, animate);
    };

    const onScroll = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.clientHeight < 160) return;
      if (target.closest('.topbar, .wapp-toolbar, .vtabs, .opt-group, .member-drop-menu, .wapp-extras, dialog, [data-no-headroom]')) return;
      if (appEl.querySelector('.member-drop.open, .wapp-extras.open')) {
        show();
        return;
      }
      const top = target.scrollTop;
      const maxScroll = target.scrollHeight - target.clientHeight;
      if (activeScroller !== target) {
        activeScroller = target;
        state = { hidden: state.hidden, lastTop: top, accum: 0, lockedUntil: state.lockedUntil };
        return;
      }
      const next = stepPhoneHeadroom(state, top, maxScroll, performance.now());
      if (next.hidden !== state.hidden) {
        applyHidden(next.hidden, true);
      }
      state = next;
    };

    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest('.vtabs, .topbar')) {
        activeScroller = null;
        show();
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if ((e.target as Element | null)?.closest('.topbar')) show();
    };

    appEl.addEventListener('scroll', onScroll, { capture: true, passive: true });
    appEl.addEventListener('click', onClick, true);
    appEl.addEventListener('focusin', onFocusIn);
    return () => {
      appEl.removeEventListener('scroll', onScroll, true);
      appEl.removeEventListener('click', onClick, true);
      appEl.removeEventListener('focusin', onFocusIn);
      reset();
    };
  }, [isPhone, module, overlayOpen, frame, dashEditing]);

  // Android wake-word ("Hey Wally") & screen power saving
  const voice = useVoiceSettings();
  const sounds = useSoundSettings();
  const power = usePowerSettings();
  const [clockHour, setClockHour] = useState(() => new Date().getHours());
  useEffect(() => onMinute(() => setClockHour(new Date().getHours())), []);
  useEffect(() => {
    setTimerMemberNameResolver((id) => members.find((m) => m.id === id)?.name);
    ensureTimerWatcher();
    return timerStore.subscribe(ensureTimerWatcher);
  }, [members]);
  const quietNow = isQuietTime(sounds, new Date(2000, 0, 1, clockHour));
  const [asleep, setAsleep] = useState(false);
  const effectiveAsleep = power.sleepEnabled && asleep;
  const [wakeError, setWakeError] = useState<'permission' | 'failed' | null>(null);
  const [wakeStarted, setWakeStarted] = useState<string | null>(null);
  const voiceBack = useRef<(() => void) | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const voiceActiveRef = useRef(false);
  const [wakeTestId, setWakeTestId] = useState<string | null>(null);
  const [wakeTestError, setWakeTestError] = useState<{ id: string; permission: boolean } | null>(null);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => onStorageWriteError(() => setStorageError(true)), []);

  const wakeUp = useCallback(() => {
    lastInteraction.current = Date.now();
    setAsleep(false);
    setScreenDim(false);
  }, [setAsleep]);

  const effectiveKeepAwake = shouldKeepScreenAwake({
    keepAwake: settings.keepAwake,
    power,
    quietNow,
    asleep: effectiveAsleep,
    powerSaving: capabilities.powerSaving,
  });

  // keep the screen bright while a voice session (listening, thinking, answering) is active
  useWakeLock(effectiveKeepAwake || voiceActive || !!wakeTestId);
  useBatteryMonitor();

  // coordinate native foreground microphone service for "OK Wally" and/or silence-based auto-sleep
  const wakeCfg = computeWakeServiceConfig({
    wakeService: capabilities.wakeWord,
    hasApiKey: isVoiceConfigured(voice),
    wakeWord: voice.wakeWord,
    keepAwake: settings.keepAwake,
    power,
    quietNow,
    testSessionId: settingsOpen ? wakeTestId : null,
  });
  const wakeCfgKey = wakeCfg
    ? `${wakeCfg.wakeWord}|${wakeCfg.soundMonitor}|${wakeCfg.soundThreshold}|${wakeCfg.keepCpuAwake}|${wakeCfg.wakeOnSound}|${wakeCfg.testSessionId ?? ''}`
    : 'off';

  useEffect(() => {
    if (!capabilities.wakeWord) return;
    if (!wakeCfg) {
      void stopWakeWord();
      return;
    }
    let cancelled = false;
    void startWakeWord(wakeCfg).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        if (wakeCfg.wakeWord && !wakeCfg.testSessionId) {
          setWakeStarted(wakeCfgKey);
          setWakeError(null);
        }
        return;
      }
      if (wakeCfg.testSessionId) {
        setWakeTestError({ id: wakeCfg.testSessionId, permission: res.code === 'PERMISSION_DENIED' });
        setWakeTestId((id) => (id === wakeCfg.testSessionId ? null : id));
        return;
      }
      if (res.code === 'PERMISSION_DENIED') {
        if (wakeCfg.wakeWord) updateVoiceSettings({ wakeWord: false });
        setWakeError('permission');
      } else if (res.code === 'START_FAILED') {
        setWakeError('failed');
      }
    });
    return () => {
      cancelled = true;
      setWakeStarted(null);
    };
    // wakeCfgKey captures all primitive fields of wakeCfg
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeCfgKey]);

  useEffect(() => () => void stopWakeWord(), []);

  // reset sleep when waking the tablet physically (power button / double-tap)
  useEffect(() => {
    if (!capabilities.powerSaving) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') wakeUp();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [wakeUp]);

  // room sound keeps the tablet awake in "silence" trigger mode (and wakes it if wakeOnSound is enabled)
  useEffect(() => {
    if (!capabilities.powerSaving || !power.sleepEnabled || power.trigger !== 'silence') return;
    return onSoundActivity(() => {
      lastInteraction.current = Date.now();
      if (power.wakeOnSound) {
        setAsleep(false);
        setScreenDim(false);
      }
    });
  }, [power.sleepEnabled, power.trigger, power.wakeOnSound]);

  // auto-sleep check every 15s (Android only, never while Settings, Wapps Store or an active voice command is open)
  useEffect(() => {
    if (!capabilities.powerSaving || !power.sleepEnabled || overlayOpen || effectiveAsleep) return;
    const id = window.setInterval(() => {
      if (voiceActiveRef.current) {
        lastInteraction.current = Date.now();
        return;
      }
      if (Date.now() - lastInteraction.current >= power.sleepMinutes * 60_000) {
        setFrame((current) => (current?.mode === 'screensaver' ? null : current));
        setAsleep(true);
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [power.sleepEnabled, power.sleepMinutes, overlayOpen, effectiveAsleep]);

  const dimStandby = capabilities.powerSaving && effectiveAsleep && power.method === 'dim' && !(quietNow && power.sleepInQuietHours);
  useEffect(() => {
    if (!capabilities.powerSaving) return;
    setScreenDim(dimStandby);
    return () => setScreenDim(false);
  }, [dimStandby]);
  // a Mini-App was switched off or uninstalled while open: back to the overview
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const lang = useLanguage();
  useEffect(() => {
    if (!isAnyModuleEnabled(module, settings.schoolEnabled, games.enabled, miniApps)) {
      setModule('dashboard');
    }
  }, [module, games.enabled, settings.schoolEnabled, miniApps]);

  const leaveTimetable = useRef<((next: () => void) => void) | null>(null);
  const gameNavigation = useRef<GameNavigation | null>(null);
  /** switches the area with the cross-fade (rail, widgets, voice, links) */
  // Views to go back to on a phone, oldest first. The overview is always the root.
  const [trail, setTrail] = useState<ModuleId[]>([]);
  const goModule = useCallback(
    (id: ModuleId, slot?: MedSlot, back = false) => {
      if (id === module) return;
      const loader = isMiniAppModuleId(id) ? MiniAppHost : MODULE_LOADER[id];
      const ready = loader ? loader.isLoaded() : true;
      if (loader && !ready) loader.preload().catch(() => {});
      const navigate = () =>
        switchModule(
          () => {
            setMedSlot(id === 'meds' ? slot : undefined);
            setModule(id);
            setTrail((cur) => (back ? cur.filter((x) => x !== id) : pushTrail(cur, module, id, 'dashboard')));
            setDashEditing(false);
          },
          navIndex(id) >= navIndex(module) ? 1 : -1,
          { ready },
        );
      if (module === 'timetable' && leaveTimetable.current) leaveTimetable.current(navigate);
      else if (module === 'games' && gameNavigation.current) gameNavigation.current.leave(navigate);
      else navigate();
    },
    [module],
  );
  const goBack = () => {
    const previous = isPhone
      ? [...trail]
          .reverse()
          .find((id) => id === 'calendar' || id === 'myday' || isAnyModuleEnabled(id, settings.schoolEnabled, games.enabled, miniApps))
      : undefined;
    goModule(previous ?? 'dashboard', undefined, true);
  };
  const preloadModule = useCallback((id: ModuleId) => {
    const loader = isMiniAppModuleId(id) ? MiniAppHost : MODULE_LOADER[id];
    loader?.preload().catch(() => {});
  }, []);
  const [bootActive, setBootActive] = useState(() => typeof document !== 'undefined' && Boolean(document.getElementById('hw-boot')));
  useEffect(() => startBootDismiss({ onDismiss: () => setBootActive(false) }), []);
  useEffect(() => preloadWhenIdle(LAZY), []);

  // theme
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const lastThemeColorRef = useRef('');

  // Dynamic accent variables for styles that support custom accent colours (incl. light/dark readable --accent-ink)
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyAccent = () => {
      if (settings.style === 'robot' || settings.style === 'flow' || settings.style === 'minimum') {
        const dark = settings.theme === 'dark' || (settings.theme === 'auto' && mq.matches);
        const fallback =
          settings.style === 'robot' ? DEFAULT_ROBOT_ACCENT : settings.style === 'flow' ? DEFAULT_CONCEPT_ACCENT : DEFAULT_MINIMUM_ACCENT;
        const rawAccent =
          settings.style === 'robot' ? settings.robotAccent : settings.style === 'flow' ? settings.conceptAccent : settings.minimumAccent;
        const accent = normalizeHexColor(rawAccent) ?? fallback;
        const ink = contrastInk(accent);
        root.style.setProperty('--accent', accent);
        root.style.setProperty('--accent-text', ink);
        root.style.setProperty('--accent-ink', accentInk(accent, dark));
        root.style.setProperty('--today', accent);
        root.style.setProperty('--today-text', ink);
      } else {
        root.style.removeProperty('--accent');
        root.style.removeProperty('--accent-text');
        root.style.removeProperty('--accent-ink');
        root.style.removeProperty('--today');
        root.style.removeProperty('--today-text');
      }
    };
    applyAccent();
    mq.addEventListener('change', applyAccent);
    return () => mq.removeEventListener('change', applyAccent);
  }, [settings.style, settings.theme, settings.robotAccent, settings.conceptAccent, settings.minimumAccent]);

  // style + resolved light/dark (the styles only need one dark selector: [data-mode='dark'])
  useEffect(() => {
    const root = document.documentElement;
    setSymbolChoice(settings.symbols);
    root.setAttribute('data-style', settings.style);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    let raf = 0;
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'auto' && mq.matches);
      root.setAttribute('data-mode', dark ? 'dark' : 'light');
      // Keep light status-bar icons & dark theme-color while the dark #hw-boot splash or Standby (#000) covers the screen
      if (bootActive || frame !== null) {
        setSystemBars(true, settings.hideStatusBar);
        if (frame !== null && lastThemeColorRef.current !== '#000000') {
          lastThemeColorRef.current = '#000000';
          document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
          const meta = document.createElement('meta');
          meta.name = 'theme-color';
          meta.content = '#000000';
          document.head.appendChild(meta);
        }
        return;
      }
      setSystemBars(dark, settings.hideStatusBar);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
        if (bg && bg !== lastThemeColorRef.current) {
          lastThemeColorRef.current = bg;
          // replace all theme-color metas (incl. media-scoped ones from index.html) so Android PWAs
          // reliably repaint the status bar for the active style and light/dark choice
          document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
          const meta = document.createElement('meta');
          meta.name = 'theme-color';
          meta.content = bg;
          document.head.appendChild(meta);
        }
      });
    };
    apply();
    mq.addEventListener('change', apply);
    return () => {
      cancelAnimationFrame(raf);
      mq.removeEventListener('change', apply);
    };
  }, [settings.style, settings.theme, settings.hideStatusBar, bootActive, frame, settings.symbols]);

  // after inactivity go back to the dashboard (wall display mode)
  useEffect(() => {
    const mark = () => {
      lastInteraction.current = Date.now();
      setAsleep(false);
    };
    window.addEventListener('pointerdown', mark, { passive: true });
    window.addEventListener('keydown', mark);
    return () => {
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);
  // checked on every minute tick – without re-rendering the app
  useEffect(
    () =>
      onMinute(() => {
        // On a phone only the confidential areas close by themselves unless the user wants more.
        const confidential = module === 'cycle' || module === 'health';
        if (!idleResetApplies(settings, isPhone && !confidential)) return;
        if (overlayOpen || voiceActiveRef.current || document.visibilityState !== 'visible') return;
        if (Date.now() - lastInteraction.current < settings.idleResetMinutes * 60_000) return;
        if (gameNavigation.current?.pauseRound) {
          gameNavigation.current.pauseRound();
          return;
        }
        const reset = () => {
          clearSessionState();
          setModule('dashboard');
          setTrail([]);
          setDashEditing(false);
          resetMemberFilter();
        };
        if (leaveTimetable.current) leaveTimetable.current(reset);
        else reset();
      }),
    [settings, isPhone, module, overlayOpen, resetMemberFilter],
  );

  // A design nobody keeps does not stay on the wall.
  const fitting = useTryLook();
  useEffect(
    () =>
      onMinute(() => {
        if (getTryLook() && Date.now() - lastInteraction.current >= 3 * 60_000) setTryLook(null);
      }),
    [],
  );
  const [fitted, setFitted] = useState(false);
  useEffect(() => {
    if (!fitted) return;
    const timer = window.setTimeout(() => setFitted(false), 2400);
    return () => window.clearTimeout(timer);
  }, [fitted]);

  // screensaver: the photo frame after inactivity
  // (with a clock chosen it also runs without photos: then it is a big clock)
  const canFrame = frameIds.length > 0 || frameCfg.clockFace !== 'none';
  useEffect(
    () =>
      onMinute(() => {
        if (!frameCfg.screensaverMin || overlayOpen || frame || !canFrame || effectiveAsleep || voiceActiveRef.current) return;
        if (Date.now() - lastInteraction.current < frameCfg.screensaverMin * 60_000) return;
        setFrame({ mode: 'screensaver' });
      }),
    [frameCfg.screensaverMin, overlayOpen, frame, canFrame, effectiveAsleep],
  );

  // Keep a subscribed waste calendar current even if nobody opens the waste view
  useEffect(() => startWasteIcsRefresh(), []);

  // Load the calendars this device shares with the family, whichever view is open
  useEffect(() => startCalendarSharing(), []);

  // Keep native Android OS-local notifications synchronized whenever relevant stores change
  useEffect(() => {
    if (!capabilities.nativeNotifications) return;
    let timer = 0;
    let wasEnabled = localNotificationSettingsStore.get().enabled;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const enabled = localNotificationSettingsStore.get().enabled;
        if (!enabled) {
          if (wasEnabled) void clearAndroidLocalNotifications();
          wasEnabled = false;
          return;
        }
        wasEnabled = true;
        void syncAndroidLocalNotifications(buildCurrentLocalNotifications());
      }, 600);
    };
    schedule();
    const unsubs = [
      localNotificationSettingsStore.subscribe(schedule),
      soundSettings.subscribe(schedule),
      remindersStore.subscribe(schedule),
      wasteStore.subscribe(schedule),
      wasteSettingsStore.subscribe(schedule),
      medsStore.subscribe(schedule),
      miniAppsStore.subscribe(schedule),
      birthdaysStore.subscribe(schedule),
      timerStore.subscribe(schedule),
      trainingStore.subscribe(schedule),
      trainingSettingsStore.subscribe(schedule),
    ];
    return () => {
      window.clearTimeout(timer);
      unsubs.forEach((u) => u());
    };
  }, []);

  // Keep latest navigation/overlay state in a ref so native Android event listeners register once
  // without re-subscribing or re-calling consumeSharedUrl() on every screen/overlay transition.
  const nativeNavRef = useRef({
    bootActive,
    asleep,
    wakeUp,
    frame,
    wappStoreOpen,
    settingsOpen,
    dashEditing,
    schoolEnabled: settings.schoolEnabled,
    gamesEnabled: games.enabled,
    miniApps,
    goModule,
    goBack,
  });
  useEffect(() => {
    nativeNavRef.current = {
      bootActive,
      asleep,
      wakeUp,
      frame,
      wappStoreOpen,
      settingsOpen,
      dashEditing,
      schoolEnabled: settings.schoolEnabled,
      gamesEnabled: games.enabled,
      miniApps,
      goModule,
      goBack,
    };
  });

  // Android Share-Intent (ACTION_SEND): open Meal Plan recipe URL import when a link is shared to HomeWally
  useEffect(() => {
    const handleShared = () => {
      void consumeSharedUrl().then((url) => {
        if (!url) return;
        const nav = nativeNavRef.current;
        if (!isAnyModuleEnabled('meals', nav.schoolEnabled, nav.gamesEnabled, nav.miniApps)) return;
        if (nav.asleep) nav.wakeUp();
        lastInteraction.current = Date.now();
        if (nav.frame) setFrame(null);
        if (nav.wappStoreOpen) setWappStoreOpen(false);
        if (nav.settingsOpen) setSettingsOpen(false);
        requestMealImportUrl(url);
        nav.goModule('meals');
      });
    };
    handleShared();
    return onSharedUrl(handleShared);
  }, []);

  // Android Home button (only fires when already in HomeWally): close overlays and return to the overview
  useEffect(
    () =>
      onAndroidHome(() => {
        const nav = nativeNavRef.current;
        if (nav.asleep) nav.wakeUp();
        lastInteraction.current = Date.now();
        dismissFrameOverlay();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        if (nav.frame) setFrame(null);
        if (nav.wappStoreOpen) setWappStoreOpen(false);
        if (nav.settingsOpen) {
          setSettingsOpen(false);
          setReloadKey((n) => n + 1);
        }
        if (nav.dashEditing) setDashEditing(false);
        nav.goModule('dashboard');
      }),
    [],
  );

  const openWappStore = useCallback((target?: { section?: 'wapps' | 'designs'; id?: string; openPermissions?: boolean }) => {
    setSettingsOpen(false);
    setTryLook(null);
    if (target) {
      wappStoreNonce.current += 1;
      setWappStoreTarget({ ...target, nonce: wappStoreNonce.current });
    } else {
      setWappStoreTarget(undefined);
    }
    setWappStoreOpen(true);
  }, []);
  const stopFitting = useCallback(() => openWappStore({ section: 'designs' }), [openWappStore]);

  const handleBack = useCallback(() => {
    const nav = nativeNavRef.current;
    if (nav.bootActive) {
      document.getElementById('hw-boot')?.click();
      return;
    }
    if (nav.asleep) {
      nav.wakeUp();
      return;
    }
    lastInteraction.current = Date.now();
    if (voiceBack.current) return voiceBack.current();
    if (getTryLook() && !nav.frame) return stopFitting();
    if (dismissFrameOverlay()) return;
    if (nav.frame) setFrame(null);
    else if (nav.wappStoreOpen) {
      if (!storeBack.current?.()) setWappStoreOpen(false);
    } else if (nav.settingsOpen) {
      if (settingsBack.current?.()) return;
      setSettingsOpen(false);
      setReloadKey((n) => n + 1);
    } else if (nav.dashEditing) setDashEditing(false);
    else if (gameNavigation.current) gameNavigation.current.back();
    else if (appsBack.current?.()) return;
    else nav.goBack();
  }, [stopFitting]);
  useEffect(() => onAndroidBack(handleBack), [handleBack]);
  // Browser and PWA: the back gesture walks the same steps. The wall display and the store demo keep the plain history.
  const backLevel =
    isPhone && platform === 'web' && !publicDemo
      ? trail.length +
        (module === 'dashboard' ? 0 : 1) +
        [!!frame, wappStoreOpen, settingsOpen, dashEditing, !!fitting].filter(Boolean).length
      : 0;
  useWebBack(backLevel, () => {
    // Dialogs of a Wapp close first, through their own close handling (unsaved input, inner steps).
    const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
    if (dialog && !dialog.querySelector('.wapps-sheet')) dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    else handleBack();
  });

  const openWappStoreDefault = useCallback(() => openWappStore(), [openWappStore]);

  const openSettings = (tab?: SettingsTab) => {
    if (tab === 'wappStore') {
      openWappStore();
      return;
    }
    setWappStoreOpen(false);
    setTryLook(null);
    setSettingsView((current) => ({ tab, revision: current.revision + 1 }));
    setSettingsOpen(true);
  };

  const startScreensaver = useCallback(() => {
    if (canFrame) {
      setSettingsOpen(false);
      setFrame({ mode: 'screensaver' });
      return true;
    }
    goModule('frame');
    return false;
  }, [canFrame, goModule]);

  const stopScreensaver = useCallback(() => {
    wakeUp();
    wakeScreen();
    setFrame(null);
  }, [wakeUp]);

  const needsParticipants = module !== 'finance' && hasNoParticipants(miniApps, module, members);
  const configureParticipants = () => openSettings(settingsTabForModule(module, miniApps));
  const activeExtApp = isMiniAppModuleId(module) ? miniApps.installed.find((m) => m.manifest.id === miniAppIdOf(module)) : undefined;
  const errorLabel = activeExtApp
    ? pickLocalized(activeExtApp.manifest.name, activeExtApp.manifest.id, lang)
    : (MODULES.find((m) => m.id === module)?.label ?? t('app.module'));

  return (
    <div className="shell" data-module={module}>
      {checkFailed && (
        <OverlayToast tone="danger" onClose={() => setCheckFailed(false)}>
          {t('common.checkFailed')}
        </OverlayToast>
      )}
      {demoEmbed ? (
        demoWapp &&
        module !== demoWapp && (
          <button type="button" className="wapp-action demo-embed-back" onClick={() => demoWapp && goModule(demoWapp)}>
            <GlyphIcon glyph="‹" name="back" />
            {t(`nav.${demoWapp}`)}
          </button>
        )
      ) : (
        <ModuleNav active={module} onSelect={goModule} onPreload={preloadModule} onOpenStore={openWappStoreDefault} />
      )}
      <div className="app" ref={appRef}>
        <ErrorBoundary label={errorLabel} resetKey={module}>
          <Suspense fallback={<div className="module-loading" aria-busy="true" />}>
            {needsParticipants ? (
              <>
                {' '}
                <ModuleHeader title={errorLabel} onSettings={configureParticipants} />
                <ParticipantSetup onSettings={configureParticipants} />
              </>
            ) : (
              <>
                <Arrival wapp={module} />
                {module === 'dashboard' && (
                  <>
                    <ModuleHeader
                      title={<Greeting birthdays={isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps)} />}
                      clock={false}
                      onSettings={() => openSettings()}
                      actions={
                        !dashEditing && (
                          <button
                            className="icon-btn"
                            onClick={() => setDashEditing(true)}
                            aria-label={t('app.editDashboard')}
                            title={t('common.edit')}
                          >
                            <GlyphIcon glyph="✎" name="edit" />
                          </button>
                        )
                      }
                    />
                    <Dashboard
                      reloadKey={reloadKey}
                      editing={dashEditing}
                      onEditing={setDashEditing}
                      openModule={goModule}
                      startFrame={(startId) => setFrame({ mode: 'manual', startId })}
                      // nothing to show yet (no photos, no clock face): open the photo frame to set it up
                      startScreensaver={startScreensaver}
                      openSettings={openSettings}
                    />
                  </>
                )}
                {module === 'calendar' && (
                  <CalendarModule
                    reloadKey={reloadKey}
                    settingsOpen={settingsOpen}
                    onSettings={() => openSettings('calendars')}
                    onOpenTimetable={(memberId) => {
                      requestTimetable([memberId]);
                      goModule('timetable');
                    }}
                    onOpenModule={(id) => goModule(id as ModuleId)}
                  />
                )}
                {module === 'weather' && (
                  <>
                    <ModuleHeader title={t('titles.weather')} onSettings={() => openSettings(settingsTabForModule('weather', miniApps))} />
                    <WeatherModule />
                  </>
                )}
                {module === 'timetable' && (
                  <TimetableModule leaveRef={leaveTimetable} onSettings={() => openSettings(settingsTabForModule('timetable', miniApps))} />
                )}
                {module === 'myday' && (
                  <>
                    <ModuleHeader
                      title={t('titles.myday')}
                      memberScope={{ mode: 'family' }}
                      onSettings={() => openSettings(settingsTabForModule('myday', miniApps))}
                    />
                    <MyDayModule onOpenModule={goModule} />
                  </>
                )}
                {module === 'pinboard' && (
                  <>
                    <ModuleHeader
                      title={t('titles.pinboard')}
                      memberScope={{ mode: 'family' }}
                      onSettings={() => openSettings(settingsTabForModule('pinboard', miniApps))}
                    />
                    <PinboardModule />
                  </>
                )}
                {module === 'frame' && (
                  <>
                    <ModuleHeader title={t('titles.frame')} onSettings={() => openSettings(settingsTabForModule('frame', miniApps))} />
                    <FrameModule onStart={(startId) => setFrame({ mode: 'manual', startId })} />
                  </>
                )}
                {module === 'shopping' && (
                  <>
                    <ModuleHeader
                      title={t('titles.shopping')}
                      onSettings={() => openSettings(settingsTabForModule('shopping', miniApps))}
                    />
                    <ShoppingModule />
                  </>
                )}
                {module === 'birthdays' && (
                  <>
                    <ModuleHeader
                      title={t('titles.birthdays')}
                      onSettings={() => openSettings(settingsTabForModule('birthdays', miniApps))}
                    />
                    <BirthdaysModule />
                  </>
                )}
                {module === 'meds' && (
                  <>
                    <ModuleHeader
                      title={t('titles.meds')}
                      memberScope={{ mode: 'participants', allowedIds: miniApps.builtInMembers?.meds }}
                      onSettings={() => openSettings(settingsTabForModule('meds', miniApps))}
                    />
                    <MedsModule initialSlot={medSlot} />
                  </>
                )}
                {module === 'waste' && (
                  <>
                    <ModuleHeader title={t('titles.waste')} onSettings={() => openSettings(settingsTabForModule('waste', miniApps))} />
                    <WasteModule />
                  </>
                )}
                {module === 'cycle' && <CycleModule onSettings={() => openSettings(settingsTabForModule('cycle', miniApps))} />}
                {module === 'meals' && (
                  <>
                    <ModuleHeader title={t('titles.meals')} onSettings={() => openSettings(settingsTabForModule('meals', miniApps))} />
                    <MealsModule />
                  </>
                )}
                {module === 'training' && <TrainingModule onSettings={() => openSettings(settingsTabForModule('training', miniApps))} />}
                {module === 'study' && (
                  <>
                    <ModuleHeader
                      title={t('titles.study')}
                      memberScope={{ mode: 'participants', allowedIds: miniApps.builtInMembers?.study }}
                      onSettings={() => openSettings(settingsTabForModule('study', miniApps))}
                    />
                    <StudyModule />
                  </>
                )}
                {module === 'timer' && <TimerModule onSettings={() => openSettings(settingsTabForModule('timer', miniApps))} />}
                {module === 'departures' && (
                  <DeparturesModule onSettings={() => openSettings(settingsTabForModule('departures', miniApps))} />
                )}
                {module === 'finance' && <FinanceModule onSettings={() => openSettings(settingsTabForModule('finance', miniApps))} />}
                {module === 'prepping' && <PreppingModule onSettings={() => openSettings(settingsTabForModule('prepping', miniApps))} />}
                {module === 'cleaning' && <CleaningModule onSettings={() => openSettings(settingsTabForModule('cleaning', miniApps))} />}
                {module === 'reminders' && <RemindersModule onSettings={() => openSettings(settingsTabForModule('reminders', miniApps))} />}
                {module === 'pets' && <PetsModule onSettings={() => openSettings(settingsTabForModule('pets', miniApps))} />}
                {module === 'health' && (
                  <HealthModule onProfile={setHealthProfile} onSettings={() => openSettings(settingsTabForModule('health', miniApps))} />
                )}
                {module === 'flatshare' && (
                  <FlatshareModule onSettings={() => openSettings(settingsTabForModule('flatshare', miniApps))} onOpenModule={goModule} />
                )}
                {module === 'apps' && capabilities.appLauncher && (
                  <AppsModule backRef={appsBack} onSettings={() => openSettings(settingsTabForModule('apps', miniApps))} />
                )}
                {module === 'games' && (
                  <GamesModule
                    navigation={gameNavigation}
                    interrupted={effectiveAsleep || !!frame || settingsOpen || wappStoreOpen || voiceActive}
                    onOpenSettings={() => openSettings(settingsTabForModule('games', miniApps))}
                  />
                )}
                {activeExtApp && (
                  <>
                    <ModuleHeader
                      title={pickLocalized(activeExtApp.manifest.name, activeExtApp.manifest.id, lang)}
                      onSettings={() => openSettings(settingsTabForModule(toMiniAppModuleId(activeExtApp.manifest.id), miniApps))}
                    />
                    <MiniAppHost
                      key={`${activeExtApp.manifest.id}:${activeExtApp.installedAt}`}
                      app={activeExtApp}
                      openSettingsPending={extSettingsTarget === activeExtApp.manifest.id}
                      onSettingsConsumed={() => setExtSettingsTarget(null)}
                      onOpenSettings={() => openSettings('miniApps')}
                    />
                  </>
                )}
              </>
            )}
          </Suspense>
        </ErrorBoundary>
      </div>
      {!publicDemo && (
        <ErrorBoundary label={t('titles.voice')} fallback={null} retrySec={0}>
          <VoiceButton
            backRef={voiceBack}
            wakeStarted={wakeStarted === wakeCfgKey}
            healthProfile={module === 'health' && !overlayOpen && !frame && !dimStandby ? healthProfile : null}
            onOpenModule={(id) => {
              setFrame(null);
              goModule(id);
            }}
            onOpenWappStore={() => {
              setFrame(null);
              openWappStore();
            }}
            onStartScreensaver={startScreensaver}
            onStopScreensaver={stopScreensaver}
            onSettings={() => {
              setFrame(null);
              openSettings('voice');
            }}
            onWakeActivity={() => {
              wakeUp();
              wakeScreen();
            }}
            onActiveChange={(active) => {
              voiceActiveRef.current = active;
              setVoiceActive(active);
              lastInteraction.current = Date.now();
            }}
            wakeQuiet={quietNow}
            wakeTestActive={!!wakeTestId}
            wakeError={wakeError}
            onDismissWakeError={() => setWakeError(null)}
          />
        </ErrorBoundary>
      )}
      {dimStandby && (
        <button
          type="button"
          className="power-standby"
          aria-label={t('settings.device.powerStandbyLabel')}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            wakeUp();
          }}
        />
      )}
      {frame && canFrame && !effectiveAsleep && (
        <ErrorBoundary label={t('titles.frame')} fallback={null} retrySec={0} onError={() => setFrame(null)}>
          <Suspense fallback={null}>
            <PhotoFrame
              ids={frameIds}
              mode={frame.mode}
              startId={frame.startId}
              onClose={() => {
                lastInteraction.current = Date.now();
                setFrame(null);
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {!bootActive && settingsOpen && (
        <Suspense fallback={null}>
          <SettingsPanel
            backRef={settingsBack}
            key={settingsView.revision}
            initialTab={settingsView.tab}
            wakeWordTest={{ quiet: quietNow, voiceBusy: voiceActive, error: wakeTestError, onSessionChange: setWakeTestId }}
            onOpenWappStore={(target) => openWappStore(target)}
            onOpenExtSettings={(extId) => {
              setSettingsOpen(false);
              goModule(toMiniAppModuleId(extId));
              setExtSettingsTarget(extId);
            }}
            onClose={() => {
              setSettingsOpen(false);
              setReloadKey((n) => n + 1);
            }}
          />
        </Suspense>
      )}
      {wappStoreOpen && (
        <Suspense fallback={null}>
          <WappsStoreModal
            backRef={storeBack}
            onManage={() => openSettings('miniApps')}
            onManageDesigns={() => openSettings('design')}
            onFitDesign={(style) => {
              setWappStoreOpen(false);
              setTryLook({ style });
              lastInteraction.current = Date.now();
              goModule('dashboard');
            }}
            target={wappStoreTarget}
            onOpenModule={(id) => {
              setWappStoreOpen(false);
              goModule(id);
            }}
            onClose={() => setWappStoreOpen(false)}
          />
        </Suspense>
      )}
      {!bootActive && onboarding.open && (
        <Suspense fallback={null}>
          <OnboardingWizard
            onClose={onboarding.close}
            onJoinFamily={() => {
              onboarding.close();
              openSettings('sync');
            }}
          />
        </Suspense>
      )}
      {fitting && !frame && (
        <Suspense fallback={null}>
          <DesignFitting
            look={fitting}
            onBack={stopFitting}
            onKeep={() => {
              activateDesign(fitting.style);
              setTryLook(null);
              playSound('eventSaved');
              setFitted(true);
            }}
          />
        </Suspense>
      )}
      {fitted && <OverlayToast onClose={() => setFitted(false)}>{t('wappsStore.designActivated')}</OverlayToast>}
      {storageError && (
        <OverlayToast tone="danger" onClose={() => setStorageError(false)}>
          {t('common.storageFull')}
        </OverlayToast>
      )}
      {module !== demoWapp && (
        <div className={`reminder-stack${frame ? ' in-frame' : ''}`} hidden={effectiveAsleep || overlayOpen}>
          <ReminderSnoozeProvider>
            <EventReminders
              covered={!!frame || effectiveAsleep || overlayOpen}
              onOpenEvent={(ev) => {
                setFrame(null);
                setSettingsOpen(false);
                // a dose the calendar does not show opens where it is ticked off
                if (ev.sourceModuleId === 'meds' && !medsStore.get().settings.showInCalendar) {
                  goModule('meds');
                  return;
                }
                requestCalendar({ date: ev.start, event: ev });
                goModule('calendar');
              }}
            />
            {module !== 'reminders' && <LifeReminderBanner onOpenReminders={() => goModule('reminders')} />}
            {module !== 'training' && (
              <TrainingNudge
                onOpen={() => {
                  setFrame(null);
                  setSettingsOpen(false);
                  goModule('training');
                }}
              />
            )}
            {module !== 'timer' && (
              <TimerAlertBanner
                onOpenTimer={() => {
                  setFrame(null);
                  setSettingsOpen(false);
                  goModule('timer');
                }}
              />
            )}
          </ReminderSnoozeProvider>
          {frame && (
            <button type="button" className="reminder-wake" onClick={() => setFrame(null)}>
              {t('reminders.wake')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Greeting by time of day, on a few days a special one; its own component so only it follows the clock. */
function Greeting({ birthdays }: { birthdays: boolean }) {
  const now = useMinute();
  const list = usePersisted(birthdaysStore);
  const { deviceMemberId } = useStore();
  const today = birthdays ? list.filter((b) => (b.kind ?? 'birthday') === 'birthday' && nextBirthdayInfo(b, now).isToday) : [];
  if (today.length === 1) {
    const [{ name, memberId }] = today;
    return <>{t(memberId && memberId === deviceMemberId ? 'app.greeting.birthdayYou' : 'app.greeting.birthday', { name })}</>;
  }
  if (today.length > 1) return <>{t('app.greeting.birthdayMany', { n: today.length })}</>;
  const special = specialDay(now);
  return <>{special ? t(`app.greeting.${special}`) : greeting(now.getHours())}</>;
}

function greeting(h: number): string {
  if (h < 5) return t('app.greeting.night');
  if (h < 11) return t('app.greeting.morning');
  if (h < 18) return t('app.greeting.day');
  if (h < 22) return t('app.greeting.evening');
  return t('app.greeting.night');
}
