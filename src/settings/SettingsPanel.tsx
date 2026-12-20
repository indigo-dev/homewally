import { publicDemo } from '../lib/publicDemo';
import { pilotEnabled } from '../lib/familyPilot';
import { Fragment, Suspense, useEffect, useMemo, useState } from 'react';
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
  type BuiltInMiniAppSettingsId,
  type MiniAppSettingsTabId,
} from '../modules/registry';
import { useStore } from '../store';

const FamilyTab = lazyNamed(() => import('./FamilyTab'), 'FamilyTab');
const CalendarsTab = lazyNamed(() => import('./CalendarsTab'), 'CalendarsTab');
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

type CorePanelTab =
  'family' | 'calendars' | 'templates' | 'miniApps' | 'design' | 'sounds' | 'voice' | 'device' | 'sync' | 'backup' | 'about';
type PanelTab = CorePanelTab | MiniAppSettingsTabId;
/** Includes deep links to sections within Calendars and Wapps. */
export type SettingsTab = PanelTab | 'holidays' | 'view' | 'wappStore';

const TAB_LOADERS: Record<CorePanelTab, { preload: () => Promise<void>; isLoaded?: () => boolean }> = {
  family: FamilyTab,
  calendars: CalendarsTab,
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
  todos: 'todos',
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
  onClose,
  initialTab,
  wakeWordTest,
  onOpenExtSettings,
  onOpenWappStore,
}: {
  onClose: () => void;
  initialTab?: SettingsTab;
  wakeWordTest: WakeWordTestControls;
  onOpenExtSettings?: (extId: string) => void;
  onOpenWappStore: (target?: { id: string; openPermissions?: boolean }) => void;
}) {
  const initial = resolveInitial(initialTab);
  const [tab, setTab] = useState<PanelTab>(hiddenInDemo(initial.tab) ? 'family' : initial.tab);
  const [calSection, setCalSection] = useState<CalendarSection>(initial.calSection);
  const { settings } = useStore();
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
        moduleId: `ext:${m.manifest.id}` as ModuleId,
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

  // On narrow horizontal navbars, keep active tab scrolled into view without forcing layout during entrance
  useEffect(() => {
    if (window.innerWidth > 760) return;
    const raf = requestAnimationFrame(() => {
      document.querySelector('.settings-nav-item.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return () => cancelAnimationFrame(raf);
  }, [tab]);

  return (
    <Modal onClose={onClose} label={t('settings.title')}>
      <div className="modal settings">
        <nav className="settings-nav" aria-label={t('app.sections')}>
          <h2>{t('settings.title')}</h2>
          {GROUPS.map((g, gi) => (
            <Fragment key={g.id}>
              <div className={`settings-nav-group ${gi === 0 ? 'first' : ''}`}>{t(`settings.groups.${g.id}`)}</div>
              {g.tabs
                .filter((x) => !hiddenInDemo(x.id))
                .map((x) => (
                  <Fragment key={x.id}>
                    <button
                      className={`settings-nav-item ${effectiveTab === x.id ? 'active' : ''}`}
                      data-tab={x.id}
                      onPointerEnter={() => void TAB_LOADERS[x.id].preload()}
                      onClick={() => {
                        if (x.id === 'calendars' && effectiveTab !== 'calendars') setCalSection('sources');
                        setTab(x.id);
                      }}
                      aria-current={effectiveTab === x.id}
                    >
                      <span className="settings-nav-icon" aria-hidden>
                        <GlyphIcon glyph={x.icon} name={(x.id === 'calendars' ? 'calendar' : x.id) as IconName} />
                      </span>
                      <span className="settings-nav-label">{t(`settings.tabs.${x.id}`)}</span>
                    </button>
                    {x.id === 'device' && androidPlugin && (
                      <button
                        className={`settings-nav-item ${effectiveTab === androidPlugin.id ? 'active' : ''}`}
                        data-tab={androidPlugin.id}
                        onPointerEnter={() => void MiniAppSettingsTab.preload()}
                        onClick={() => setTab(androidPlugin.id)}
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
          {wappPlugins.length > 0 && (
            <>
              <div className="settings-nav-group">{t('settings.groups.miniApps')}</div>
              {wappPlugins.map((p) => (
                <button
                  key={p.id}
                  className={`settings-nav-item ${tab === p.id ? 'active' : ''}`}
                  data-tab={p.id}
                  onPointerEnter={() => void MiniAppSettingsTab.preload()}
                  onClick={() => setTab(p.id)}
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
          <button
            type="button"
            className={`settings-brand ${effectiveTab === 'about' ? 'active' : ''}`}
            data-tab="about"
            aria-current={effectiveTab === 'about' ? 'page' : undefined}
            onPointerEnter={() => void TAB_LOADERS.about.preload()}
            onClick={() => setTab('about')}
          >
            <strong>{t('app.title')}</strong>
            <span className="settings-brand-tagline">{t('app.tagline')}</span>
            <small>{t('app.slogan')}</small>
            <span className="settings-brand-cta">
              <span>{t('settings.tabs.about')}</span>
              <span aria-hidden>›</span>
            </span>
          </button>
        </nav>
        <div className="settings-main">
          <div className="settings-head">
            <div className="settings-title">
              <h3>{info.label}</h3>
              <span className="muted">{info.note}</span>
            </div>
            <SettingsDoneButton onClose={onClose} />
          </div>
          <ErrorBoundary label={info.label} resetKey={effectiveTab} retrySec={0}>
            <Suspense fallback={null}>
              <div className="settings-body">
                {effectiveTab === 'family' && (
                  <FamilyTab
                    onGoCalendars={() => {
                      setCalSection('sources');
                      setTab('calendars');
                    }}
                  />
                )}
                {effectiveTab === 'calendars' && <CalendarsTab initialSection={calSection} />}
                {effectiveTab === 'miniApps' && (
                  <MiniAppsTab
                    onBrowse={() => onOpenWappStore()}
                    onOpenPermissions={(wappId) => onOpenWappStore({ id: wappId, openPermissions: true })}
                  />
                )}
                {effectiveTab === 'templates' && <TemplatesTab />}
                {effectiveTab === 'design' && <DesignTab />}
                {effectiveTab === 'sounds' && <SoundsTab />}
                {effectiveTab === 'voice' && <VoiceTab wakeWordTest={wakeWordTest} />}
                {effectiveTab === 'device' && <DeviceTab />}
                {effectiveTab === 'sync' && pilotEnabled && <FamilyConnection />}
                {effectiveTab === 'backup' && <BackupTab />}
                {effectiveTab === 'about' && <AboutTab />}
                {activePlugin && isMiniAppSettingsTab(effectiveTab) && (
                  <MiniAppSettingsTab
                    pluginId={miniAppSettingsPluginOf(effectiveTab)}
                    onOpenExtSettings={onOpenExtSettings}
                    onOpenWappPermissions={(wappId) => onOpenWappStore({ id: wappId, openPermissions: true })}
                    onOpenVoiceSettings={() => setTab('voice')}
                    onOpenSoundsSettings={() => setTab('sounds')}
                  />
                )}
              </div>
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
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
