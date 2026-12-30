import { createInterface } from 'node:readline/promises';
import { inspectCloud } from './cloud-inventory.mjs';
import { example, simulatedReader } from './cloud-fixtures.mjs';
import { applyCloud, compactEpoch, inspectRecoveryAdmin, planCloud, SPARK_QUOTAS, teardownCloud, upgradeCloud } from './cloud-ops.mjs';
import { grantFirst, targetFor } from './cloud-device.mjs';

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
  rulesUpgrade: [
    'Ältere geprüfte HomeWally-Regeln erkannt. Upgrade mit --cloud-upgrade möglich.',
    'Older reviewed HomeWally rules detected. Upgrade available with --cloud-upgrade.',
  ],
  rulesLocked: ['Datenbankregeln sind gesperrt (Rückbauzustand).', 'Database rules are locked (teardown state).'],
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
  'upgrade-required': [
    'Zuerst Regeln mit --cloud-upgrade auf die aktuelle Version aktualisieren.',
    'Upgrade rules to the current version with --cloud-upgrade first.',
  ],
  'non-anonymous-auth': [
    'Nicht-anonyme Auth-Konten gefunden. Rückbau gestoppt, um fremde Konten zu schützen.',
    'Non-anonymous Auth accounts detected. Teardown stopped to protect non-anonymous users.',
  ],
};

const stepLabels = {
  enableApis: [
    'Benötigte Google-APIs im Projekt aktivieren (Firestore, Rules, Identity Toolkit).',
    'Enable required Google APIs in the project (Firestore, Rules, Identity Toolkit).',
  ],
  createWebApp: ['HomeWally als Web-App im Projekt registrieren.', 'Register HomeWally as a Web App in the project.'],
  enableAnonymousAuth: [
    'Anonyme Geräteanmeldung aktivieren (ohne automatische Kontolöschung).',
    'Enable anonymous device sign-in (with auto-delete disabled).',
  ],
  createDatabase: [
    'Firestore-Standarddatenbank (Native) in europe-west3 anlegen.',
    'Create default Firestore Native database in europe-west3.',
  ],
  deployRules: ['Geprüfte versionierte Sicherheitsregeln bereitstellen.', 'Deploy reviewed versioned security rules.'],
  verifyAccess: [
    'Zugriffsschutz mit temporärem Testkonto prüfen (Lesen & Selbstfreigabe verweigert).',
    'Verify access denial with a temporary test account (read & self-approval denied).',
  ],
  exportWebConfig: ['Öffentliche 3-Feld-Webkonfiguration als JSON-Datei speichern.', 'Save public 3-field web configuration as JSON file.'],
  approveFirstAdmin: [
    'Erstes Admin-Gerät in HomeWally einrichten und mit --cloud-admin freigeben.',
    'Set up first admin device in HomeWally and approve with --cloud-admin.',
  ],
};

function printSparkAndPrivacyNote(language) {
  const t = (pair) => pair[language];
  console.log(
    t([
      `Spark-Kontingente (Richtwert, kein Tarifwechsel): ${SPARK_QUOTAS.readsPerDay.toLocaleString('de-DE')} Lesezugriffe/Tag, ${SPARK_QUOTAS.writesPerDay.toLocaleString('de-DE')} Schreibzugriffe/Tag, ${SPARK_QUOTAS.storageGiB} GiB Speicher.`,
      `Spark quotas (reference, no plan upgrade): ${SPARK_QUOTAS.readsPerDay.toLocaleString('en-US')} reads/day, ${SPARK_QUOTAS.writesPerDay.toLocaleString('en-US')} writes/day, ${SPARK_QUOTAS.storageGiB} GiB storage.`,
    ]),
  );
  console.log(
    t([
      'Datenschutzhinweis: Keine Ende-zu-Ende-Verschlüsselung. Projektinhaber und aktive Geräte sehen geteilte Artikel. Projektzugriff für Admin-Wiederherstellung aufbewahren.',
      'Privacy notice: No end-to-end encryption. The project owner and active devices can read shared items. Keep project access for admin recovery.',
    ]),
  );
}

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
  const result = await inspectCloud(target, read, { timeout: 60000, live: true, allowHigherEpoch: true });
  if (result.checked.includes('billing')) console.log(['Kein Abrechnungskonto verknüpft.', 'No billing account linked.'][language]);
  return printResult(result, language);
}

