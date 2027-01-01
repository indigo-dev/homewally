import { describe, expect, it } from 'vitest';
import { ENTITY_PRESETS, type ReminderEntityKind } from './reminders';
import { parseReminderSymbol, REMINDER_SYMBOLS, reminderSymbol, reminderSymbolId } from './reminderSymbols';
import { resolveSymbol, splitSymbols, SYMBOL_SETS } from './symbols';

const id = (kind: ReminderEntityKind, title?: string, chosen?: string) => reminderSymbolId(reminderSymbol(kind, title, chosen));

describe('reminder symbols', () => {
  it('reads the picture from the title', () => {
    expect(id('car', 'TÜV / HU & AU')).toBe('🚗 ✅');
    expect(id('caravan', 'TÜV / Hauptuntersuchung')).toBe('🚐 ✅');
    expect(id('caravan', 'Gasprüfung (G 607)')).toBe('🔥 ✅');
    expect(id('contracts', 'Gasvertrag prüfen')).toBe('🔥');
    expect(id('contracts', 'Stromvertrag prüfen')).toBe('🔌');
    expect(id('contracts', 'Mitgliedschaft Training')).toBe('📝');
    expect(id('documents', 'Reisepass verlängern')).toBe('🪪 ✈️');
    expect(id('documents', 'Personalausweis verlängern')).toBe('🪪');
  });

  it('shows an insurance as a paper with what it covers', () => {
    expect(id('insurance', 'Vollständige Rechtsschutz')).toBe('📄 ⚖️');
    expect(id('car', 'KFZ-Versicherung prüfen')).toBe('📄 🚗');
    expect(id('insurance', 'Privathaftpflicht')).toBe('📄 ☂️');
    expect(id('insurance', 'Hausratversicherung')).toBe('📄 🛋️');
    expect(id('insurance', 'Motorradversicherung')).toBe('📄 🚲');
    expect(id('pet', 'Tierhaftpflicht')).toBe('📄 🐾');
    expect(id('insurance', 'Hunde-Police')).toBe('📄 🐾');
    expect(id('insurance', 'Irgendwas')).toBe('📄 🛡️');
    expect(id('insurance', 'Handyvertrag')).toBe('📱');
  });

  it('gives German and English suggestions the same picture', () => {
    for (const [kind, presets] of Object.entries(ENTITY_PRESETS))
      for (const p of presets) expect(id(kind as ReminderEntityKind, p.de), `${p.de} / ${p.en}`).toBe(id(kind as ReminderEntityKind, p.en));
  });

  it('keeps a chosen picture and ignores unknown ones', () => {
    expect(id('car', 'TÜV', '📄 ⚖️')).toBe('📄 ⚖️');
    expect(id('car', 'TÜV', 'quatsch')).toBe('🚗 ✅');
    expect(parseReminderSymbol(7)).toBeUndefined();
  });

  it('has a file for every picture in every set', () => {
    for (const set of SYMBOL_SETS)
      for (const emoji of REMINDER_SYMBOLS.flat())
        expect(resolveSymbol(set.id, emoji!), `${set.id} ${emoji}`).toMatchObject({ mode: 'image' });
  });
});

describe('splitSymbols', () => {
  it('finds symbols in text and leaves plain text alone', () => {
    expect(splitSymbols('Nur Text – 3 × ✓')).toBeNull();
    expect(splitSymbols('🎂 Oma')).toEqual([
      { text: '🎂', symbol: true },
      { text: ' Oma', symbol: false },
    ]);
  });
  it('never cuts a joined or skin-toned emoji apart', () => {
    expect(splitSymbols('👩‍🍳')).toBeNull();
    expect(splitSymbols('🏋🏽')).toBeNull();
    expect(splitSymbols('👨‍👩‍👧')).toEqual([{ text: '👨‍👩‍👧', symbol: true }]);
  });
});
