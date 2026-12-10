import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { BUILTIN, useShopping } from '../lib/shopping';
import { useTodos } from '../lib/todos';
import { useLocalEvents } from '../lib/localEvents';
import { useBirthdays } from '../lib/birthdays';
import { useWeatherSettings } from '../lib/weather';
import { requestCalendar } from '../lib/calendarNav';
import { requestTimetable } from '../lib/timetableNav';
import { requestGame } from '../lib/gamesNav';
import { setPlayer, useGamesSettings } from '../games/store';
import { addTimer, cancelTimer } from '../timer/store';
import { useMiniApps } from '../modules/miniAppsStore';
import { pickLocalized } from '../modules/manifest';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, toMiniAppModuleId } from '../modules/registry';
import { fmt } from '../lib/dates';
import { MODULES, type ModuleId } from '../components/ModuleNav';
import { EVERYONE, isEmpty, isQuiet, resolveGameFromText, type Command } from './command';
import { understand, VoiceError, type VoiceInput } from './provider';
import { MicError, micSupported, startRecording, toModelAudio, type Recording } from './recorder';
import { applyCommand, fillWho, findInstalledApp, joinAnd, missingWho, resolveShowMembers, type Applied } from './apply';
import {
  DeparturesAnswer,
  EventsAnswer,
  HighscoresAnswer,
  RouteAnswer,
  ShoppingAnswer,
  TimetableAnswer,
  TodosAnswer,
  WeatherAnswer,
} from './answers';
import { activeApiKey, activeModel, defaultModelFor, updateVoiceSettings, useVoiceSettings } from './settings';
import './voice.css';
import { t, useLanguage } from '../i18n';
import { speak as speakAloud, stopSpeaking } from '../native/speech';
import { getApps, isNative, launchApp, onAppsChanged, openAndroidSettings, type InstalledApp } from '../native/launcher';
import { onWakeWord, setWakeWordPaused } from '../native/wakeword';
import { useTapOrLongPress } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { requestFinanceTab } from '../lib/financeNav';

type Phase =
  | { s: 'idle' }
  | { s: 'listening' }
  | { s: 'typing' }
  | { s: 'thinking' }
  /** a request about people named nobody: "Für wen?" – by voice or by tapping a name */
  | { s: 'who'; cmd: Command; inputs: VoiceInput[]; listening: boolean }
  | { s: 'result'; cmd: Command; applied: Applied; undone?: boolean; shown?: string }
  | { s: 'error'; message: string; canType?: boolean; settings?: boolean; appSettings?: boolean };

/** how long a result stays open after speaking finishes without being touched */
const RESULT_MS = 6_000;
/** "zeig …" only switches the screen: the card is just a short confirmation */
const SHOWN_MS = 2_500;
/** how long an error card stays open without being touched */
const ERROR_MS = 6_000;
/** how long the "Hey Wally on/off" confirmation pill stays visible above the FAB */
const WAKE_TOAST_MS = 2_500;

const MicIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

/** Always-on sound-wave glyph shown when "Hey Wally" hands-free listening is active. */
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
    <line className="vw-b1" x1="4" y1="10" x2="4" y2="14" />
    <line className="vw-b2" x1="8" y1="7" x2="8" y2="17" />
    <line className="vw-b3" x1="12" y1="4.5" x2="12" y2="19.5" />
    <line className="vw-b4" x1="16" y1="7" x2="16" y2="17" />
    <line className="vw-b5" x1="20" y1="10" x2="20" y2="14" />
  </svg>
);

const fromYmd = (s: string) => new Date(`${s}T00:00`);

