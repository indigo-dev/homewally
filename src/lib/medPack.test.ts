import { describe, expect, it } from 'vitest';
import { blisterOf, packFormOf, sinceParts, stockReach, bottlesOf, doseAmountOf } from './medPack';
import { dayKey } from './dates';
import type { MedLog, Medication } from './meds';

const today = new Date(2026, 11, 30, 18, 0);
const med = (over: Partial<Medication> = {}): Medication => ({
  id: 'm',
  name: 'Magnesium',
  dosage: '300 mg',
  active: true,
  createdAt: 1,
  schedule: { kind: 'daily', slots: ['evening'] },
  stock: { remaining: 6, perDose: 1, lowThreshold: 7 },
  ...over,
});
const log = (slot: MedLog['slot']): MedLog => ({ id: slot, medId: 'm', date: '2026-12-30', slot, takenAt: 1 });
const until = (m: Medication, logs: MedLog[] = []) => {
  const reach = stockReach(m, logs, today);
  return reach?.kind === 'until' ? dayKey(reach.date) : (reach?.kind ?? null);
};
const stock = (remaining: number, perDose = 1) => ({ remaining, perDose, lowThreshold: 2 });

describe('blister', () => {
  it('shows the opened strip with its used cells first', () => {
    const { cells, next, spare } = blisterOf(26, 1);
    expect(cells).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
    expect(next).toEqual([4]);
    expect(spare).toBe(2);
    expect(blisterOf(20, 1)).toMatchObject({ next: [0], spare: 1 });
    expect(blisterOf(0, 1).cells).toEqual([]);
  });

  it('knows divided tablets and doses of several', () => {
    expect(blisterOf(5, 0.5).next).toEqual([5]);
    expect(blisterOf(4.5, 0.5)).toMatchObject({ cells: [0, 0, 0, 0, 0, 0.5, 1, 1, 1, 1], next: [5] });
    expect(blisterOf(6, 2).next).toEqual([4, 5]);
    const across = blisterOf(11, 2);
    expect(across.cells.filter(Boolean)).toHaveLength(11);
    expect(across.next).toHaveLength(2);
    expect(across.spare).toBe(0);
  });

  it('picks the pack from what the medicine is', () => {
    expect(packFormOf(med())).toBe('blister');
    expect(packFormOf(med({ icon: 'syrup' }))).toBe('bottle');
    expect(packFormOf(med({ icon: 'ointment' }))).toBe('object');
    expect(packFormOf(med({ stock: stock(200, 20) }))).toBe('object');
  });
});

describe('how long the stock lasts', () => {
  it('names the same day before and after today’s dose', () => {
    expect(until(med())).toBe('2027-01-04');
    expect(until(med({ stock: stock(5) }), [log('evening')])).toBe('2027-01-04');
  });

  it('counts only fully covered days, and only planned weekdays', () => {
    expect(until(med({ schedule: { kind: 'daily', slots: ['morning', 'evening'] }, stock: stock(5) }))).toBe('2026-12-31');
    // Wednesdays only
    expect(until(med({ schedule: { kind: 'daily', slots: ['evening'], days: [3] }, stock: stock(2) }))).toBe('2027-01-06');
  });

  it('says when it is empty, too little, or enough for the course', () => {
    expect(until(med({ stock: stock(0) }))).toBe('empty');
    expect(until(med({ stock: stock(1, 2) }))).toBe('short');
    expect(until(med({ schedule: { kind: 'daily', slots: ['evening'], endDate: '2027-01-02' } }))).toBe('course');
  });

  it('stays silent without a plan, without stock and far in the future', () => {
    expect(until(med({ stock: undefined }))).toBeNull();
    expect(until(med({ schedule: { kind: 'prn', slots: [] } }))).toBeNull();
    expect(until(med({ stock: stock(500) }))).toBeNull();
  });
});

it('tells the time since the last dose', () => {
  const at = (min: number) => sinceParts(0, min * 60_000);
  expect(at(0.5)).toEqual({ days: 0, hours: 0, minutes: 0 });
  expect(at(190)).toEqual({ days: 0, hours: 3, minutes: 10 });
  expect(at(27 * 60)).toMatchObject({ days: 0, hours: 27 });
  expect(at(49 * 60)).toMatchObject({ days: 2 });
  expect(sinceParts(1000, 0).minutes).toBe(0);
});

describe('bottles', () => {
  const stock = (remaining: number) => ({ unit: 'ml' as const, packSize: 100, remaining, perDose: 5, lowThreshold: 15 });

  it('splits the amount into full bottles and the opened one', () => {
    expect(bottlesOf(stock(260))).toEqual({ full: 2, rest: 60, level: 0.6, spare: 2 });
    expect(bottlesOf(stock(200))).toEqual({ full: 2, rest: 0, level: 1, spare: 1 });
    expect(bottlesOf(stock(0))).toEqual({ full: 0, rest: 0, level: 0, spare: 0 });
    expect(bottlesOf({ remaining: 20, perDose: 1, lowThreshold: 7 })).toBeNull();
  });

  it('reads the dose only when it says what leaves the pack', () => {
    expect(doseAmountOf('5 ml', 'ml')).toBe(5);
    expect(doseAmountOf('2,5ml abends', 'ml')).toBe(2.5);
    expect(doseAmountOf('20 Tropfen', 'drops')).toBe(20);
    expect(doseAmountOf('1 Hub', 'puffs')).toBe(1);
    expect(doseAmountOf('½ Tablette', undefined)).toBe(0.5);
    expect(doseAmountOf('100 mg', undefined)).toBeUndefined();
    expect(doseAmountOf('100 mg', 'ml')).toBeUndefined();
    expect(doseAmountOf('', 'ml')).toBeUndefined();
  });
});
