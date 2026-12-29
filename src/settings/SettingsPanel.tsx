import { DraftContext, type SettingsDrafts } from './drafts';
import { SettingsStepContext } from '../components/Modal';
import { publicDemo } from '../lib/publicDemo';
import { pilotEnabled } from '../lib/familyPilot';
import {
  Fragment,
  Suspense,
  useEffect,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useIsPhone } from '../lib/hooks';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Modal, useModalClose } from '../components/Modal';
import type { CalendarSection } from './CalendarsTab';
import type { WakeWordTestControls } from './WakeWordTest';
import { lazyNamed, preloadWhenIdle } from '../lib/lazy';
import { t, useLanguage } from '../i18n';
import { externalWappIconName, GlyphIcon, type IconName } from '../components/Icon';
import { moduleOrderStore, type ModuleId } from '../components/ModuleNav';
import { usePersisted } from '../lib/persisted';
import { useGamesSettings } from '../games/store';
import { pickLocalized } from '../modules/manifest';
import { useMiniApps } from '../modules/miniAppsStore';
import {
  BUILTIN_MINI_APP_DEFS,
  isAnyModuleEnabled,
  isMiniAppSettingsTab,
  miniAppSettingsPluginOf,
  toMiniAppModuleId,
  type BuiltInMiniAppSettingsId,
  type MiniAppSettingsTabId,
} from '../modules/registry';
import { useStore } from '../store';
import type { CorePanelTab, PanelTab, SettingsTab } from './settingsTabs';

export type { SettingsTab } from './settingsTabs';

const FamilyTab = lazyNamed(() => import('./FamilyTab'), 'FamilyTab');
const CalendarsTab = lazyNamed(() => import('./CalendarsTab'), 'CalendarsTab');
const MyDaySettingsTab = lazyNamed(() => import('./MyDaySettingsTab'), 'MyDaySettingsTab');
const TemplatesTab = lazyNamed(() => import('./TemplatesTab'), 'TemplatesTab');
const MiniAppsTab = lazyNamed(() => import('./MiniAppsTab'), 'MiniAppsTab');
const DesignTab = lazyNamed(() => import('./DesignTab'), 'DesignTab');
const SoundsTab = lazyNamed(() => import('./SoundsTab'), 'SoundsTab');
const VoiceTab = lazyNamed(() => import('./VoiceTab'), 'VoiceTab');
const DeviceTab = lazyNamed(() => import('./DeviceTab'), 'DeviceTab');
const FamilyConnection = lazyNamed(() => import('./FamilyConnection'), 'FamilyConnection');
const BackupTab = lazyNamed(() => import('./BackupTab'), 'BackupTab');
const AboutTab = lazyNamed(() => import('./AboutTab'), 'AboutTab');
const MiniAppSettingsTab = lazyNamed(() => import('./MiniAppSettingsTab'), 'MiniAppSettingsTab');

const TAB_LOADERS: Record<CorePanelTab, { preload: () => Promise<void>; isLoaded?: () => boolean }> = {
  family: FamilyTab,
  calendars: CalendarsTab,
  myday: MyDaySettingsTab,
  templates: TemplatesTab,
  miniApps: MiniAppsTab,
  design: DesignTab,
  sounds: SoundsTab,
  voice: VoiceTab,
  device: DeviceTab,
  sync: FamilyConnection,
  backup: BackupTab,
  about: AboutTab,
};

const BUILTIN_ICON_MAP: Record<BuiltInMiniAppSettingsId, IconName> = {
  timetable: 'timetable',
  pinboard: 'pinboard',
  shopping: 'shopping',
  birthdays: 'birthdays',
  meds: 'meds',
  waste: 'waste',
  cycle: 'cycle',
  meals: 'meals',
  training: 'training',
  study: 'study',
  timer: 'timer',
  departures: 'departures',
  finance: 'finance',
  prepping: 'prepping',
  cleaning: 'cleaning',
  reminders: 'reminders',
  pets: 'pets',
  health: 'health',
  flatshare: 'flatshare',
  weather: 'weather',
  frame: 'frame',
  games: 'games',
  apps: 'apps',
};

