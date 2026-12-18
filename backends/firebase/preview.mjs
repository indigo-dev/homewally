import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { compareLists, selection } from './first-sync.mjs';

const source = {
  list: [
    { itemId: 'milk', qty: 2 },
    { itemId: 'apples', qty: 3 },
    { itemId: 'bakery', qty: 1 },
    { itemId: 'bread', qty: 4, demo: true },
  ],
  custom: [{ id: 'bakery' }],
};
const family = { milk: { state: 'active', qty: 1 }, bread: { state: 'active', qty: 2 } };
const preview = compareLists(source, family);
const { values } = parseArgs({
  options: { lang: { type: 'string', default: 'de' }, milk: { type: 'string' }, apples: { type: 'string' } },
});
const en = values.lang === 'en';
const t = (de, english) => (en ? english : de);
const names = { milk: t('Milch', 'Milk'), apples: t('Äpfel', 'Apples'), bread: t('Brot', 'Bread') };
function display(choices) {
  const changes = selection(preview, choices);
  console.log(
    [t('Artikel', 'Item'), t('Privat', 'Private'), t('Familie', 'Family'), t('Ergebnis', 'Result')].map((col) => col.padEnd(12)).join(''),
  );
  for (const { itemId, personal, family } of preview.lines) {
    const qty = changes.find((change) => change.itemId === itemId)?.qty ?? family;
    console.log([names[itemId], personal || '–', family || '–', qty || '–'].map((col) => String(col).padEnd(12)).join(''));
  }
  console.log(t('Geplante Änderungen', 'Planned changes') + ' · ' + changes.length);
}

async function main() {
  if (
    !['de', 'en'].includes(values.lang) ||
    [values.milk, values.apples].some((value) => value !== undefined && !['family', 'personal', 'sum'].includes(value))
  ) {
    console.error('npm run family:preview -- [--lang de|en] [--milk family|personal|sum] [--apples family|personal]');
    return 1;
  }
  console.log(t('Erstabgleich · lokale Beispieldaten · kein Upload', 'First sync · local sample data · no upload'));
  console.log(
    t('Privat', 'Private') +
      ' ' +
      preview.personalCount +
      ' · ' +
      t('Familie', 'Family') +
      ' ' +
      preview.familyCount +
      ' · ' +
      t('Überschneidungen', 'Overlaps') +
      ' ' +
      preview.overlaps,
  );
  console.log(
    t('Ein eigener Artikel bleibt privat. Demo-Einträge sind ausgeschlossen.', 'One custom item stays private. Demo entries are excluded.'),
  );
  const choices = [];
  const interactive = process.stdin.isTTY && values.milk === undefined && values.apples === undefined;
  const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  try {
    if (rl) display([]);
    for (const line of preview.lines) {
      if (!line.personal) continue;
      let mode = values[line.itemId] ?? 'family';
      if (rl) {
        const answer = await rl.question(
          names[line.itemId] +
            ' · ' +
            t('Enter Familie behalten, 1 private Menge übernehmen', 'Enter keep family, 1 use private amount') +
            (line.family ? t(', 2 addieren', ', 2 add both') : '') +
            ' > ',
        );
        if (answer === '1') mode = 'personal';
        else if (answer === '2' && line.family) mode = 'sum';
        else if (answer !== '') {
          console.log(t('Abgebrochen', 'Cancelled'));
          return 1;
        }
      }
      if (mode !== 'family') choices.push({ itemId: line.itemId, mode });
    }
    display(choices);
    console.log(
      t(
        'Die private Liste bleibt unverändert. Diese Vorschau speichert nichts.',
        'The private list is unchanged. This preview saves nothing.',
      ),
    );
    return 0;
  } finally {
    rl?.close();
  }
}
process.exitCode = await main();
