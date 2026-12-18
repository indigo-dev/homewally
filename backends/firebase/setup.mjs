import { cloudCases } from './cloud-fixtures.mjs';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { preview, project, region, scenarios, version } from './setup-plan.mjs';

const messages = {
  local: ['HomeWally · Nur lokale Vorlagendateien und Emulatoren', 'HomeWally · Local template files and emulators only'],
  installed: ['Geprüfte Dateien', 'Verified files'],
  missing: ['Fehlende Dateien', 'Missing files'],
  safe: ['Lesezugriff und Selbstfreigabe abgewiesen.', 'Read and self-approval denied.'],
  adminReady: [
    'Admin vorhanden. Keine neue Kopplung. Projektzugriff für Wiederherstellung aufbewahren.',
    'Admin present. No new pairing. Keep project access for recovery.',
  ],
  waiting: ['Erstes Gerät mit npm run family:owner bestätigen.', 'Confirm first device with npm run family:owner.'],
  blocked: ['Einrichtung gestoppt', 'Setup stopped'],
  title: [
    'HomeWally · Lokale Simulation ohne Cloud-Zugriff. Alle Zustände sind erfunden.',
    'HomeWally · Offline simulation. All project states are synthetic.',
  ],
  usage: ['Aufruf', 'Usage'],
  choose: ['Beispiel wählen (Enter für 1)', 'Choose a scenario (Enter for 1)'],
  target: ['Projekt-ID zur Prüfung eingeben', 'Enter the project ID to check'],
  location: ['Region zur Bestätigung eingeben', 'Enter the region to confirm'],
  bad: ['Ungültige Eingabe. Siehe --help.', 'Invalid input. See --help.'],
  stop: ['Vorschau gesperrt', 'Preview blocked'],
  header: ['Geplante Schritte', 'Planned steps'],
  done: ['Bereits eingerichtet. Keine Änderungen vorgesehen.', 'Already configured. No changes planned.'],
  footer: [
    'Keine Änderungen ausgeführt. Zugang zum Projekt für den Admin-Ersatz aufbewahren.',
    'No changes applied. Keep project access for admin recovery.',
  ],
  label: ['Beispiel', 'Scenario'],
  empty: ['Leeres Familienprojekt', 'Empty family project'],
  resume: ['Unterbrochene Einrichtung', 'Interrupted setup'],
  ready: ['Bereits eingerichtet', 'Already configured'],
  foreign: ['Projekt mit anderen Anwendungen', 'Shared project'],
  rules: ['Unbekannte Datenbankregeln', 'Unknown database rules'],
  mismatch: ['Abweichende Region', 'Different region'],
  permissions: ['Fehlende Rechte', 'Insufficient permissions'],
  incompatible: ['Andere Vorlagenversion', 'Different template version'],
  unsafe: ['Zugriffstest fehlgeschlagen', 'Access test failed'],
};
const actions = {
  web: ['HomeWally als Web-App registrieren.', 'Register the HomeWally web app.'],
  auth: ['Anonyme Geräteanmeldung aktivieren.', 'Enable anonymous device sign-in.'],
  database: ['Firestore mit gesperrtem Zugriff anlegen.', 'Create Firestore with access locked down.'],
  rules: ['Geprüfte Familienregeln bereitstellen.', 'Install reviewed family rules.'],
  indexes: ['Benötigte Indexe prüfen und fehlende ergänzen.', 'Check required indexes and add missing ones.'],
  access: [
    'Prüfen, dass ungekoppelte Geräte weder lesen noch schreiben dürfen. Bei Fehler stoppen.',
    'Verify that unpaired devices cannot read or write. Stop on failure.',
  ],
  admin: [
    'Erst nach erfolgreichem Test das erste Admin-Gerät per QR bestätigen.',
    'Only after a successful test, confirm the first admin device by QR.',
  ],
};
const reasons = {
  incomplete: ['Vorlage zuerst mit --local prepare vervollständigen.', 'Complete the template with --local prepare first.'],
  emulator: ['Lokale Emulatoren und Abhängigkeiten prüfen.', 'Check local emulators and dependencies.'],
  project: ['Projekt-ID stimmt nicht mit dem lokalen Beispiel überein.', 'Project ID does not match the local example.'],
  region: ['Bitte die vorgesehene Region ausdrücklich bestätigen.', 'Explicitly confirm the intended region.'],
  tools: ['Voraussetzungen der Werkzeuge prüfen.', 'Check tool prerequisites.'],
  signedIn: ['Anmeldung prüfen.', 'Check sign-in.'],
  owner: ['Zugriff als Projektinhaber prüfen.', 'Check project ownership.'],
  dedicated: [
    'Separates Familienprojekt wählen. Andere Anwendungen bleiben unberührt.',
    'Choose a dedicated family project. Other apps remain untouched.',
  ],
  version: ['Passende Vorlagenversion wählen.', 'Choose a matching template version.'],
  plan: ['Spark-Projekt prüfen. Kein Tarifwechsel.', 'Check the Spark project. No plan changes.'],
  data: ['Unbekannte Daten. Ein leeres Projekt wählen.', 'Unknown data. Choose an empty project.'],
  web: ['Webregistrierung prüfen.', 'Check the web registration.'],
  auth: ['Anmeldeverfahren prüfen.', 'Check authentication settings.'],
  database: ['Datenbankregion weicht ab. Projektwahl prüfen.', 'Database region differs. Check project selection.'],
  rules: ['Unbekannte Regeln werden nicht überschrieben.', 'Unknown rules will not be overwritten.'],
  indexes: ['Indexversion prüfen.', 'Check the index version.'],
  admin: ['Unklarer Admin-Status. Wiederherstellung prüfen.', 'Unknown admin state. Check recovery options.'],
  access: [
    'Zugriffsprüfung fehlgeschlagen. Regeln prüfen und kein Gerät koppeln.',
    'Access check failed. Review rules and do not pair a device.',
  ],
  unknown: ['Unvollständiger oder widersprüchlicher Zustand. Einrichtung prüfen.', 'Incomplete or inconsistent state. Review setup.'],
};

