import { inspectCloud } from './cloud-inventory.mjs';
import { example, simulatedReader } from './cloud-fixtures.mjs';

const sections = {
  project: ['Projektidentität', 'Project identity'],
  billing: ['Abrechnung', 'Billing'],
  iam: ['Leserechte', 'Read permissions'],
  apps: ['Apps', 'Apps'],
  auth: ['Anmeldung', 'Sign-in'],
  database: ['Datenbank', 'Database'],
  rules: ['Regeln', 'Rules'],
  indexes: ['Indexe und TTL', 'Indexes and TTL'],
  collections: ['Sammlungen', 'Collections'],
  version: ['Versionen', 'Versions'],
  consistency: ['Konsistenz', 'Consistency'],
};
const findings = {
  consumer: [
    'API im Kontingentprojekt nicht verfügbar. Zielprojekt unverändert.',
    'API unavailable in the quota project. Target unchanged.',
  ],
  noAuth: [
    'Firebase Authentication nicht eingerichtet. Anbieterabfragen übersprungen.',
    'Firebase Authentication is not configured. Provider queries skipped.',
  ],
  disabled: ['Benötigte API ist deaktiviert. Keine Änderung durchgeführt.', 'Required API is disabled. Nothing changed.'],
  empty: ['Kein App- oder Datenbankbestand im geprüften Umfang.', 'No app or database found within the checked scope.'],
  match: ['Vorhandene Metadaten passen zur Vorlage.', 'Existing metadata matches the template.'],
  partial: ['Unvollständige Einrichtung. Schritte vor einer Fortsetzung prüfen.', 'Partial setup. Review remaining steps before resuming.'],
  blocked: ['Prüfung gestoppt', 'Check stopped'],
  target: ['Projekt, Nummer, Status oder Zielregion stimmen nicht überein.', 'Project, number, state or target region does not match.'],
  billing: ['Abrechnung verknüpft oder unklar.', 'Billing is linked or uncertain.'],
  permissions: ['Leserechte fehlen oder wurden verweigert.', 'Read permissions are missing or denied.'],
  login: ['Anmeldung erforderlich.', 'Sign-in required.'],
  foreign: ['Unbekannte App oder fremder Datenbestand.', 'Unknown app or unrelated data.'],
  providers: ['Anmeldeverfahren oder Kontolöschung prüfen.', 'Check providers and automatic account deletion.'],
  database: ['Datenbanktyp, Anzahl oder Standort weichen ab.', 'Database type, count or location differs.'],
  rules: ['Aktive Regeln stimmen nicht mit der Vorlage überein.', 'Active rules do not match the template.'],
  indexes: ['Zusätzliche Indexe, Feldregeln oder Löschfristen prüfen.', 'Review extra indexes, field overrides or TTL policies.'],
  version: ['Schema, Protokoll, Datenepoche oder Vorlage weicht ab.', 'Schema, protocol, epoch or template differs.'],
  quota: ['Kontingent erreicht. Später erneut prüfen.', 'Quota exhausted. Try again later.'],
  incomplete: ['Unvollständige oder widersprüchliche Antwort.', 'Incomplete or inconsistent response.'],
  timeout: ['Zeitlimit überschritten.', 'Check timed out.'],
  unavailable: ['Keine verlässliche Antwort.', 'No reliable response.'],
  inconsistent: ['Widersprüchliche Einrichtung.', 'Inconsistent setup.'],
};
export async function cloudReport(scenario, project, region, language) {
  const read = await simulatedReader(scenario);
  const result = await inspectCloud({ ...example, project, region }, read);
  const t = (pair) => pair[language];
  console.log(
    t(['Nur simulierte Antworten · Keine Verbindung, keine Änderungen.', 'Simulated responses only · No connection or changes.']),
  );
  return printResult(result, language);
}
export async function liveReport(target, language) {
  const { restReader, cliToken, validCloudTarget } = await import('./cloud-rest.mjs');
  if (!validCloudTarget(target)) throw Error('Target');
  let credential;
  const read = restReader(target, () => (credential ??= cliToken()));
  const result = await inspectCloud(target, read, { timeout: 60000, live: true });
  if (result.checked.includes('billing')) console.log(['Kein Abrechnungskonto verknüpft.', 'No billing account linked.'][language]);
  return printResult(result, language);
}
function printResult(result, language) {
  const t = (pair) => pair[language];
  for (const key of result.checked) console.log('✓ ' + t(sections[key]));
  for (const note of result.notes ?? []) console.log(t(findings[note]));
  if (result.status === 'blocked') {
    console.error(t(findings.blocked) + ' · ' + t(sections[result.section]) + ' · ' + t(findings[result.reason]));
    return 2;
  }
  console.log(t(findings[result.status]));
  return 0;
}
