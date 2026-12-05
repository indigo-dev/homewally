import { dayKey } from '../lib/dates';
import { centsFromInput, type Expense, type FinancePerson } from '../lib/finance';
import { parseYmd } from '../lib/localEvents';
import { MAX_WMA_BYTES, readZip } from '../modules/zip';
import type { Member } from '../types';

const HEADERS = {
  title: ['description', 'title', 'beschreibung', 'titel', 'bezeichnung'],
  date: ['date', 'datum'],
  amount: ['amount', 'cost', 'betrag', 'kosten'],
  payer: ['paid by', 'payer', 'bezahlt von', 'zahler'],
  participants: ['split among', 'split between', 'participants', 'aufgeteilt auf', 'teilnehmer', 'teilnehmende'],
  currency: ['currency', 'währung'],
} as const;

const nameKey = (name: string) => name.trim().normalize('NFC').toLowerCase();

function parseDate(value: string): string | undefined {
  const german = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  const date = german ? `${german[3]}-${german[2].padStart(2, '0')}-${german[1].padStart(2, '0')}` : value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && dayKey(parseYmd(date)) === date) return date;
  const serial = Number(value);
  // Excel's 1900 date system. Accept contemporary calendar dates only.
  if (Number.isInteger(serial) && serial >= 36_526 && serial < 73_051) {
    return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).toISOString().slice(0, 10);
  }
}

export function expensesFromSheet(rows: readonly string[][], group: string, members: readonly Member[]) {
  let indices: Record<keyof typeof HEADERS, number> | undefined;
  const header = rows.findIndex((row) => {
    const names = row.map(nameKey);
    const find = (label: keyof typeof HEADERS) => names.findIndex((name) => (HEADERS[label] as readonly string[]).includes(name));
    const candidate = {
      title: find('title'),
      date: find('date'),
      amount: find('amount'),
      payer: find('payer'),
      participants: find('participants'),
      currency: find('currency'),
    };
    if ([candidate.title, candidate.date, candidate.amount, candidate.payer, candidate.participants].some((index) => index < 0))
      return false;
    indices = candidate;
    return true;
  });
  if (header < 0 || !indices) return { expenses: [] as Expense[], skipped: 0 };
  const columns = indices;
  const result: Expense[] = [];
  const repeated = new Map<string, number>();
  let skipped = 0;
  const attributed = (name: string): FinancePerson => {
    const match = members.filter((member) => nameKey(member.name) === nameKey(name));
    return match.length === 1 ? { id: match[0].id, memberId: match[0].id, name: match[0].name } : { id: `import:${nameKey(name)}`, name };
  };
  for (const row of rows.slice(header + 1)) {
    if (!row.some((cell) => cell.trim())) continue;
    const cell = (field: keyof typeof HEADERS) => row[columns[field]]?.trim() ?? '';
    const title = cell('title');
    const date = parseDate(cell('date'));
    const cents = centsFromInput(cell('amount'));
    const payer = cell('payer');
    const currency = cell('currency').toUpperCase();
    const names = cell('participants')
      .split(/[,;\n]+/)
      .map((name) => name.trim())
      .filter(Boolean);
    if (
      !title ||
      !date ||
      !cents ||
      !payer ||
      !names.length ||
      (currency && currency !== 'EUR' && currency !== '€') ||
      names.some((name) => /^(alle|everyone|all)$/i.test(name))
    ) {
      skipped++;
      continue;
    }
    const participants = [...new Map(names.map(attributed).map((person) => [person.id, person])).values()];
    const signature = JSON.stringify([group, date, title, cents, nameKey(payer), names.map(nameKey).sort()]);
    const occurrence = (repeated.get(signature) ?? 0) + 1;
    repeated.set(signature, occurrence);
    result.push({ id: `excel:${signature}:${occurrence}`, group, title, date, cents, payer: attributed(payer), participants });
  }
  return { expenses: result, skipped };
}

function readXml(data: Uint8Array): Document {
  const xml = new TextDecoder().decode(data);
  if (/<!DOCTYPE/i.test(xml)) throw new Error('Unsupported workbook XML');
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) throw new Error('Invalid workbook XML');
  return document;
}

function columnIndex(reference: string): number {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? '';
  return [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

export async function readExpenseWorkbook(file: File, members: readonly Member[]) {
  if (file.size > MAX_WMA_BYTES) throw new Error('Workbook is too large');
  const archive = await readZip(new Uint8Array(await file.arrayBuffer()));
  const rawShared = archive.get('xl/sharedStrings.xml');
  const shared = rawShared ? [...readXml(rawShared).getElementsByTagNameNS('*', 'si')].map((cell) => cell.textContent ?? '') : [];
  const group = file.name.replace(/\.xlsx$/i, '');
  for (const [path, data] of archive) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(path)) continue;
    const xmlRows = readXml(data).getElementsByTagNameNS('*', 'row');
    if (xmlRows.length > 10_000) throw new Error('Workbook has too many rows');
    const rows = [...xmlRows].map((row) => {
      const values: string[] = [];
      for (const cell of row.getElementsByTagNameNS('*', 'c')) {
        const index = columnIndex(cell.getAttribute('r') ?? '');
        if (index < 0 || index > 256) continue;
        const value = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? '';
        const type = cell.getAttribute('t');
        values[index] = type === 's' ? (shared[Number(value)] ?? '') : type === 'inlineStr' ? (cell.textContent ?? '') : value;
      }
      return Array.from(values, (value) => value ?? '');
    });
    const result = expensesFromSheet(rows, group, members);
    if (result.expenses.length) return result;
  }
  return { expenses: [], skipped: 0 };
}
