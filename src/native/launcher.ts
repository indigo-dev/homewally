import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { locale } from '../i18n';
import { capabilities, platform } from './platform';

export interface InstalledApp {
  packageName: string;
  activity: string;
  label: string;
  /** PNG/WebP data URL; missing if Android had no icon */
  icon?: string;
  /** pre-installed system app (cannot be uninstalled directly) */
  system?: boolean;
  /** Android ApplicationInfo.category (API 26+; -1 = undefined) */
  category?: number;
}

export interface DeviceInfo {
  manufacturer: string;
  model: string;
  device: string;
  androidVersion: string;
  sdkInt: number;
  securityPatch?: string;
  hardware?: string;
  socModel?: string;
  cpuCores?: number;
  abi?: string;
  uptimeMs?: number;
  ramTotalMb?: number;
  ramAvailMb?: number;
  storageTotalGb?: number;
  storageAvailGb?: number;
  screenWidthPx?: number;
  screenHeightPx?: number;
  densityDpi?: number;
  refreshRateHz?: number;
}

export interface BatteryStatus {
  /** 0..100 */
  level: number;
  charging: boolean;
  full: boolean;
  /** estimated minutes until full (Android 9+, while charging) */
  chargeTimeMin?: number;
  /** battery temperature in °C */
  tempC?: number;
}

interface AppLauncherPlugin {
  consumeRecoveryStart(): Promise<{ dashboard: boolean }>;
  consumeSharedUrl(): Promise<{ url?: string }>;
  getApps(opts?: { icons?: boolean }): Promise<{ apps: InstalledApp[] }>;
  getAppIcon(opts: { packageName: string; activity?: string }): Promise<{ icon: string; size: number }>;
  launch(opts: { packageName: string; activity?: string }): Promise<void>;
  openSettings(opts?: { page?: 'home' | 'app' | 'assistant' }): Promise<void>;
  openAppInfo(opts: { packageName: string }): Promise<void>;
  uninstall(opts: { packageName: string }): Promise<void>;
  isDefaultLauncher(): Promise<{ value: boolean }>;
  isDefaultAssistant(): Promise<{ value: boolean }>;
  setKeepAwake(opts: { enabled: boolean }): Promise<void>;
  setSystemBars(opts: { dark: boolean; hideStatusBar?: boolean }): Promise<void>;
  getBattery(): Promise<BatteryStatus>;
  getDeviceInfo(): Promise<DeviceInfo>;
  saveTextFile(opts: { filename: string; content: string; mimeType?: string }): Promise<{ saved: boolean }>;
  addListener(event: 'appsChanged', fn: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'batteryChanged', fn: (status: BatteryStatus) => void): Promise<PluginListenerHandle>;
}

/** native part: android/app/src/main/java/io/github/indigodev/homewally/AppLauncherPlugin.java */
const AppLauncher = registerPlugin<AppLauncherPlugin>('AppLauncher');

export async function shouldRecoverDashboard(): Promise<boolean> {
  if (!capabilities.appLauncher) return false;
  try {
    return (await AppLauncher.consumeRecoveryStart()).dashboard === true;
  } catch {
    return false;
  }
}

export async function consumeSharedUrl(): Promise<string | null> {
  if (!capabilities.appLauncher) return null;
  try {
    const url = (await AppLauncher.consumeSharedUrl()).url;
    return typeof url === 'string' && url.trim() ? url.trim() : null;
  } catch {
    return null;
  }
}

const bigIcons = new Map<string, Promise<string>>();
let appsCacheWithIcons: Promise<InstalledApp[]> | null = null;
let appsCacheNoIcons: Promise<InstalledApp[]> | null = null;
let appsCacheListenerAttached = false;

/** Clears cached installed-app lists and high-res icons (called automatically when packages change). */
export function invalidateAppsCache(): void {
  appsCacheWithIcons = null;
  appsCacheNoIcons = null;
  bigIcons.clear();
}

function ensureAppsCacheInvalidation(): void {
  if (!capabilities.appLauncher || appsCacheListenerAttached) return;
  appsCacheListenerAttached = true;
  AppLauncher.addListener('appsChanged', invalidateAppsCache).catch(() => {
    appsCacheListenerAttached = false;
  });
}

const HOMEWALLY_PACKAGE_PREFIX = 'io.github.indigodev.homewally';

/** Returns true for HomeWally itself (native package, build variants, or installed HomeWally PWA/WebAPK). */
export function isHomeWallyApp(app: Pick<InstalledApp, 'packageName' | 'label'>): boolean {
  const pkg = app.packageName.trim().toLowerCase();
  if (pkg === HOMEWALLY_PACKAGE_PREFIX || pkg.startsWith(`${HOMEWALLY_PACKAGE_PREFIX}.`)) return true;
  return app.label.trim().toLowerCase() === 'homewally';
}

function sortApps(apps: InstalledApp[]): InstalledApp[] {
  return apps.filter((app) => !isHomeWallyApp(app)).sort((a, b) => a.label.localeCompare(b.label, locale(), { sensitivity: 'base' }));
}

