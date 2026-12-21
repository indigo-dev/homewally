import { describe, expect, it } from 'vitest';
import type { Birthday } from './birthdays';
import { parseBirthdayDateString, parseVcardBirthdays, planBirthdayImport } from './vcard';

describe('vCard birthday parser', () => {
  it('parses standard, compact, yearless and Apple omit-year birthday formats', () => {
    expect(parseBirthdayDateString('1990-05-14')).toEqual({ month: 5, day: 14, year: 1990 });
    expect(parseBirthdayDateString('19841203')).toEqual({ month: 12, day: 3, year: 1984 });
    expect(parseBirthdayDateString('--04-22')).toEqual({ month: 4, day: 22 });
    expect(parseBirthdayDateString('--0229')).toEqual({ month: 2, day: 29 });
    expect(parseBirthdayDateString('1604-07-19', 1604)).toEqual({ month: 7, day: 19 });
    expect(parseBirthdayDateString('2026-02-30')).toBeNull();
  });

  it('extracts birthdays from multi-contact vCard 2.1/3.0/4.0 files incl. QUOTED-PRINTABLE and folded lines', () => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Oma Erna',
      'BDAY:1948-03-17',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:2.1',
      'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=BCrgen M=C3=BCller',
      'BDAY;VALUE=DATE:19751109',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Schmidt;Lisa;;',
      'BDAY;X-APPLE-OMIT-YEAR=1604:1604-08-25',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:Ohne Geburtstag',
      'TEL:+49123456',
      'END:VCARD',
    ].join('\r\n');

    expect(parseVcardBirthdays(vcf)).toEqual([
      { name: 'Oma Erna', month: 3, day: 17, year: 1948 },
      { name: 'Jürgen Müller', month: 11, day: 9, year: 1975 },
      { name: 'Lisa Schmidt', month: 8, day: 25 },
    ]);
  });

  it('deduplicates against existing birthdays and enriches missing birth years', () => {
    const existing: Birthday[] = [
      { id: 'b1', name: 'Oma Erna', month: 3, day: 17, createdAt: 1 },
      { id: 'b2', name: 'Max Mustermann', month: 6, day: 1, year: 1992, createdAt: 2 },
    ];
    const plan = planBirthdayImport(existing, [
      { name: 'Oma Erna', month: 3, day: 17, year: 1948 },
      { name: 'Max Mustermann', month: 6, day: 1, year: 1992 },
      { name: 'Lisa Schmidt', month: 8, day: 25 },
      { name: 'Lisa Schmidt', month: 8, day: 25 },
    ]);
    expect(plan.toAdd).toEqual([{ name: 'Lisa Schmidt', month: 8, day: 25 }]);
    expect(plan.toEnrichYear).toEqual([{ id: 'b1', year: 1948 }]);
    expect(plan.skipped).toBe(2);
  });
});
