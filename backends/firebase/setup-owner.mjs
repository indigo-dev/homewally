import { localEnvironment, setupEmulator } from './setup-emulator.mjs';
import { createInterface } from 'node:readline/promises';
const en = process.argv.includes('--en');
const text = (de, english) => (en ? english : de);
const input = createInterface({ input: process.stdin, output: process.stdout });
try {
  localEnvironment();
  const uid = (
    await input.question(
      text(
        'Lokaler Emulator · Geräte-ID des ersten Admins eingeben (Enter bricht ab)',
        'Local emulator · Enter first admin device ID (Enter cancels)',
      ) + '\n',
    )
  ).trim();
  if (uid) {
    const status = await setupEmulator(undefined, uid);
    console.log(
      status === 'created' ? text('Admin angelegt.', 'Admin created.') : text('Admin bereits eingerichtet.', 'Admin already configured.'),
    );
    console.log(text('In HomeWally „Freigabe prüfen“ wählen.', 'Select “Check approval” in HomeWally.'));
  }
} catch {
  console.error(text('Einrichtung gestoppt. Geräte-ID und --local check prüfen.', 'Setup stopped. Check device ID and run --local check.'));
  process.exitCode = 2;
} finally {
  input.close();
}