function shellArg(value) {
  return /\s/.test(value) ? `"${value.replaceAll('"', '\\"')}"` : value;
}

export function formatSetupCommand(flag, target, { appId, configOut } = {}) {
  const resolvedAppId = appId || target.appId;
  const parts = ['npm run backend:setup --', flag, '--project', target.project, '--number', String(target.number)];
  if (resolvedAppId) parts.push('--app-id', resolvedAppId);
  if (target.region) parts.push('--region', target.region);
  if (configOut) parts.push('--config-out', shellArg(configOut));
  return parts.join(' ');
}

function printResult(result, language) {
  const t = (pair) => pair[language];
  for (const key of result.checked ?? []) console.log('✓ ' + t(sections[key]));
  for (const note of result.notes ?? []) console.log(t(findings[note]));
  if (result.status === 'blocked') {
    const sec = result.section && sections[result.section] ? ' · ' + t(sections[result.section]) : '';
    const msg = findings[result.reason] ? t(findings[result.reason]) : result.reason;
    console.error(t(findings.blocked) + sec + ' · ' + msg);
    return 2;
  }
  if (findings[result.status]) console.log(t(findings[result.status]));
  return 0;
}

async function askConfirm(promptText, expectedToken) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(promptText + ' [' + expectedToken + '] > ')).trim();
    return answer === expectedToken;
  } finally {
    rl.close();
  }
}

export async function planReport(target, language) {
  const t = (pair) => pair[language];
  const plan = await planCloud(target);
  const code = printResult(plan, language);
  if (code !== 0) return code;
  printSparkAndPrivacyNote(language);
  if (plan.steps.length === 0) {
    console.log(
      t([
        `Projekt bereit · Epoche ${plan.details?.config?.epoch ?? 1} · Regeln ${plan.details?.rulesVersion ?? 'v1'}.`,
        `Project ready · Epoch ${plan.details?.config?.epoch ?? 1} · Rules ${plan.details?.rulesVersion ?? 'v1'}.`,
      ]),
    );
    return 0;
  }
  console.log(t(['Geplante Schritte:', 'Planned steps:']));
  plan.steps.forEach((s, i) => console.log(`${i + 1}. ${t(stepLabels[s])}`));
  console.log(t(['Vorschau abgeschlossen. Keine Änderungen durchgeführt.', 'Preview complete. No changes applied.']));
  return 0;
}