interface TabGroup {
  id: 'content' | 'experience' | 'system';
  tabs: { id: CorePanelTab; icon: string }[];
}

/** Three core groups (content, look & sound, device & data); a 4th dynamic group lists Mini-App settings plugins. */
const GROUPS: TabGroup[] = [
  {
    id: 'content',
    tabs: [
      { id: 'family', icon: '👨‍👩‍👧' },
      { id: 'calendars', icon: '📅' },
      { id: 'myday', icon: '⭕' },
      { id: 'miniApps', icon: '🧩' },
    ],
  },
  {
    id: 'experience',
    tabs: [
      { id: 'design', icon: '🎨' },
      { id: 'templates', icon: '✨' },
      { id: 'sounds', icon: '🔔' },
    ],
  },
  {
    id: 'system',
    tabs: [
      { id: 'device', icon: '📱' },
      { id: 'sync', icon: '🔄' },
      { id: 'voice', icon: '🎙️' },
      { id: 'backup', icon: '💾' },
    ],
  },
];

const hiddenInDemo = (tab: string) => (tab === 'sync' && !pilotEnabled) || (publicDemo && ['calendars', 'voice', 'backup'].includes(tab));
function resolveInitial(initialTab?: SettingsTab): { tab: PanelTab; calSection: CalendarSection } {
  if (initialTab === 'holidays') return { tab: 'calendars', calSection: 'holidays' };
  if (initialTab === 'view') return { tab: 'calendars', calSection: 'view' };
  if (initialTab === 'wappStore') return { tab: 'miniApps', calSection: 'sources' };
  return { tab: initialTab ?? 'family', calSection: 'sources' };
}