/** Always reachable microphone button plus the card that shows what was understood and done. */
export function VoiceButton({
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
  onOpenModule: (id: ModuleId) => void;
  onOpenWappStore: () => void;
  /** starts the photo frame screensaver; returns true if it opened or false if setup is needed */
  onStartScreensaver?: () => boolean;
  /** closes the photo frame screensaver and wakes the display */
  onStopScreensaver?: () => void;
  onSettings: () => void;
  onWakeActivity?: () => void;
  onActiveChange?: (active: boolean) => void;
  wakeQuiet?: boolean;
  wakeTestActive?: boolean;
  wakeError?: 'permission' | 'failed' | null;
  onDismissWakeError?: () => void;
}) {
  const voice = useVoiceSettings();
  const voiceKey = activeApiKey(voice);
  const voiceModel = activeModel(voice);
  const { members, settings, selectMembers } = useStore();
  const shop = useShopping();
  const todos = useTodos();
  const localCal = useLocalEvents();
  const bdays = useBirthdays();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const { places } = useWeatherSettings();
  const [phase, setPhase] = useState<Phase>({ s: 'idle' });
  const [level, setLevel] = useState(0);
  const [typed, setTyped] = useState('');
  const rec = useRef<Recording | null>(null);
  const abort = useRef<AbortController | null>(null);
  /** counts every new step; an older async step that finishes late sees it changed and gives up */
  const step = useRef(0);
  const [touched, setTouched] = useState(0);
  const [speaking, setSpeaking] = useState(0);
  const [wakeToast, setWakeToast] = useState<string | null>(null);
  const wakeToastTimer = useRef<number | undefined>(undefined);
  const installedAppsRef = useRef<InstalledApp[]>([]);

  // keep lightweight list of installed Android apps (without icons) ready for voice launching
  useEffect(() => {
    if (!isNative || !voiceKey) return;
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

  const close = useCallback(() => {
    step.current++;
    rec.current?.cancel();
    rec.current = null;
    abort.current?.abort();
    stopSpeaking();
    setSpeaking(0);
    setPhase({ s: 'idle' });
    setTyped('');
    onDismissWakeError?.();
  }, [onDismissWakeError]);

  const effectivePhase = useMemo<Phase>(
    () =>
      phase.s === 'idle' && wakeError
        ? {
            s: 'error',
            message: wakeError === 'permission' ? t('voice.wakePermDenied') : t('voice.wakeStartFailed'),
            canType: Boolean(voiceKey),
            appSettings: wakeError === 'permission' && isNative,
          }
        : phase,
    [phase, wakeError, voiceKey],
  );

  // report active voice session to App so auto-sleep never fires mid-command
  useEffect(() => {
    onActiveChange?.(effectivePhase.s !== 'idle' || speaking > 0);
  }, [effectivePhase.s, speaking, onActiveChange]);

  // pause native wake-word audio capture while WebView records a command or TTS is speaking
  const micBusy = effectivePhase.s === 'listening' || (effectivePhase.s === 'who' && effectivePhase.listening) || speaking > 0;
  useEffect(() => {
    if (!isNative) return;
    setWakeWordPaused(micBusy);
  }, [micBusy]);
  useEffect(() => () => setWakeWordPaused(false), []);

  // results and errors close by themselves after a short while (waiting for TTS to finish first)
  useEffect(() => {
    if (effectivePhase.s !== 'result' && effectivePhase.s !== 'error') return;
    if (speaking > 0) return;
    const quiet = effectivePhase.s === 'result' && isQuiet(effectivePhase.cmd) && !effectivePhase.applied.speech.length;
    const ms = effectivePhase.s === 'error' ? ERROR_MS : quiet ? SHOWN_MS : RESULT_MS;
    const t = setTimeout(close, ms);
    return () => clearTimeout(t);
  }, [effectivePhase, speaking, touched, close]);

  // Escape closes the card
  useEffect(() => {
    if (effectivePhase.s === 'idle') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [effectivePhase.s, close]);

  const speak = useCallback(
    (text: string) => {
      if (!voice.speak || !text) return;
      setSpeaking((n) => n + 1);
      void speakAloud(text).finally(() => setSpeaking((n) => Math.max(0, n - 1)));
    },
    [voice.speak],
  );

  const lang = useLanguage();
  const moduleLabel = (id: ModuleId) => {
    if (isMiniAppModuleId(id)) {
      const extId = miniAppIdOf(id);
      const ext = miniApps.installed.find((m) => m.manifest.id === extId);
      if (ext) return pickLocalized(ext.manifest.name, ext.manifest.id, lang);
    }
    return MODULES.find((m) => m.id === id)?.label ?? id;
  };

  /** carries out a complete command: changes, screen, answers */
  const finish = (cmd: Command) => {
    const applied = applyCommand(cmd, {
      items: [...BUILTIN, ...shop.custom],
      list: shop.list,
      add: shop.add,
      setQty: shop.setQty,
      createItem: shop.createItem,
      removeItem: shop.removeItem,
      check: shop.check,
      restore: shop.restore,
      clearShopping: shop.clearList,
      restoreShopping: shop.restoreList,
      members,
      todos: todos.todos,
      upsertTodo: todos.upsert,
      removeTodo: todos.remove,
      localCalendarEnabled: settings.localCalendarEnabled,
      localEvents: localCal.events,
      upsertLocalEvent: localCal.upsert,
      removeLocalEvent: localCal.remove,
      birthdaysCalendarEnabled: isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps),
      birthdays: bdays.birthdays,
      upsertBirthday: bdays.upsert,
      removeBirthday: bdays.remove,
      startTimer: addTimer,
      cancelTimer,
    });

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
      } else {
        const who = resolveShowMembers(members, cmd);
        // "Stundenplan von Jan": update person filter and explicitly target TimetableModule (never overwrite global filter for games)
        if (module !== 'games' && who.length) selectMembers(who.map((m) => m.id));
        if (module === 'calendar') requestCalendar({ view, date: date ? fromYmd(date) : undefined });
        if (module === 'finance' && financeTab) requestFinanceTab(financeTab);
        if (module === 'timetable' && who.length) {
          requestTimetable(who.length === members.length ? [] : who.map((m) => m.id));
        }
        const resolvedGame = module === 'games' ? (game ?? resolveGameFromText(cmd.transcript)) : undefined;
        if (module === 'games') {
          if (who.length === 1) setPlayer(who[0].id);
          requestGame(resolvedGame ?? null);
        }
        onOpenModule(module);
        const label = moduleLabel(module);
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
      if (started && isQuiet(cmd)) {
        playSound('voiceOk');
        close();
        return;
      }
      shown = started ? t('voice.screensaverStarted') : t('voice.screensaverSetup');
    } else if (cmd.screensaver === 'stop') {
      onStopScreensaver?.();
      shown = shown ?? t('voice.screensaverStopped');
    }

    let launched = false;
    if (cmd.launchApp) {
      const nativeMatch = isNative ? findInstalledApp(installedAppsRef.current, cmd.launchApp) : undefined;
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
          if (who.length === 1) setPlayer(who[0].id);
          requestGame(fallbackGame);
          onOpenModule('games');
          shown = t('voice.opened', { module: t(`games.${fallbackGame}.name`) });
        }
      } else if (!isNative) {
        const msg = t('voice.appWebOnly');
        applied.lines.push({ icon: '📱', text: msg });
        applied.speech.push(msg);
      } else if (nativeMatch) {
        launched = true;
        onStopScreensaver?.();
        shown = t('voice.appLaunched', { name: nativeMatch.label });
        void launchApp(nativeMatch).catch(() => {
          const msg = t('apps.startFailed', { name: nativeMatch.label });
          setPhase({ s: 'error', message: msg });
          speak(msg);
        });
      } else {
        const msg = t('voice.appNotFound', { name: cmd.launchApp });
        applied.lines.push({ icon: '📱', text: msg });
        applied.speech.push(msg);
      }
    }

    setPhase({ s: 'result', cmd, applied, shown });
    if (applied.lines.length > 0 || cmd.screensaver || launched) playSound('voiceOk');
    // "zeig …", screensaver and app launch stay quiet; questions & errors speak
    const said = [...applied.speech];
    if (cmd.reply) said.push(cmd.reply);
    else if (isEmpty(cmd)) said.push(t('voice.notUnderstood'));
    if (said.length) speak(said.join(' '));
  };

  const run = async (inputs: VoiceInput[], followUp = false) => {
    const my = ++step.current;
    setPhase({ s: 'thinking' });
    const ctrl = new AbortController();
    abort.current = ctrl;
    const hidden = new Set(shop.hidden);
    try {
      const { cmd, model } = await understand(
        inputs,
        {
          now: new Date(),
          members: members.map((m) => m.name),
          places: places.map((p) => p.name),
          pantry: [...BUILTIN.filter((i) => !hidden.has(i.id)), ...shop.custom].map((i) => i.name),
          todos: todos.todos
            .filter((x) => !x.done)
            .slice(0, 40)
            .map((x) => x.text),
          localEvents: settings.localCalendarEnabled ? localCal.events.slice(0, 40).map((e) => `${e.title} (${e.date})`) : [],
          localCalendarEnabled: settings.localCalendarEnabled,
          birthdays: isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps)
            ? bdays.birthdays.slice(0, 40).map((b) => `${b.name} (${b.day}.${b.month}.)`)
            : [],
          birthdaysCalendarEnabled: isAnyModuleEnabled('birthdays', settings.schoolEnabled, games.enabled, miniApps),
          apps: isNative ? installedAppsRef.current.map((a) => a.label) : undefined,
          miniApps: miniApps.installed.filter((m) => m.enabled).map((m) => pickLocalized(m.manifest.name, m.manifest.id, lang)),
        },
        { provider: voice.provider, apiKey: voiceKey, model: voiceModel, fallbackModel: defaultModelFor(voice.provider) },
        ctrl.signal,
      );
      // the chosen model was gone and the default answered: keep using that
      if (model !== voiceModel) updateVoiceSettings(voice.provider === 'openai' ? { openaiModel: model } : { model });
      if (ctrl.signal.aborted || step.current !== my) return;
      if (!cmd.transcript && isEmpty(cmd)) {
        setPhase({ s: 'error', message: t('voice.nothingUnderstood'), canType: true });
        return;
      }
      if (missingWho(cmd, members)) {
        if (followUp) setPhase({ s: 'error', message: t('voice.needName'), canType: true });
        else void askWho(cmd, inputs);
        return;
      }
      finish(cmd);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      playSound('voiceError');
      setPhase({
        s: 'error',
        message: e instanceof VoiceError ? e.message : t('voice.wentWrong'),
        canType: true,
        settings: e instanceof VoiceError && e.settings,
      });
    } finally {
      if (abort.current === ctrl) abort.current = null;
    }
  };

  /** records once; null = nothing said (or cancelled), errors are shown */
  const record = async (my: number): Promise<VoiceInput | null> => {
    setLevel(0);
    try {
      const r = await startRecording(setLevel);
      rec.current = r;
      const blob = await r.done;
      if (rec.current !== r || step.current !== my) return null; // cancelled
      rec.current = null;
      return blob ? { kind: 'audio', ...(await toModelAudio(blob)) } : null;
    } catch (e) {
      if (step.current === my) setPhase({ s: 'error', message: e instanceof MicError ? e.message : t('voice.micFailed'), canType: true });
      return null;
    }
  };

  const listen = async () => {
    stopSpeaking();
    const my = ++step.current;
    if (!micSupported()) {
      setPhase({ s: 'typing' });
      return;
    }
    setPhase({ s: 'listening' });
    playSound('voiceStart');
    const input = await record(my);
    if (step.current !== my) return;
    if (!input) {
      setPhase((p) => (p.s === 'listening' ? { s: 'error', message: t('voice.nothingHeard'), canType: true } : p));
      return;
    }
    await run([input]);
  };

  /** "Für wen?": ask (aloud if wanted), then listen for the answer – a tapped name works as well */
  const askWho = async (cmd: Command, inputs: VoiceInput[]) => {
    const my = ++step.current;
    setPhase({ s: 'who', cmd, inputs, listening: false });
    if (voice.speak) await speakAloud(t('voice.whoQuestion'));
    // typed requests get the buttons only
    if (step.current !== my || inputs[0]?.kind !== 'audio' || !micSupported()) return;
    setPhase({ s: 'who', cmd, inputs, listening: true });
    const answer = await record(my);
    if (step.current !== my) return;
    if (!answer) {
      setPhase({ s: 'who', cmd, inputs, listening: false });
      return;
    }
    await run([...inputs, { kind: 'text', text: t('voice.followUpNote') }, answer], true);
  };

  /** a name tapped on the "Für wen?" card */
  const pick = (cmd: Command, names: string[]) => {
    step.current++;
    rec.current?.cancel();
    rec.current = null;
    stopSpeaking();
    finish(fillWho(cmd, members, names));
  };

  const onFab = () => {
    if (phase.s === 'listening' || (phase.s === 'who' && phase.listening)) rec.current?.stop();
    else if (phase.s === 'thinking') return;
    else void listen();
  };

  const toggleWakeWord = () => {
    if (!isNative) return;
    const next = !voice.wakeWord;
    updateVoiceSettings({ wakeWord: next });
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(15);
      } catch {
        // vibration optional
      }
    }
    playSound(next ? 'voiceStart' : 'shopPop');
    showWakeToast(next ? (wakeQuiet ? t('voice.wakeOnQuietToast') : t('voice.wakeOnToast')) : t('voice.wakeOffToast'));
  };

  // keep latest refs so native wakeword subscription never drops events during re-renders
  const wakeRef = useRef({ phase: effectivePhase, listen, onWakeActivity, wakeTestActive });
  useEffect(() => {
    wakeRef.current = { phase: effectivePhase, listen, onWakeActivity, wakeTestActive };
  });

  useEffect(() => {
    if (!isNative || !voiceKey) return;
    let settleTimer: number | undefined;
    const unsub = onWakeWord(() => {
      const cur = wakeRef.current;
      if (cur.wakeTestActive) return;
      cur.onWakeActivity?.();
      if (cur.phase.s === 'listening' || cur.phase.s === 'thinking') return;
      // brief settle so Android AudioFlinger finishes releasing the native AudioRecord before getUserMedia opens it
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!wakeRef.current.wakeTestActive) void wakeRef.current.listen();
      }, 70);
    });
    return () => {
      window.clearTimeout(settleTimer);
      unsub();
    };
  }, [voiceKey]);

  const fabPress = useTapOrLongPress(onFab, toggleWakeWord, 550);

  if (!voiceKey && effectivePhase.s === 'idle') return null;

  const fabListening = effectivePhase.s === 'listening' || (effectivePhase.s === 'who' && effectivePhase.listening);
  const fabWakeOn = isNative && voice.wakeWord && !wakeQuiet;
  const fabWakeQuiet = isNative && voice.wakeWord && wakeQuiet;
  const fabLabel = fabListening
    ? t('voice.stop')
    : fabWakeOn
      ? t('voice.wakeActiveLabel')
      : fabWakeQuiet
        ? t('voice.wakeQuietLabel')
        : isNative
          ? t('voice.wakeHoldHint')
          : t('voice.command');

  return (
    <>
      {effectivePhase.s !== 'idle' && (
        <div
          className="voice-card"
          role="dialog"
          aria-label={t('voice.title')}
          aria-live="polite"
          onPointerDown={() => setTouched((n) => n + 1)}
        >
          <button className="voice-close" onClick={close} aria-label={t('common.close')}>
            ×
          </button>

          {effectivePhase.s === 'listening' && (
            <div className="voice-status">
              <strong>{t('voice.listening')}</strong>
              <span className="muted">{t('voice.example')}</span>
              <button
                className="voice-link"
                onClick={() => {
                  step.current++;
                  rec.current?.cancel();
                  rec.current = null;
                  setPhase({ s: 'typing' });
                }}
              >
                {t('voice.rather')}
              </button>
            </div>
          )}

          {effectivePhase.s === 'thinking' && (
            <div className="voice-status">
              <span className="voice-dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              <strong>{t('voice.moment')}</strong>
            </div>
          )}

          {effectivePhase.s === 'typing' && (
            <form
              className="voice-type"
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) void run([{ kind: 'text', text: typed.trim() }]);
              }}
            >
              <input
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={t('voice.typePlaceholder')}
                aria-label={t('voice.typeLabel')}
                enterKeyHint="send"
              />
              <button className="btn primary" type="submit" disabled={!typed.trim()}>
                {t('voice.go')}
              </button>
            </form>
          )}

          {effectivePhase.s === 'who' && (
            <div className="voice-status">
              {effectivePhase.cmd.transcript && <p className="voice-transcript">„{effectivePhase.cmd.transcript}“</p>}
              <strong>{t('voice.whoQuestion')}</strong>
              <div className="voice-who">
                {members.map((m) => (
                  <button key={m.id} className="btn" style={{ borderColor: m.color }} onClick={() => pick(effectivePhase.cmd, [m.name])}>
                    {m.name}
                  </button>
                ))}
                <button className="btn" onClick={() => pick(effectivePhase.cmd, [EVERYONE])}>
                  {t('voice.everyone')}
                </button>
              </div>
              {effectivePhase.listening && <span className="muted">{t('voice.whoListening')}</span>}
            </div>
          )}

          {effectivePhase.s === 'error' && (
            <div className="voice-status">
              <strong>{effectivePhase.message}</strong>
              <div className="voice-actions">
                {voiceKey && (
                  <button
                    className="btn primary"
                    onClick={() => {
                      onDismissWakeError?.();
                      void listen();
                    }}
                  >
                    {t('voice.again')}
                  </button>
                )}
                {effectivePhase.canType && (
                  <button
                    className="btn"
                    onClick={() => {
                      step.current++;
                      onDismissWakeError?.();
                      setPhase({ s: 'typing' });
                    }}
                  >
                    {t('voice.type')}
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
                {effectivePhase.appSettings && isNative && (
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
            <div className="voice-result">
              {effectivePhase.cmd.transcript && <p className="voice-transcript">„{effectivePhase.cmd.transcript}“</p>}
              {effectivePhase.applied.lines.map((l, i) => (
                <div key={i} className={`voice-line ${effectivePhase.undone ? 'undone' : ''}`}>
                  <span className="voice-line-icon" aria-hidden>
                    {l.icon}
                  </span>
                  <span>{l.text}</span>
                </div>
              ))}
              {effectivePhase.cmd.askShopping && <ShoppingAnswer speak={speak} />}
              {effectivePhase.cmd.askTodos.map((q, i) => (
                <TodosAnswer key={`t${i}`} req={q} speak={speak} />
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
              {effectivePhase.shown && (
                <div className="voice-line">
                  <span className="voice-line-icon" aria-hidden>
                    {effectivePhase.cmd.show
                      ? MODULES.find((m) => m.id === effectivePhase.cmd.show!.module)?.icon
                      : effectivePhase.cmd.launchApp
                        ? '📱'
                        : effectivePhase.cmd.screensaver === 'stop'
                          ? '☀️'
                          : '🖼️'}
                  </span>
                  <span>{effectivePhase.shown}</span>
                </div>
              )}
              {effectivePhase.cmd.reply && <p className="voice-reply">{effectivePhase.cmd.reply}</p>}
              {isEmpty(effectivePhase.cmd) && <p className="voice-reply">{t('voice.notUnderstood')}</p>}
              <div className="voice-actions">
                {effectivePhase.applied.undo && !effectivePhase.undone && (
                  <button
                    className="btn"
                    onClick={() => {
                      effectivePhase.applied.undo!();
                      setPhase({ ...effectivePhase, undone: true });
                    }}
                  >
                    {t('dashboard.undo')}
                  </button>
                )}
                {effectivePhase.undone && <span className="muted">{t('voice.undone')}</span>}
                <button className="btn primary" onClick={() => void listen()}>
                  {t('voice.more')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {wakeToast && effectivePhase.s === 'idle' && (
        <div className="voice-wake-toast" role="status" aria-live="polite">
          {wakeToast}
        </div>
      )}

      {voiceKey && (
        <button
          className={`voice-fab ${fabListening ? 'listening' : ''} ${effectivePhase.s === 'thinking' ? 'thinking' : ''} ${fabWakeOn ? 'wake-on' : ''} ${fabWakeQuiet ? 'wake-quiet' : ''}`}
          style={{ ['--lvl' as string]: level }}
          {...(isNative ? fabPress : { onClick: onFab })}
          aria-label={fabLabel}
          title={fabLabel}
        >
          {fabWakeOn && !fabListening ? <WakeWaveIcon /> : <MicIcon />}
        </button>
      )}
    </>
  );
}