const cloudModes = [
  'cloud-read',
  'cloud-plan',
  'cloud-apply',
  'cloud-upgrade',
  'cloud-compact',
  'cloud-teardown',
  'cloud-admin',
  'cloud-recover',
];

async function main() {
  let lang = 0;
  const t = (pair) => pair[lang];
  const names = Object.keys(scenarios);
  const title = (name) => t(messages[name === 'location' ? 'mismatch' : name]);
  const usage = () =>
    console.log(
      t(messages.usage) +
        '\nnpm run backend:setup -- --scenario empty --project ' +
        project +
        ' --region ' +
        region +
        ' [--lang de|en]\n' +
        names.join(' | ') +
        '\nnpm run backend:setup -- --local plan|prepare|check --project ' +
        project +
        ' --region ' +
        region +
        ' [--lang de|en]\nnpm run backend:setup -- --cloud-sim match --project ' +
        project +
        ' --region ' +
        region +
        ' [--lang de|en]\n' +
        cloudCases.join(' | ') +
        '\nnpm run backend:setup -- --cloud-read --project PROJECT_ID --number PROJECT_NUMBER --region ' +
        region +
        ' [--app-id APP_ID] [--lang de|en]' +
        '\nnpm run backend:setup -- --cloud-plan|--cloud-apply|--cloud-upgrade|--cloud-compact|--cloud-teardown --project PROJECT_ID --number PROJECT_NUMBER --region ' +
        region +
        ' [--app-id APP_ID] [--config-out FILE] [--dry-run] [--lang de|en]' +
        '\nnpm run backend:setup -- --cloud-admin|--cloud-recover --project PROJECT_ID --number PROJECT_NUMBER --app-id APP_ID --region ' +
        region +
        ' [--lang de|en]',
    );
  try {
    const options = {
      'cloud-read': { type: 'boolean' },
      'cloud-plan': { type: 'boolean' },
      'cloud-apply': { type: 'boolean' },
      'cloud-upgrade': { type: 'boolean' },
      'cloud-compact': { type: 'boolean' },
      'cloud-teardown': { type: 'boolean' },
      'cloud-admin': { type: 'boolean' },
      'cloud-recover': { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      'config-out': { type: 'string' },
      number: { type: 'string' },
      'app-id': { type: 'string' },
      'cloud-sim': { type: 'string' },
      local: { type: 'string' },
      scenario: { type: 'string' },
      project: { type: 'string' },
      region: { type: 'string' },
      lang: { type: 'string', default: 'de' },
      help: { type: 'boolean' },
    };
    const { values, tokens } = parseArgs({ options, tokens: true });
    lang = values.lang === 'en' ? 1 : 0;
    const activeCloudModes = cloudModes.filter((m) => values[m]);
    const banner =
      activeCloudModes.length === 1
        ? {
            'cloud-read': ['Firebase · Lesende Cloud-Prüfung', 'Firebase · Read-only cloud check'],
            'cloud-plan': ['Firebase · Einrichtungsvorschau (lesend)', 'Firebase · Setup preview (read-only)'],
            'cloud-apply': ['Firebase · Geprüfte Einrichtung', 'Firebase · Verified cloud setup'],
            'cloud-upgrade': ['Firebase · Versioniertes Regel-Upgrade', 'Firebase · Versioned rules upgrade'],
            'cloud-compact': ['Firebase · Epochen-Verdichtung (Löschmarkierungen)', 'Firebase · Epoch compaction (tombstones)'],
            'cloud-teardown': ['Firebase · Kontrollierter Rückbau', 'Firebase · Controlled teardown'],
            'cloud-admin': ['Firebase · Erstes Admin-Gerät freigeben', 'Firebase · Approve first admin device'],
            'cloud-recover': ['Firebase · Admin-Wiederherstellung', 'Firebase · Admin recovery'],
          }[activeCloudModes[0]]
        : values.local
          ? messages.local
          : messages.title;
    console.log(t(banner));
    if (!['de', 'en'].includes(values.lang) || new Set(tokens.map((token) => token.name)).size !== tokens.length) throw Error();
    if (values.help) {
      usage();
      return 0;
    }
    let { scenario = 'empty', project: target, region: location } = values;
    if (activeCloudModes.length > 1) throw Error();
    if (activeCloudModes.length === 1) {
      const mode = activeCloudModes[0];
      if (values.local !== undefined || values.scenario !== undefined || values['cloud-sim'] !== undefined || location !== region)
        throw Error();
      if (values['config-out'] !== undefined && mode !== 'cloud-apply') throw Error();
      if (values['dry-run'] && !['cloud-apply', 'cloud-upgrade', 'cloud-compact', 'cloud-teardown'].includes(mode)) throw Error();
      const cloudTarget = { project: target, number: values.number, region: location, appId: values['app-id'] };
      const { validCloudTarget } = await import('./cloud-rest.mjs');
      if (!validCloudTarget(cloudTarget)) throw Error();
      const report = await import('./cloud-report.mjs');
      if (mode === 'cloud-read') return await report.liveReport(cloudTarget, lang);
      if (mode === 'cloud-plan') return await report.planReport(cloudTarget, lang);
      if (mode === 'cloud-apply')
        return await report.applyReport(cloudTarget, { configOut: values['config-out'], dryRun: Boolean(values['dry-run']) }, lang);
      if (mode === 'cloud-upgrade') return await report.upgradeReport(cloudTarget, { dryRun: Boolean(values['dry-run']) }, lang);
      if (mode === 'cloud-compact') return await report.compactReport(cloudTarget, { dryRun: Boolean(values['dry-run']) }, lang);
      if (mode === 'cloud-teardown') return await report.teardownReport(cloudTarget, { dryRun: Boolean(values['dry-run']) }, lang);
      if (mode === 'cloud-admin' || mode === 'cloud-recover') {
        if (!values['app-id']) throw Error();
        return await report.adminActionReport(cloudTarget, mode === 'cloud-recover', lang);
      }
    }
    if (values.number !== undefined || values['app-id'] !== undefined || values['config-out'] !== undefined || values['dry-run'])
      throw Error();
    if (values['cloud-sim'] !== undefined) {
      if (values.local !== undefined || values.scenario !== undefined || !cloudCases.includes(values['cloud-sim'])) throw Error();
      const { cloudReport } = await import('./cloud-report.mjs');
      return await cloudReport(values['cloud-sim'], target, location, lang);
    }
    if (values.local !== undefined) {
      if (values.scenario !== undefined || !['plan', 'prepare', 'check'].includes(values.local)) throw Error();
      try {
        if (target !== project) throw Error('project');
        if (location !== region) throw Error('region');
        const { inventory, prepare, template } = await import('./template.mjs');
        const { spec } = await template();
        console.log(project + ' · ' + region + ' · v' + version + ' · Schema ' + spec.schema + ' · Protocol ' + spec.minProtocol);
        const plan = await inventory();
        console.log(t(messages.installed) + ' · ' + (plan.installed.join(', ') || '—'));
        console.log(t(messages.missing) + ' · ' + (plan.missing.join(', ') || '—'));
        if (values.local === 'prepare') {
          await prepare(undefined, (name) => console.log('+ ' + name));
          console.log(t(messages.installed) + ' · ' + (plan.installed.length + plan.missing.length));
        }
        if (values.local === 'check') {
          if (plan.missing.length) throw Error('incomplete');
          const { localEnvironment, setupEmulator } = await import('./setup-emulator.mjs');
          localEnvironment();
          const result = await setupEmulator();
          console.log(t(messages.safe));
          console.log(t(result === 'ready' ? messages.adminReady : messages.waiting));
        }
        return 0;
      } catch (error) {
        const reason = Object.hasOwn(reasons, error.message) ? error.message : values.local === 'check' ? 'emulator' : 'unknown';
        console.error(t(messages.blocked) + ' · ' + t(reasons[reason]));
        return 2;
      }
    }
    if (process.stdin.isTTY && !values.scenario && target === undefined && location === undefined) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        names.forEach((name, i) => console.log(i + 1 + '. ' + title(name)));
        const choice = (await rl.question(t(messages.choose) + ' > ')).trim() || '1';
        scenario = names.find((_, i) => String(i + 1) === choice);
        if (!scenario) throw Error();
        target = (await rl.question(t(messages.target) + ' (' + project + ') > ')).trim();
        if (target === project) location = (await rl.question(t(messages.location) + ' (' + region + ') > ')).trim();
      } finally {
        rl.close();
      }
    }
    if (!Object.hasOwn(scenarios, scenario)) throw Error();
    console.log(t(messages.label) + ' · ' + title(scenario) + ' · ' + project + ' · ' + region + ' · v' + version);
    const plan = preview(scenarios[scenario], target, location);
    if (plan.reason) {
      console.error(t(messages.stop) + ' · ' + t(reasons[plan.reason]));
      if (!target || !location) usage();
      return 2;
    }
    console.log(plan.actions.length ? t(messages.header) : t(messages.done));
    plan.actions.forEach((key, i) => console.log(i + 1 + '. ' + t(actions[key])));
    console.log(t(messages.footer));
    return 0;
  } catch {
    console.error(t(messages.bad));
    usage();
    return 1;
  }
}
process.exitCode = await main();
