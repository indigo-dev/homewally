import { isRecord, persisted, usePersisted } from '../lib/persisted';
import type { InstalledApp } from '../native/launcher';

export type AppsViewMode = 'all' | 'categories';
export type AppIconSize = 'small' | 'normal' | 'large';

const isAppIconSize = (v: unknown): v is AppIconSize => v === 'small' || v === 'normal' || v === 'large';

export interface AppsSettings {
  defaultView: AppsViewMode;
  iconSize?: AppIconSize;
  dismissedLauncherHint?: boolean;
  dismissedAssistantHint?: boolean;
}

export const appsSettingsStore = persisted<AppsSettings>('fc.apps.settings', (raw) => {
  const r = isRecord(raw) ? raw : {};
  return {
    defaultView: r.defaultView === 'categories' ? 'categories' : 'all',
    ...(isAppIconSize(r.iconSize) ? { iconSize: r.iconSize } : {}),
    ...(r.dismissedLauncherHint === true ? { dismissedLauncherHint: true } : {}),
    ...(r.dismissedAssistantHint === true ? { dismissedAssistantHint: true } : {}),
  };
});

export const useAppsSettings = () => usePersisted(appsSettingsStore);
export const updateAppsSettings = (patch: Partial<AppsSettings>) =>
  appsSettingsStore.set((cur) => {
    const next: AppsSettings = { ...cur, ...patch };
    if (!isAppIconSize(next.iconSize)) delete next.iconSize;
    return next;
  });

/** Resolves the effective icon size: explicit user choice, otherwise compact (`small`) on phones and `normal` on tablets. */
export function appIconSizeOf(s: Pick<AppsSettings, 'iconSize'>, isPhone = false): AppIconSize {
  if (isAppIconSize(s.iconSize)) return s.iconSize;
  return isPhone ? 'small' : 'normal';
}

/** Ordered Android drawer views — the first entry is the start view. */
export function appsViewOrderOf(s: Pick<AppsSettings, 'defaultView'>): AppsViewMode[] {
  return s.defaultView === 'categories' ? ['categories', 'all'] : ['all', 'categories'];
}

export function moveAppsViewInOrder(id: AppsViewMode, delta: -1 | 1) {
  const order = appsViewOrderOf(appsSettingsStore.get());
  const i = order.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  updateAppsSettings({ defaultView: order[0] });
}

export function moveAppsViewToIndex(id: AppsViewMode, toIndex: number) {
  const order = appsViewOrderOf(appsSettingsStore.get());
  const from = order.indexOf(id);
  if (from < 0 || toIndex < 0 || toIndex >= order.length || from === toIndex) return;
  order.splice(from, 1);
  order.splice(toIndex, 0, id);
  updateAppsSettings({ defaultView: order[0] });
}

export type AppCategoryId = 'media' | 'communication' | 'games' | 'productivity' | 'navigation' | 'tools' | 'more';

export interface AppCategoryMeta {
  id: AppCategoryId;
  icon: string;
  color: string;
}

export const APP_CATEGORIES: readonly AppCategoryMeta[] = [
  { id: 'media', icon: '🎬', color: '#ef4444' },
  { id: 'communication', icon: '💬', color: '#3b82f6' },
  { id: 'productivity', icon: '📋', color: '#10b981' },
  { id: 'navigation', icon: '🗺️', color: '#f59e0b' },
  { id: 'games', icon: '🎮', color: '#a855f7' },
  { id: 'tools', icon: '🛠️', color: '#64748b' },
  { id: 'more', icon: '📦', color: '#6366f1' },
];

/** Android ApplicationInfo.CATEGORY_* constants (API 26+). */
const ANDROID_CAT_MAP: Record<number, AppCategoryId> = {
  0: 'games', // CATEGORY_GAME
  1: 'media', // CATEGORY_AUDIO
  2: 'media', // CATEGORY_VIDEO
  3: 'media', // CATEGORY_IMAGE
  4: 'communication', // CATEGORY_SOCIAL
  5: 'productivity', // CATEGORY_NEWS
  6: 'navigation', // CATEGORY_MAPS
  7: 'productivity', // CATEGORY_PRODUCTIVITY
  8: 'tools', // CATEGORY_ACCESSIBILITY
};

const MEDIA_RE =
  /youtube|netflix|disney|spotify|primevideo|avod|twitch|vlc|plex|kodi|music|audio|podcast|audible|ard|zdf|joyn|rtl|waipu|dazn|gallery|photos|mediathek|sonos|radio|deezer|tidal/;
const COMM_RE =
  /whatsapp|telegram|signal|threema|messenger|discord|slack|teams|zoom|skype|mail|gmail|outlook|chrome|firefox|browser|edge|opera|brave|instagram|facebook|tiktok|snapchat|reddit|mastodon|bluesky|contacts|dialer|phone|sms|messaging/;
const NAV_RE = /maps|osmand|waze|komoot|navigator|bahn|bvg|mvg|hvv|rmv|vvs|uber|bolt|flight|weather|wetter|warnwetter|nina|katwarn/;
const GAME_RE = /game|minecraft|roblox|supercell|king\.|niantic|chess|sudoku|solitaire|puzzle|brawl|clash|pokemon/;
const PROD_RE =
  /docs|sheets|slides|office|word|excel|onenote|notion|keep|notes|todo|calendar|drive|dropbox|nextcloud|owncloud|homeassistant|hue|shelly|fritz|smart|bank|sparkasse|ing\.|dkb|paypal|klarna|amazon|ebay|ikea|lidl|rewe|aldi|dm\.|chefkoch|kitchen/;
const TOOLS_RE =
  /settings|camera|clock|deskclock|calculator|files|documentsui|vending|playstore|f-droid|aurora|terminal|termux|adb|bluetooth|wifi|backup|launcher|systemui|updater|print|scanner|qr|vpn|wireguard|tailscale/;

/** Classifies an installed Android app using Android's native category first, with smart package/label fallbacks. */
export function categorizeApp(app: Pick<InstalledApp, 'packageName' | 'label' | 'category' | 'system'>): AppCategoryId {
  if (typeof app.category === 'number' && app.category >= 0 && ANDROID_CAT_MAP[app.category]) {
    return ANDROID_CAT_MAP[app.category];
  }
  const haystack = `${app.packageName} ${app.label}`.toLowerCase();
  if (MEDIA_RE.test(haystack)) return 'media';
  if (COMM_RE.test(haystack)) return 'communication';
  if (NAV_RE.test(haystack)) return 'navigation';
  if (GAME_RE.test(haystack)) return 'games';
  if (PROD_RE.test(haystack)) return 'productivity';
  if (TOOLS_RE.test(haystack) || app.system) return 'tools';
  return 'more';
}

export function groupAppsByCategory(apps: InstalledApp[]): { meta: AppCategoryMeta; apps: InstalledApp[] }[] {
  const buckets = new Map<AppCategoryId, InstalledApp[]>();
  for (const app of apps) {
    const cat = categorizeApp(app);
    const list = buckets.get(cat);
    if (list) list.push(app);
    else buckets.set(cat, [app]);
  }
  return APP_CATEGORIES.map((meta) => ({ meta, apps: buckets.get(meta.id) ?? [] })).filter((g) => g.apps.length > 0);
}
