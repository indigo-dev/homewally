import type { MiniAppSettingsTabId } from '../modules/registry';

export type CorePanelTab =
  'family' | 'calendars' | 'myday' | 'templates' | 'miniApps' | 'design' | 'sounds' | 'voice' | 'device' | 'sync' | 'backup' | 'about';

export type PanelTab = CorePanelTab | MiniAppSettingsTabId;

/** Includes deep links to sections within Calendars and Wapps. */
export type SettingsTab = PanelTab | 'holidays' | 'view' | 'wappStore';
