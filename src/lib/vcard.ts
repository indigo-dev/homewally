import type { Birthday } from './birthdays';

export interface ImportedBirthday {
  name: string;
  /** 1..12 */
  month: number;
  /** 1..31 */
  day: number;
  /** optional 4-digit birth year */
  year?: number;
}

const MAX_DAY = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function validMonthDay(month: number, day: number): boolean {
  return Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(day) && day >= 1 && day <= MAX_DAY[month - 1];
}

/** Parses common vCard / Android Contacts birthday formats (YYYY-MM-DD, YYYYMMDD, --MM-DD, --MMDD). */
export function parseBirthdayDateString(raw: string, omitYearValue?: number): { month: number; day: number; year?: number } | null {
  const s = raw.trim().split('T')[0];
  if (!s) return null;

  // --MM-DD or --MMDD (year omitted, RFC 6350 / Android Contacts)
  let m = /^--(\d{2})-?(\d{2})$/.exec(s);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    return validMonthDay(month, day) ? { month, day } : null;
  }

  // YYYY-MM-DD or YYYYMMDD
  m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s);
  if (m) {
    const rawYear = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (!validMonthDay(month, day)) return null;
    const omit = (omitYearValue && rawYear === omitYearValue) || rawYear < 1900 || rawYear > 2100;
    return omit ? { month, day } : { month, day, year: rawYear };
  }

  return null;
}

function decodeQuotedPrintableUtf8(raw: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '=' && i + 2 < raw.length && /^[0-9a-f]{2}$/i.test(raw.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(raw.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = raw.charCodeAt(i);
      if (code < 128) bytes.push(code);
      else bytes.push(...new TextEncoder().encode(raw[i]));
    }
  }
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return raw;
  }
}

function unescapeVcardText(raw: string): string {
  return raw
    .replace(/\\n/gi, ' ')
    .replace(/\\([,;\\])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function unfoldVcardLines(text: string): string[] {
  // Handle soft line breaks for QUOTED-PRINTABLE (`=\r\n`) and RFC line folding (`\r\n ` / `\r\n\t`)
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/=\n(?![A-Z]+:)/g, '')
    .replace(/\n[ \t]/g, '')
    .split('\n');
}

function formatNameFromN(rawN: string): string {
  const parts = rawN.split(';').map((p) => unescapeVcardText(p));
  const [family = '', given = '', additional = ''] = parts;
  return [given, additional, family].filter(Boolean).join(' ').trim();
}

/** Parses one or more vCard (2.1 / 3.0 / 4.0) entries and returns unique contacts that have a valid BDAY. */
export function parseVcardBirthdays(vcfText: string): ImportedBirthday[] {
  const lines = unfoldVcardLines(vcfText);
  const out: ImportedBirthday[] = [];
  const seen = new Set<string>();

  let inCard = false;
  let fn = '';
  let nFallback = '';
  let bday: { month: number; day: number; year?: number } | null = null;

  const flush = () => {
    const name = (fn || nFallback).trim();
    if (name && bday) {
      const key = `${name.toLowerCase()}|${bday.month}|${bday.day}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ name, ...bday });
      }
    }
    fn = '';
    nFallback = '';
    bday = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VCARD') {
      inCard = true;
      fn = '';
      nFallback = '';
      bday = null;
      continue;
    }
    if (upper === 'END:VCARD') {
      if (inCard) flush();
      inCard = false;
      continue;
    }
    if (!inCard) continue;

    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const header = line.slice(0, colon);
    let value = line.slice(colon + 1);
    const [rawProp, ...params] = header.split(';');
    const prop = rawProp.replace(/^[^.]+\./, '').toUpperCase();
    const isQp = params.some((p) => /ENCODING=QUOTED-PRINTABLE/i.test(p) || /^QUOTED-PRINTABLE$/i.test(p));
    if (isQp) value = decodeQuotedPrintableUtf8(value);

    if (prop === 'FN') {
      fn = unescapeVcardText(value);
    } else if (prop === 'N' && !nFallback) {
      nFallback = formatNameFromN(value);
    } else if (prop === 'BDAY') {
      const omitParam = params.find((p) => /^X-APPLE-OMIT-YEAR=/i.test(p));
      const omitYear = omitParam ? Number(omitParam.split('=')[1]) : undefined;
      const parsed = parseBirthdayDateString(value, Number.isFinite(omitYear) ? omitYear : undefined);
      if (parsed) bday = parsed;
    }
  }

  return out;
}

export interface BirthdayImportPlan {
  toAdd: ImportedBirthday[];
  toEnrichYear: { id: string; year: number }[];
  skipped: number;
}

/** Deduplicates incoming birthdays against existing entries by normalized name + month + day. */
export function planBirthdayImport(existing: readonly Birthday[], incoming: readonly ImportedBirthday[]): BirthdayImportPlan {
  const byKey = new Map<string, Birthday>();
  for (const b of existing) {
    byKey.set(`${b.name.trim().toLowerCase()}|${b.month}|${b.day}`, b);
  }

  const toAdd: ImportedBirthday[] = [];
  const toEnrichYear: { id: string; year: number }[] = [];
  const seenNew = new Set<string>();
  let skipped = 0;

  for (const item of incoming) {
    const name = item.name.trim();
    if (!name || !validMonthDay(item.month, item.day)) continue;
    const key = `${name.toLowerCase()}|${item.month}|${item.day}`;
    const match = byKey.get(key);
    if (match) {
      if (!match.year && item.year && !toEnrichYear.some((e) => e.id === match.id)) {
        toEnrichYear.push({ id: match.id, year: item.year });
      } else {
        skipped += 1;
      }
      continue;
    }
    if (seenNew.has(key)) {
      skipped += 1;
      continue;
    }
    seenNew.add(key);
    toAdd.push({ name, month: item.month, day: item.day, ...(item.year ? { year: item.year } : {}) });
  }

  return { toAdd, toEnrichYear, skipped };
}