export async function applyReport(target, { configOut, dryRun }, language) {
  const t = (pair) => pair[language];
  const plan = await planCloud(target);
  const code = printResult(plan, language);
  if (code !== 0) return code;
  printSparkAndPrivacyNote(language);
  const actionable = plan.steps.filter((s) => s !== 'approveFirstAdmin');
  if (actionable.length === 0 && !configOut) {
    console.log(t(['Infrastruktur vollständig. Keine Änderungen nötig.', 'Infrastructure complete. No changes needed.']));
    if (plan.steps.includes('approveFirstAdmin')) {
      console.log(t(stepLabels.approveFirstAdmin));
    }
    return 0;
  }
  console.log(t(['Folgende Schritte werden ausgeführt:', 'The following steps will be executed:']));
  plan.steps.forEach((s, i) => console.log(`${i + 1}. ${t(stepLabels[s])}`));
  if (dryRun) {
    console.log(t(['Probelauf (--dry-run): Keine Änderungen durchgeführt.', 'Dry run (--dry-run): No changes applied.']));
    return 0;
  }
  if (!process.stdin.isTTY) {
    console.error(
      t([
        'Interaktive Bestätigung erforderlich. Nutze --cloud-plan oder --dry-run.',
        'Interactive confirmation required. Use --cloud-plan or --dry-run.',
      ]),
    );
    return 2;
  }
  const ok = await askConfirm(
    t([`Änderungen auf Projekt ${target.project} ausführen?`, `Apply changes to project ${target.project}?`]),
    'APPLY',
  );
  if (!ok) {
    console.error(t(['Abgebrochen. Keine Änderungen durchgeführt.', 'Cancelled. No changes applied.']));
    return 2;
  }
  const result = await applyCloud(target, {
    configOut,
    onStep: (step) => console.log('✓ ' + t(stepLabels[step])),
  });
  if (result.status === 'manual-step-required') {
    const resumeCmd = formatSetupCommand('--cloud-apply', target, { appId: result.appId, configOut });
    console.log(
      t([
        'Manueller Konsolenschritt nötig: Öffne in der Firebase Console → Authentication → Erste Schritte → Anonym aktivieren (ohne automatische Kontolöschung). Ignoriere dabei den Hinweis „Über Google anmelden“ und aktiviere keine weiteren Anbieter. Starte danach diesen Befehl erneut – abgeschlossene Schritte werden übersprungen:',
        'Manual console step required: Open Firebase Console → Authentication → Get started → Enable Anonymous sign-in (keep auto-delete off). Ignore any "Sign in with Google" recommendation banner and do not enable other providers. Then re-run this command to resume:',
      ]),
    );
    console.log(resumeCmd);
    return 2;
  }
  if (result.status === 'blocked') return printResult(result, language);
  console.log(
    t([
      `Einrichtung geprüft · App-ID: ${result.appId} · Zugriffsschutz bestätigt.`,
      `Setup verified · App ID: ${result.appId} · Access denial confirmed.`,
    ]),
  );
  if (result.configOut) {
    console.log(
      t([
        `Web-Konfiguration gespeichert: ${result.configOut} (in HomeWally unter Einstellungen → Gerät & Daten → Familienverbindung → Erstes Gerät einrichten laden).`,
        `Web configuration saved: ${result.configOut} (load in HomeWally under Settings → Device & Data → Family sync → Set up the first device).`,
      ]),
    );
  }
  if (result.status === 'needs-admin') {
    const adminCmd = formatSetupCommand('--cloud-admin', target, { appId: result.appId });
    console.log(
      t([
        `Nächster Schritt: Erstes Admin-Gerät (empfohlen: persönliches Smartphone oder PC; Wand-Tablet später per QR koppeln) in HomeWally einrichten und mit folgendem Befehl freigeben:\n${adminCmd}`,
        `Next step: Set up the first admin device (recommended: personal phone or PC; pair a wall tablet later via QR) in HomeWally and approve it with:\n${adminCmd}`,
      ]),
    );
  }
  return 0;
}

export async function upgradeReport(target, { dryRun }, language) {
  const t = (pair) => pair[language];
  const preview = await upgradeCloud(target, { dryRun: true });
  if (preview.status === 'blocked') return printResult(preview, language);
  if (preview.status === 'up-to-date') {
    console.log(t([`Regeln bereits aktuell (${preview.version}).`, `Rules already up to date (${preview.version}).`]));
    return 0;
  }
  console.log(
    t([
      `Regel-Upgrade verfügbar: ${preview.fromVersion} → ${preview.toVersion}. Bestehende Daten bleiben erhalten.`,
      `Rules upgrade available: ${preview.fromVersion} → ${preview.toVersion}. Existing data is preserved.`,
    ]),
  );
  if (dryRun) {
    console.log(t(['Probelauf (--dry-run): Keine Änderungen durchgeführt.', 'Dry run (--dry-run): No changes applied.']));
    return 0;
  }
  if (!process.stdin.isTTY) {
    console.error(t(['Interaktive Bestätigung erforderlich.', 'Interactive confirmation required.']));
    return 2;
  }
  const ok = await askConfirm(
    t([`Upgrade auf ${preview.toVersion} jetzt ausführen?`, `Apply upgrade to ${preview.toVersion} now?`]),
    'UPGRADE',
  );
  if (!ok) {
    console.error(t(['Abgebrochen.', 'Cancelled.']));
    return 2;
  }
  const done = await upgradeCloud(target, { dryRun: false });
  if (done.status === 'blocked') return printResult(done, language);
  console.log(
    t([
      `Upgrade abgeschlossen (${done.fromVersion} → ${done.toVersion}). Zugriffsschutz erneut bestätigt.`,
      `Upgrade complete (${done.fromVersion} → ${done.toVersion}). Access denial re-verified.`,
    ]),
  );
  return 0;
}

