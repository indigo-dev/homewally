import { expect, it } from 'vitest';
import type { PinboardNote } from '../lib/pinboard';
import { takeNewNotes } from './newNotes';

const note = (id: string, createdAt: number): PinboardNote => ({ id, text: id, memberIds: [], done: false, createdAt });

it('introduces every new note once, and never the ones that were there before', () => {
  const old = note('old', 100);
  const fresh = note('fresh', 300);
  expect(takeNewNotes([old], 200)).toEqual([]);
  expect(takeNewNotes([old, fresh], 200)).toEqual(['fresh']);
  expect(takeNewNotes([old, fresh], 200)).toEqual([]);
  // hidden by a filter at first: introduced when it becomes visible
  expect(takeNewNotes([old, fresh, note('later', 250)], 200)).toEqual(['later']);
});
