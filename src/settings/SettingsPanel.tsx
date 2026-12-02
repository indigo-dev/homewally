import { Fragment, useEffect, useState } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Modal, useModalClose } from '../components/Modal';
import { FamilyTab } from './FamilyTab';
import { CalendarsTab, type CalendarSection } from './CalendarsTab';
import { DesignTab } from './DesignTab';
import { SoundsTab } from './SoundsTab';
import { DeviceTab } from './DeviceTab';
import { VoiceTab } from './VoiceTab';
import { BackupTab } from './BackupTab';
import { MiniAppsTab } from './MiniAppsTab';
import { t } from '../i18n';
import { GlyphIcon, type IconName } from '../components/Icon';

type PanelTab = 'family' | 'calendars' | 'miniApps' | 'design' | 'sounds' | 'voice' | 'device' | 'backup';
/** Deep-link targets supported by `openSettings(...)`; `'holidays'` and `'view'` open the matching sub-tab under Calendars. */
export type SettingsTab = PanelTab | 'holidays' | 'view';

interface TabGroup {
  id: 'content' | 'experience' | 'system';
  tabs: { id: PanelTab; icon: string }[];
}

/** Three clear groups: family & content, look & sound/voice, device & data. */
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
      { id: 'sounds', icon: '🔔' },
      { id: 'voice', icon: '🎙️' },
    ],
  },
  {
    id: 'system',
    tabs: [
      { id: 'device', icon: '📱' },
      { id: 'backup', icon: '💾' },
    ],
  },
];

function resolveInitial(initialTab?: SettingsTab): { tab: PanelTab; calSection: CalendarSection } {
  if (initialTab === 'holidays') return { tab: 'calendars', calSection: 'holidays' };
  if (initialTab === 'view') return { tab: 'calendars', calSection: 'view' };
  return { tab: initialTab ?? 'family', calSection: 'sources' };
}

export function SettingsPanel({ onClose, initialTab }: { onClose: () => void; initialTab?: SettingsTab }) {
  const initial = resolveInitial(initialTab);
  const [tab, setTab] = useState<PanelTab>(initial.tab);
  const [calSection, setCalSection] = useState<CalendarSection>(initial.calSection);
  const info = { label: t(`settings.tabs.${tab}`), note: t(`settings.notes.${tab}`) };
  // on phones the categories scroll sideways – keep the active one visible
  useEffect(() => {
    document.querySelector('.settings-nav-item.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);
  return (
    <Modal onClose={onClose} label={t('settings.title')} dismissible={false}>
      <div className="modal settings">
        <nav className="settings-nav" aria-label={t('app.sections')}>
          <h2>{t('settings.title')}</h2>
          {GROUPS.map((g, gi) => (
            <Fragment key={g.id}>
              <div className={`settings-nav-group ${gi === 0 ? 'first' : ''}`}>{t(`settings.groups.${g.id}`)}</div>
              {g.tabs.map((x) => (
                <button
                  key={x.id}
                  className={`settings-nav-item ${tab === x.id ? 'active' : ''}`}
                  data-tab={x.id}
                  onClick={() => {
                    if (x.id === 'calendars' && tab !== 'calendars') setCalSection('sources');
                    setTab(x.id);
                  }}
                  aria-current={tab === x.id}
                >
                  <span className="settings-nav-icon" aria-hidden>
                    <GlyphIcon glyph={x.icon} name={(x.id === 'calendars' ? 'calendar' : x.id) as IconName} />
                  </span>
                  <span className="settings-nav-label">{t(`settings.tabs.${x.id}`)}</span>
                </button>
              ))}
            </Fragment>
          ))}
        </nav>
        <div className="settings-main">
          <div className="settings-head">
            <div className="settings-title">
              <h3>{info.label}</h3>
              <span className="muted">{info.note}</span>
            </div>
            <SettingsDoneButton onClose={onClose} />
          </div>
          <div className="settings-body" key={tab}>
            <ErrorBoundary label={info.label} resetKey={tab} retrySec={0}>
              {tab === 'family' && (
                <FamilyTab
                  onGoCalendars={() => {
                    setCalSection('sources');
                    setTab('calendars');
                  }}
                />
              )}
              {tab === 'calendars' && <CalendarsTab initialSection={calSection} />}
              {tab === 'miniApps' && <MiniAppsTab />}
              {tab === 'design' && <DesignTab />}
              {tab === 'sounds' && <SoundsTab />}
              {tab === 'voice' && <VoiceTab />}
              {tab === 'device' && <DeviceTab />}
              {tab === 'backup' && <BackupTab />}
            </ErrorBoundary>
          </div>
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