export async function compactReport(target, { dryRun }, language) {
  const t = (pair) => pair[language];
  const preview = await compactEpoch(target, { dryRun: true });
  if (preview.status === 'blocked') return printResult(preview, language);
  if (preview.status === 'no-tombstones') {
    console.log(
      t([
        `Keine Löschmarkierungen in Epoche ${preview.currentEpoch} (${preview.activeCount} aktive Artikel). Kein Epochenwechsel nötig.`,
        `No tombstones in epoch ${preview.currentEpoch} (${preview.activeCount} active items). No epoch compaction needed.`,
      ]),
    );
    return 0;
  }
  console.log(
    t([
      `Epochenwechsel ${preview.currentEpoch} → ${preview.nextEpoch}: ${preview.activeCount} aktive Artikel übernehmen, ${preview.tombstoneCount} Löschmarkierungen entfernen.`,
      `Epoch switch ${preview.currentEpoch} → ${preview.nextEpoch}: migrate ${preview.activeCount} active items, remove ${preview.tombstoneCount} tombstones.`,
    ]),
  );
  console.log(
    t([
      'Hinweis: Die vorherige Epoche wird durch die Regeln gesperrt. Geräte nehmen offene Änderungen beim Neuverbinden mit, sofern die App aktuell ist.',
      'Note: The rules lock the previous epoch. Up-to-date apps take pending changes along when they reconnect.',
    ]),
  );
  if (preview.unfinished)
    console.log(
      t([
        `Eine frühere Verdichtung wurde unterbrochen. Sie wird zuerst abgeschlossen.`,
        `An earlier compaction was interrupted. It will be completed first.`,
      ]),
    );
  if (dryRun) {
    console.log(t(['Probelauf (--dry-run): Keine Änderungen durchgeführt.', 'Dry run (--dry-run): No changes applied.']));
    return 0;
  }
  if (!process.stdin.isTTY) {
    console.error(t(['Interaktive Bestätigung erforderlich.', 'Interactive confirmation required.']));
    return 2;
  }
  const ok = await askConfirm(
    t([
      `Epoche ${preview.currentEpoch} → ${preview.nextEpoch} jetzt verdichten?`,
      `Compact epoch ${preview.currentEpoch} → ${preview.nextEpoch} now?`,
    ]),
    'COMPACT',
  );
  if (!ok) {
    console.error(t(['Abgebrochen.', 'Cancelled.']));
    return 2;
  }
  const done = await compactEpoch(target, { dryRun: false });
  if (done.status === 'blocked') return printResult(done, language);
  if (done.status === 'resumed') {
    console.log(
      t([
        `Unterbrochene Verdichtung abgeschlossen: Epoche ${done.epoch} · ${done.lateChanges} späte Änderungen übernommen.`,
        `Interrupted compaction completed: Epoch ${done.epoch} · ${done.lateChanges} late changes carried over.`,
      ]),
    );
    return 0;
  }
  console.log(
    t([
      `Verdichtung abgeschlossen: Epoche ${done.epoch} aktiv · ${done.migratedActive} aktive Artikel übernommen · ${done.removedTombstones} Löschmarkierungen bereinigt.`,
      `Compaction complete: Epoch ${done.epoch} active · ${done.migratedActive} active items migrated · ${done.removedTombstones} tombstones cleaned up.`,
    ]),
  );
  return 0;
}

