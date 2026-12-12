import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { locale } from '../i18n';

/**
 * Bridge to the Android shell (HomeWally, see android/ and capacitor.config.ts).
 * On the website everything here is inactive: `isNative` is false and the module "Apps" is hidden.
 */
export const isNative = Capacitor.isNativePlatform();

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
  getApps(opts?: { icons?: boolean }): Promise<{ apps: InstalledApp[] }>;
  getAppIcon(opts: { packageName: string; activity?: string }): Promise<{ icon: string; size: number }>;
  launch(opts: { packageName: string; activity?: string }): Promise<void>;
  openSettings(opts?: { page?: 'home' | 'app' }): Promise<void>;
  openAppInfo(opts: { packageName: string }): Promise<void>;
  uninstall(opts: { packageName: string }): Promise<void>;
  isDefaultLauncher(): Promise<{ value: boolean }>;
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
  if (!isNative) return false;
  try {
    return (await AppLauncher.consumeRecoveryStart()).dashboard === true;
  } catch {
    return false;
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
  if (!isNative || appsCacheListenerAttached) return;
  appsCacheListenerAttached = true;
  AppLauncher.addListener('appsChanged', invalidateAppsCache).catch(() => {
    appsCacheListenerAttached = false;
  });
}

function sortApps(apps: InstalledApp[]): InstalledApp[] {
  return [...apps].sort((a, b) => a.label.localeCompare(b.label, locale(), { sensitivity: 'base' }));
}

export async function getApps(icons = true): Promise<InstalledApp[]> {
  if (!isNative) return [];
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
  AppLauncher.launch({ packageName: app.packageName, activity: app.activity });

export const openAndroidSettings = (page?: 'home' | 'app') => AppLauncher.openSettings({ page });

export const openAppInfo = (packageName: string) => AppLauncher.openAppInfo({ packageName });

export const uninstallApp = (packageName: string) => AppLauncher.uninstall({ packageName });

export async function isDefaultLauncher(): Promise<boolean> {
  if (!isNative) return false;
  return (await AppLauncher.isDefaultLauncher()).value;
}

export function setKeepAwake(enabled: boolean) {
  if (isNative) AppLauncher.setKeepAwake({ enabled }).catch(() => {});
}

export function setSystemBars(dark: boolean, hideStatusBar = false) {
  if (isNative) AppLauncher.setSystemBars({ dark, hideStatusBar }).catch(() => {});
}

/** Called when apps are installed or removed; returns the unsubscribe function. */
export function onAppsChanged(fn: () => void): () => void {
  if (!isNative) return () => {};
  const handle = AppLauncher.addListener('appsChanged', fn);
  return () => void handle.then((h) => h.remove());
}

export async function getBattery(): Promise<BatteryStatus | null> {
  if (!isNative) return null;
  try {
    return await AppLauncher.getBattery();
  } catch {
    return null;
  }
}

export async function getDeviceInfo(): Promise<DeviceInfo | null> {
  if (!isNative) return null;
  try {
    return await AppLauncher.getDeviceInfo();
  } catch {
    return null;
  }
}

export async function saveTextFile(filename: string, content: string, mimeType = 'application/json'): Promise<boolean> {
  if (!isNative) return false;
  const res = await AppLauncher.saveTextFile({ filename, content, mimeType });
  return Boolean(res.saved);
}

/** Called whenever the Android battery level or charging state changes. */
export function onBatteryChanged(fn: (status: BatteryStatus) => void): () => void {
  if (!isNative) return () => {};
  const handle = AppLauncher.addListener('batteryChanged', fn);
  return () => void handle.then((h) => h.remove());
}

/** The Android back button (MainActivity sends it to the web app instead of closing the launcher). */
export function onAndroidBack(fn: () => void): () => void {
  if (!isNative) return () => {};
  window.addEventListener('homewallyback', fn);
  return () => window.removeEventListener('homewallyback', fn);
}

/** Fires when the Android Home button is pressed while HomeWally (as default launcher) is already in the foreground. */
export function onAndroidHome(fn: () => void): () => void {
  if (!isNative) return () => {};
  window.addEventListener('homewallyhome', fn);
  return () => window.removeEventListener('homewallyhome', fn);
}

/**
 * Loads a URL as text directly from the device, past the browser's CORS rules.
 * Only in the app: on the website calendar links still need the Cloudflare worker.
 */
export async function nativeGetText(url: string): Promise<{ status: number; text: string }> {
  const res = await CapacitorHttp.get({ url, responseType: 'text', headers: { Accept: 'text/calendar, text/plain, */*' } });
  const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  return { status: res.status, text };
}