export async function getApps(icons = true): Promise<InstalledApp[]> {
  if (!capabilities.appLauncher) return [];
  ensureAppsCacheInvalidation();
  if (icons) {
    if (!appsCacheWithIcons) {
      const p = AppLauncher.getApps({ icons: true }).then((r) => r.apps);
      p.catch(() => {
        if (appsCacheWithIcons === p) appsCacheWithIcons = null;
      });
      appsCacheWithIcons = p;
    }
    return sortApps(await appsCacheWithIcons);
  }
  if (appsCacheWithIcons) {
    return sortApps(await appsCacheWithIcons);
  }
  if (!appsCacheNoIcons) {
    const p = AppLauncher.getApps({ icons: false }).then((r) => r.apps);
    p.catch(() => {
      if (appsCacheNoIcons === p) appsCacheNoIcons = null;
    });
    appsCacheNoIcons = p;
  }
  return sortApps(await appsCacheNoIcons);
}

/** An app's icon in the highest resolution it ships (up to 512 px), for the dashboard's app tiles. Kept in memory. */
export function getAppIcon(app: Pick<InstalledApp, 'packageName' | 'activity'>): Promise<string> {
  if (!capabilities.appLauncher) return Promise.resolve('');
  ensureAppsCacheInvalidation();
  const key = `${app.packageName}/${app.activity}`;
  let p = bigIcons.get(key);
  if (!p) {
    p = AppLauncher.getAppIcon({ packageName: app.packageName, activity: app.activity }).then((r) => r.icon);
    p.catch(() => bigIcons.delete(key));
    bigIcons.set(key, p);
  }
  return p;
}

export const launchApp = (app: Pick<InstalledApp, 'packageName' | 'activity'>) =>
  capabilities.appLauncher
    ? AppLauncher.launch({ packageName: app.packageName, activity: app.activity })
    : Promise.reject(new Error('Android launcher unavailable'));

export const openAndroidSettings = (page?: 'home' | 'app' | 'assistant') =>
  capabilities.appLauncher ? AppLauncher.openSettings({ page }) : Promise.reject(new Error('Android launcher unavailable'));

export const openAppInfo = (packageName: string) =>
  capabilities.appLauncher ? AppLauncher.openAppInfo({ packageName }) : Promise.reject(new Error('Android launcher unavailable'));

export const uninstallApp = (packageName: string) =>
  capabilities.appLauncher ? AppLauncher.uninstall({ packageName }) : Promise.reject(new Error('Android launcher unavailable'));

export async function isDefaultLauncher(): Promise<boolean> {
  if (!capabilities.appLauncher) return false;
  return (await AppLauncher.isDefaultLauncher()).value;
}

export async function isDefaultAssistant(): Promise<boolean> {
  if (!capabilities.appLauncher) return false;
  try {
    return (await AppLauncher.isDefaultAssistant()).value === true;
  } catch {
    return false;
  }
}

export function setKeepAwake(enabled: boolean) {
  if (capabilities.keepAwake) AppLauncher.setKeepAwake({ enabled }).catch(() => {});
}

export function setSystemBars(dark: boolean, hideStatusBar = false) {
  if (capabilities.systemBars) AppLauncher.setSystemBars({ dark, hideStatusBar }).catch(() => {});
}

/** Called when apps are installed or removed; returns the unsubscribe function. */
export function onAppsChanged(fn: () => void): () => void {
  if (!capabilities.appLauncher) return () => {};
  const handle = AppLauncher.addListener('appsChanged', fn).catch(() => null);
  return () => void handle.then((h) => h?.remove()).catch(() => {});
}

export async function getBattery(): Promise<BatteryStatus | null> {
  if (!capabilities.battery) return null;
  try {
    return await AppLauncher.getBattery();
  } catch {
    return null;
  }
}

export async function getDeviceInfo(): Promise<DeviceInfo | null> {
  if (platform !== 'android') return null;
  try {
    return await AppLauncher.getDeviceInfo();
  } catch {
    return null;
  }
}

export async function saveTextFile(filename: string, content: string, mimeType = 'application/json'): Promise<boolean> {
  if (!capabilities.nativeFilePicker) return false;
  const res = await AppLauncher.saveTextFile({ filename, content, mimeType });
  return Boolean(res.saved);
}

/** Called whenever the Android battery level or charging state changes. */
export function onBatteryChanged(fn: (status: BatteryStatus) => void): () => void {
  if (!capabilities.battery) return () => {};
  const handle = AppLauncher.addListener('batteryChanged', fn).catch(() => null);
  return () => void handle.then((h) => h?.remove()).catch(() => {});
}

/** The Android back button (MainActivity sends it to the web app instead of closing the launcher). */
export function onAndroidBack(fn: () => void): () => void {
  if (platform !== 'android') return () => {};
  window.addEventListener('homewallyback', fn);
  return () => window.removeEventListener('homewallyback', fn);
}

/** Fires when the Android Home button is pressed while HomeWally (as default launcher) is already in the foreground. */
export function onAndroidHome(fn: () => void): () => void {
  if (platform !== 'android') return () => {};
  window.addEventListener('homewallyhome', fn);
  return () => window.removeEventListener('homewallyhome', fn);
}

/** Fires when another Android app shares a link (ACTION_SEND) to HomeWally while it is already running. */
export function onSharedUrl(fn: () => void): () => void {
  if (platform !== 'android') return () => {};
  window.addEventListener('homewallyshare', fn);
  return () => window.removeEventListener('homewallyshare', fn);
}
