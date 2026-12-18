import { cpSync, readFileSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
// Stage only the Android sources. Keep normal Capacitor assets, signing and launcher registration untouched.
const path = mkdtempSync('node_modules/.cache/hw-').replaceAll('\\', '/');
for (const file of [
  'app/src/main/java',
  'app/src/main/res',
  'app/src/main/AndroidManifest.xml',
  'app/src/main/assets/kws',
  'app/libs/sherpa-onnx-2.0.3.aar',
  'app/build.gradle',
  'app/proguard-rules.pro',
  'gradle/wrapper',
  'gradlew',
  'gradlew.bat',
  'build.gradle',
  'settings.gradle',
  'gradle.properties',
  'variables.gradle',
]) {
  cpSync(join('android', file), join(path, file), { recursive: true });
}
function change(name, pattern, value) {
  const file = join(path, 'app', name);
  const original = readFileSync(file, 'utf8');
  const changed = original.replace(pattern, value);
  if (original === changed) throw Error('Unexpected Android template ' + name);
  writeFileSync(file, changed);
}
change('build.gradle', /buildTypes\s*\{/, 'buildTypes {\n        debug { applicationIdSuffix ".synctest" }');
const manifest = 'src/main/AndroidManifest.xml';
change(
  manifest,
  /<intent-filter>\s*<action android:name="android.intent.action.MAIN" \/>\s*<category android:name="android.intent.category.HOME" \/>\s*<category android:name="android.intent.category.DEFAULT" \/>\s*<\/intent-filter>/,
  '',
);
change(manifest, 'android:allowBackup="true"', 'android:allowBackup="false"');

change('src/main/res/values/strings.xml', />HomeWally</g, '>HomeWally Sync Test<');
function run(bin, args, cwd) {
  const result = spawnSync(bin, args, {
    cwd,
    env: { ...process.env, HOMEWALLY_FAMILY_ANDROID: path, HOMEWALLY_KEYSTORE_FILE: '' },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android'], process.cwd());
console.log('Android test directory', path);
if (process.platform === 'win32') run('cmd.exe', ['/d', '/c', 'gradlew.bat', ':app:assembleDebug', '--max-workers=3'], resolve(path));
else run('sh', ['gradlew', ':app:assembleDebug', '--max-workers=3'], resolve(path));
copyFileSync(join(path, 'app/build/outputs/apk/debug/app-debug.apk'), 'node_modules/.cache/HomeWally-Sync-Test.apk');