export async function teardownReport(target, { dryRun }, language) {
  const t = (pair) => pair[language];
  const preview = await teardownCloud(target, { dryRun: true });
  if (preview.status === 'blocked') return printResult(preview, language);
  console.log(
    t([
      `Rückbau-Vorschau für ${target.project}: Regeln sperren = ${preview.willLockRules ? 'ja' : 'bereits gesperrt'} · Dokumente/Unterkollektionen = ${preview.documentCount} · Anonyme Konten = ${preview.anonymousAccountCount}.`,
      `Teardown preview for ${target.project}: lock rules = ${preview.willLockRules ? 'yes' : 'already locked'} · documents/subcollections = ${preview.documentCount} · anonymous accounts = ${preview.anonymousAccountCount}.`,
    ]),
  );
  console.log(
    t([
      'Das Firebase-/Google-Cloud-Projekt selbst wird NICHT gelöscht. Reihenfolge: 1. Zugriffe sperren, 2. HomeWally-Daten entfernen, 3. Anonyme Konten entfernen.',
      'The Firebase / Google Cloud project itself is NOT deleted. Order: 1. Lock access, 2. Delete HomeWally data, 3. Delete anonymous accounts.',
    ]),
  );
  if (dryRun) {
    console.log(t(['Probelauf (--dry-run): Keine Änderungen durchgeführt.', 'Dry run (--dry-run): No changes applied.']));
    return 0;
  }
  if (!process.stdin.isTTY) {
    console.error(t(['Interaktive Bestätigung erforderlich.', 'Interactive confirmation required.']));
    return 2;
  }
  const expected = 'TEARDOWN ' + target.project;
  const ok = await askConfirm(
    t([
      'Alle HomeWally-Zugriffe, -Daten und anonymen Konten unwiderruflich entfernen?',
      'Permanently remove all HomeWally access, data and anonymous accounts?',
    ]),
    expected,
  );
  if (!ok) {
    console.error(t(['Abgebrochen. Keine Änderungen durchgeführt.', 'Cancelled. No changes applied.']));
    return 2;
  }
  const done = await teardownCloud(target, { dryRun: false });
  if (done.status === 'blocked') return printResult(done, language);
  console.log(
    t([
      `Rückbau abgeschlossen · Regeln gesperrt: ${done.rulesLocked ? 'ja' : 'unverändert'} · Gelöschte Dokumente: ${done.deletedDocs} · Gelöschte anonyme Konten: ${done.deletedAccounts}. Das Projekt selbst bleibt bestehen.`,
      `Teardown complete · Rules locked: ${done.rulesLocked ? 'yes' : 'unchanged'} · Deleted documents: ${done.deletedDocs} · Deleted anonymous accounts: ${done.deletedAccounts}. The project itself remains intact.`,
    ]),
  );
  return 0;
}

export async function adminActionReport(target, recover, language) {
  const t = (pair) => pair[language];
  const strictTarget = targetFor(target.project, target.number, target.appId);
  if (!process.stdin.isTTY) {
    console.error(t(['Interaktive Bestätigung erforderlich.', 'Interactive confirmation required.']));
    return 2;
  }
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    let previous;
    if (recover) {
      const info = await inspectRecoveryAdmin(strictTarget);
      console.log(
        t([
          `Aktueller Admin in Firestore (Epoche ${info.epoch}): ${info.currentAdminUid}`,
          `Current admin in Firestore (Epoch ${info.epoch}): ${info.currentAdminUid}`,
        ]),
      );
      previous = (
        await input.question(t(['Bisherige Admin-ID zur Bestätigung eingeben > ', 'Enter previous admin ID to confirm > ']))
      ).trim();
      if (!previous || previous !== info.currentAdminUid) {
        console.error(t(['Bisherige Admin-ID stimmt nicht überein. Abgebrochen.', 'Previous admin ID does not match. Cancelled.']));
        return 2;
      }
    }
    const uid = (await input.question(t(['Neue Geräte-ID aus HomeWally eingeben > ', 'Enter new device ID from HomeWally > ']))).trim();
    const confirm = (
      await input.question(
        `${strictTarget.project} · ${uid}\n` + t(['Admin-Freigabe bestätigen [ADMIN] > ', 'Confirm admin approval [ADMIN] > ']),
      )
    ).trim();
    if (confirm !== 'ADMIN') {
      console.error(t(['Abgebrochen.', 'Cancelled.']));
      return 2;
    }
    if (recover) {
      const second = (
        await input.question(
          t([
            'Bisheriges Admin-Gerät sperren und ersetzen (Daten bleiben erhalten) [RECOVER] > ',
            'Revoke previous admin device and replace (data preserved) [RECOVER] > ',
          ]),
        )
      ).trim();
      if (second !== 'RECOVER') {
        console.error(t(['Abgebrochen.', 'Cancelled.']));
        return 2;
      }
    }
    await grantFirst(strictTarget, uid, undefined, previous);
    console.log(
      t([
        recover
          ? 'Admin wiederhergestellt. Das alte Gerät wurde gesperrt; gemeinsame Daten bleiben erhalten.'
          : 'Erstes Admin-Gerät freigegeben. Jetzt in HomeWally „Freigabe prüfen“ wählen.',
        recover
          ? 'Admin recovered. The old device was revoked; shared data is preserved.'
          : 'First admin device approved. Now select “Check approval” in HomeWally.',
      ]),
    );
    return 0;
  } catch (err) {
    console.error(t(['Einrichtung gestoppt', 'Setup stopped']) + ' · ' + (err?.message || 'error'));
    return 2;
  } finally {
    input.close();
  }
}
