import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android shell ("HomeWally"): the same web build as the website, packed into an app that can be the
 * tablet's home screen (launcher). Build: `npm run android:sync`, then GitHub Actions (android.yml).
 * The package name (appId) is fixed in the Play Store and must never change.
 */
const pilotPath = process.env.HOMEWALLY_FAMILY_ANDROID;
if (pilotPath && !/^node_modules\/\.cache\/hw-[a-zA-Z0-9]{6}$/.test(pilotPath)) throw Error('Invalid test directory');
const config: CapacitorConfig = {
  appId: pilotPath ? 'io.github.indigodev.homewally.synctest' : 'io.github.indigodev.homewally',
  appName: 'HomeWally',
  webDir: pilotPath ? 'node_modules/.cache/family-android-dist' : 'dist',
  android: {
    ...(pilotPath ? { path: pilotPath } : {}),
    // the app shows its own content behind the system bars' colours; no zoom gestures of the WebView
    allowMixedContent: false,
    // the free map and weather services ask apps to identify themselves
    appendUserAgent: 'HomeWally (+https://github.com/indigo-dev/homewally)',
  },
  ios: {
    contentInset: 'automatic',
    limitsNavigationsToAppBoundDomains: true,
  },
};

export default config;
