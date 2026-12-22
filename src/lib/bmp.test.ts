import { describe, expect, it } from 'vitest';
import { parseBmpXml } from './bmp';

describe('BMP (Bundeseinheitlicher Medikationsplan) XML parser', () => {
  it('parses KBV BMP v2.x medication entries with morning/noon/evening/night slots and PRN meds', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <MP v="025" U="12345" l="de-DE">
        <P g="Erika" f="Mustermann" b="19650412" />
        <S>
          <M p="01234567" a="Ramipril 5 mg" f="TAB" m="1" d="0" v="1" h="0" du="Stück" i="Vor dem Essen" r="Blutdruck">
            <W w="Ramipril" s="5 mg" />
          </M>
          <M a="Ibuprofen 400" f="TAB" t="Bei Schmerzen max. 3x täglich" r="Schmerzen">
            <W w="Ibuprofen" s="400 mg" />
          </M>
          <M f="SPR" m="1" h="1" du="Hub" r="Asthma">
            <W w="Budesonid" s="200 µg" />
          </M>
        </S>
      </MP>`;

    const { meds } = parseBmpXml(xml, 'm1');
    expect(meds).toHaveLength(3);
    expect(meds[0]).toMatchObject({
      name: 'Ramipril 5 mg',
      icon: 'tablet-round',
      memberId: 'm1',
      schedule: { kind: 'daily', slots: ['morning', 'evening'] },
    });
    expect(meds[0].dosage).toContain('5 mg');
    expect(meds[0].notes).toContain('Vor dem Essen');
    expect(meds[0].notes).toContain('Blutdruck');

    expect(meds[1]).toMatchObject({
      name: 'Ibuprofen 400',
      schedule: { kind: 'prn', slots: [] },
    });

    expect(meds[2]).toMatchObject({
      name: 'Budesonid',
      icon: 'spray',
      schedule: { kind: 'daily', slots: ['morning', 'night'] },
    });
  });

  it('separates varying doses from importable entries without losing the original amounts', () => {
    const { meds, review } = parseBmpXml('<MP><M a="A" m="1/2" d="0" v="1" du="ml"/><M a="B" m="1" v="1"/></MP>');
    expect(meds.map((m) => m.name)).toEqual(['B']);
    expect(review).toEqual([
      {
        name: 'A',
        doses: [
          { slot: 'morning', amount: '1/2 ml' },
          { slot: 'evening', amount: '1 ml' },
        ],
      },
    ]);
  });

  it('returns empty arrays for non-BMP XML', () => {
    expect(parseBmpXml('<html />')).toEqual({ meds: [], review: [] });
    expect(parseBmpXml('')).toEqual({ meds: [], review: [] });
  });
});