export function SettingsPanel({
  backRef,
  onClose,
  initialTab,
  wakeWordTest,
  onOpenExtSettings,
  onOpenWappStore,
}: {
  backRef?: RefObject<(() => boolean) | null>;
  onClose: () => void;
  initialTab?: SettingsTab;
  wakeWordTest: WakeWordTestControls;
  onOpenExtSettings?: (extId: string) => void;
  onOpenWappStore: (target?: { section?: 'wapps' | 'designs'; id?: string; openPermissions?: boolean }) => void;
}) {
  const initial = resolveInitial(initialTab);
  const [tab, setTab] = useState<PanelTab>(hiddenInDemo(initial.tab) ? 'family' : initial.tab);
  const [calSection, setCalSection] = useState<CalendarSection>(initial.calSection);
  const { settings, members } = useStore();
  const compact = useIsPhone(760);
  const [overview, setOverview] = useState(() => compact && !initialTab && members.length > 0);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<SettingsDrafts>({});
  const dirty = Object.keys(drafts).length > 0;
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const stepBack = useRef<(() => void) | null>(null);
  const registerBack = useCallback((handler: () => void) => {
    const previous = stepBack.current;
    stepBack.current = handler;
    return () => {
      stepBack.current = previous;
    };
  }, []);
  const origin = useRef<HTMLElement | null>(null);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const nav = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const showList = compact && overview;
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const moduleOrder = usePersisted(moduleOrderStore);
  const lang = useLanguage();

  const miniAppPlugins = useMemo(() => {
    const builtIn = BUILTIN_MINI_APP_DEFS.filter(
      (m) => m.hasSettingsPlugin && isAnyModuleEnabled(m.id, settings.schoolEnabled, games.enabled, miniApps),
    ).map((m) => ({
      id: `miniapp:${m.id as BuiltInMiniAppSettingsId}` as MiniAppSettingsTabId,
      moduleId: m.id as ModuleId,
      icon: m.icon,
      iconName: BUILTIN_ICON_MAP[m.id as BuiltInMiniAppSettingsId],
      label: t(`nav.${m.id}`),
      note: t(`settings.miniAppNotes.${m.id as BuiltInMiniAppSettingsId}`),
    }));
    const external = miniApps.installed
      .filter((m) => m.enabled && m.manifest.hasSettings)
      .map((m) => ({
        id: `miniapp:ext:${m.manifest.id}` as MiniAppSettingsTabId,
        moduleId: toMiniAppModuleId(m.manifest.id),
        icon: m.manifest.icon,
        iconName: externalWappIconName(m.manifest.id),
        label: pickLocalized(m.manifest.name, m.manifest.id, lang),
        note: pickLocalized(m.manifest.description, t('miniApps.appSettings'), lang),
      }));
    const all = [...builtIn, ...external];
    const orderIdx = new Map<ModuleId, number>(moduleOrder.map((id, i) => [id, i]));
    return all.sort((a, b) => {
      const ia = orderIdx.get(a.moduleId) ?? Number.MAX_SAFE_INTEGER;
      const ib = orderIdx.get(b.moduleId) ?? Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
  }, [settings.schoolEnabled, games.enabled, miniApps, moduleOrder, lang]);

  const androidPlugin = useMemo(() => miniAppPlugins.find((p) => p.id === 'miniapp:apps'), [miniAppPlugins]);
  const wappPlugins = useMemo(() => miniAppPlugins.filter((p) => p.id !== 'miniapp:apps'), [miniAppPlugins]);

  const activePlugin = isMiniAppSettingsTab(tab) ? miniAppPlugins.find((p) => p.id === tab) : undefined;
  const effectiveTab: PanelTab = isMiniAppSettingsTab(tab) && !activePlugin ? 'miniApps' : tab;

  const info = activePlugin
    ? { label: activePlugin.label, note: activePlugin.note }
    : { label: t(`settings.tabs.${effectiveTab as CorePanelTab}`), note: t(`settings.notes.${effectiveTab as CorePanelTab}`) };

  // Preload remaining settings tabs smoothly during idle frames so switching tabs never stalls
  useEffect(() => {
    const rest = [
      ...(Object.keys(TAB_LOADERS) as CorePanelTab[]).filter((k) => k !== initial.tab).map((k) => TAB_LOADERS[k]),
      ...(isMiniAppSettingsTab(initial.tab) ? [] : [MiniAppSettingsTab]),
    ];
    return preloadWhenIdle(rest, 80, 50);
  }, [initial.tab]);

  const guard = (action: () => void) => {
    if (dirty) setDiscard(() => action);
    else action();
  };
  const select = (id: PanelTab) => {
    const open = () => {
      if (id === 'calendars' && effectiveTab !== id) setCalSection('sources');
      setTab(id);
      setOverview(false);
    };
    open();
  };
  const back = () => {
    if (stepBack.current) {
      stepBack.current();
      return true;
    }
    if (compact && !showList) {
      setOverview(true);
      return true;
    }
    if (dirty) {
      guard(onClose);
      return true;
    }
    return false;
  };
  useImperativeHandle(backRef, () => back);
  const previousList = useRef(showList);
  useLayoutEffect(() => {
    if (showList && !previousList.current) {
      const target =
        nav.current?.querySelector<HTMLElement>('[aria-current="true"],[aria-current="page"]') ?? nav.current?.querySelector('input');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    } else if (!showList && compact) heading.current?.focus({ preventScroll: true });
    previousList.current = showList;
  }, [showList, compact, effectiveTab]);
  // Optional hyphens guide wrapping, but must be invisible to search in either direction.
  const searchable = (text: string) => text.replaceAll('\u00ad', '').toLocaleLowerCase();
  const needle = searchable(query.trim());
  const matches = (label: string, note: string) => searchable(`${label} ${note}`).includes(needle);
  const matchesCore = (id: CorePanelTab) => !hiddenInDemo(id) && matches(t(`settings.tabs.${id}`), t(`settings.notes.${id}`));
  const filteredPlugins = wappPlugins.filter((p) => matches(p.label, p.note));
  const showAndroid = androidPlugin && matches(androidPlugin.label, androidPlugin.note);
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter((x) => matchesCore(x.id) || (x.id === 'device' && showAndroid)) })).filter(
    (g) => g.tabs.length,
  );

  return (
    <Modal onClose={onClose} onBack={back} dismissible={!dirty} label={t('settings.title')}>
      <DraftContext.Provider value={{ values: drafts, set: setDrafts }}>
        <SettingsStepContext.Provider value={{ target, registerBack }}>
          <div
            className="modal settings"
            onFocusCapture={(e) => {
              // React focus events from a portal also bubble through the underlying page.
              if (!e.currentTarget.contains(e.target)) return;
              origin.current?.removeAttribute('data-step-origin');
              origin.current = e.target;
              e.target.setAttribute('data-step-origin', '');
            }}
          >
            <nav ref={nav} hidden={compact && !showList} className="settings-nav" aria-label={t('app.sections')}>
              <div className="settings-index-head">
                <h2>{t('settings.title')}</h2>
                {compact &&
                  (dirty ? (
                    <button className="btn primary" onClick={() => guard(onClose)}>
                      {t('common.done')}
                    </button>
                  ) : (
                    <SettingsDoneButton onClose={onClose} />
                  ))}
              </div>
              <input
                className="settings-search"
                type="search"
                placeholder={t('settings.searchSections')}
                aria-label={t('settings.searchSections')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {!groups.length && !filteredPlugins.length && !matchesCore('about') && <p role="status">{t('settings.noSections')}</p>}
              {groups.map((g, gi) => (
                <Fragment key={g.id}>
                  <div className={`settings-nav-group ${gi === 0 ? 'first' : ''}`}>{t(`settings.groups.${g.id}`)}</div>
                  {g.tabs.map((x) => (
                    <Fragment key={x.id}>
                      {matchesCore(x.id) && (
                        <button
                          className={`settings-nav-item ${effectiveTab === x.id ? 'active' : ''}`}
                          data-tab={x.id}
                          onPointerEnter={() => void TAB_LOADERS[x.id].preload()}
                          onClick={() => select(x.id)}
                          aria-current={effectiveTab === x.id}
                        >
                          <span className="settings-nav-icon" aria-hidden>
                            <GlyphIcon glyph={x.icon} name={(x.id === 'calendars' ? 'calendar' : x.id) as IconName} />
                          </span>
                          <span className="settings-nav-label">{t(`settings.tabs.${x.id}`)}</span>
                        </button>
                      )}
                      {x.id === 'device' && androidPlugin && showAndroid && (
                        <button
                          className={`settings-nav-item ${effectiveTab === androidPlugin.id ? 'active' : ''}`}
                          data-tab={androidPlugin.id}
                          onPointerEnter={() => void MiniAppSettingsTab.preload()}
                          onClick={() => select(androidPlugin.id)}
                          aria-current={effectiveTab === androidPlugin.id}
                        >
                          <span className="settings-nav-icon" aria-hidden>
                            <GlyphIcon glyph={androidPlugin.icon} name={androidPlugin.iconName} />
                          </span>
                          <span className="settings-nav-label">{androidPlugin.label}</span>
                        </button>
                      )}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
              {filteredPlugins.length > 0 && (
                <>
                  <div className="settings-nav-group">{t('settings.groups.miniApps')}</div>
                  {filteredPlugins.map((p) => (
                    <button
                      key={p.id}
                      className={`settings-nav-item ${tab === p.id ? 'active' : ''}`}
                      data-tab={p.id}
                      onPointerEnter={() => void MiniAppSettingsTab.preload()}
                      onClick={() => select(p.id)}
                      aria-current={tab === p.id}
                    >
                      <span className="settings-nav-icon" aria-hidden>
                        <GlyphIcon glyph={p.icon} name={p.iconName} />
                      </span>
                      <span className="settings-nav-label">{p.label}</span>
                    </button>
                  ))}
                </>
              )}
              {matchesCore('about') && (
                <button
                  type="button"
                  className={`settings-brand ${effectiveTab === 'about' ? 'active' : ''}`}
                  data-tab="about"
                  aria-current={effectiveTab === 'about' ? 'page' : undefined}
                  onPointerEnter={() => void TAB_LOADERS.about.preload()}
                  onClick={() => select('about')}
                >
                  <strong>{t('app.title')}</strong>
                  <span className="settings-brand-tagline">{t('app.tagline')}</span>
                  <small>{t('app.slogan')}</small>
                  <span className="settings-brand-cta">
                    <span>{t('settings.tabs.about')}</span>
                    <span aria-hidden>›</span>
                  </span>
                </button>
              )}
            </nav>
            <div className="settings-main" hidden={showList}>
              <div className="settings-head">
                {compact && (
                  <button className="icon-btn" aria-label={t('common.back')} onClick={back}>
                    ‹
                  </button>
                )}
                <div className="settings-title">
                  <h3 ref={heading} tabIndex={-1}>
                    {info.label}
                  </h3>
                  <span className="muted">{info.note}</span>
                </div>
                {dirty ? (
                  <button className="btn primary" onClick={() => guard(onClose)}>
                    {t('common.done')}
                  </button>
                ) : (
                  <SettingsDoneButton onClose={onClose} />
                )}
              </div>
              {!showList && (
                <ErrorBoundary label={info.label} resetKey={effectiveTab} retrySec={0}>
                  <Suspense fallback={null}>
                    <div className="settings-body" key={effectiveTab}>
                      {effectiveTab === 'family' && (
                        <FamilyTab
                          onGoCalendars={() => {
                            setCalSection('sources');
                            setTab('calendars');
                          }}
                        />
                      )}
                      {effectiveTab === 'calendars' && <CalendarsTab initialSection={calSection} />}
                      {effectiveTab === 'myday' && <MyDaySettingsTab />}
                      {effectiveTab === 'miniApps' && (
                        <MiniAppsTab
                          onBrowse={() => guard(() => onOpenWappStore())}
                          onOpenPermissions={(wappId) => guard(() => onOpenWappStore({ id: wappId, openPermissions: true }))}
                        />
                      )}
                      {effectiveTab === 'templates' && <TemplatesTab />}
                      {effectiveTab === 'design' && (
                        <DesignTab onOpenDesignStore={() => guard(() => onOpenWappStore({ section: 'designs' }))} />
                      )}
                      {effectiveTab === 'sounds' && <SoundsTab />}
                      {effectiveTab === 'voice' && <VoiceTab wakeWordTest={wakeWordTest} />}
                      {effectiveTab === 'device' && <DeviceTab />}
                      {effectiveTab === 'sync' && pilotEnabled && <FamilyConnection />}
                      {effectiveTab === 'backup' && <BackupTab />}
                      {effectiveTab === 'about' && <AboutTab />}
                      {activePlugin && isMiniAppSettingsTab(effectiveTab) && (
                        <MiniAppSettingsTab
                          pluginId={miniAppSettingsPluginOf(effectiveTab)}
                          onOpenExtSettings={onOpenExtSettings ? (id) => guard(() => onOpenExtSettings(id)) : undefined}
                          onOpenWappPermissions={(wappId) => guard(() => onOpenWappStore({ id: wappId, openPermissions: true }))}
                          onOpenVoiceSettings={() => setTab('voice')}
                          onOpenSoundsSettings={() => setTab('sounds')}
                        />
                      )}
                    </div>
                  </Suspense>
                </ErrorBoundary>
              )}
            </div>
          </div>
          {discard && (
            <ConfirmDialog
              title={t('settings.unsaved')}
              cancelLabel={t('settings.keepEditing')}
              confirmLabel={t('settings.discardChanges')}
              onClose={() => setDiscard(null)}
              onConfirm={() => {
                setDiscard(null);
                discard();
              }}
            >
              {t('settings.discardDrafts')}
            </ConfirmDialog>
          )}
        </SettingsStepContext.Provider>
      </DraftContext.Provider>
      <div className="settings-step-host" ref={setTarget} />
    </Modal>
  );
}

function SettingsDoneButton({ onClose }: { onClose: () => void }) {
  const smoothClose = useModalClose(onClose);
  return (
    <button className="btn primary" onClick={smoothClose}>
      {t('common.done')}
    </button>
  );
}
