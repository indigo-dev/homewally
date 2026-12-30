import { expect, it } from 'vitest';
import { CLOCK_FACES } from '../lib/frame';
import { nextFace, placeOf, readGesture } from './stageGesture';

it('goes round all clock faces in both directions', () => {
  let face = CLOCK_FACES[0].id;
  const seen = CLOCK_FACES.map(() => (face = nextFace(face, 1)));
  expect(new Set(seen).size).toBe(CLOCK_FACES.length);
  expect(face).toBe(CLOCK_FACES[0].id);
  expect(nextFace(CLOCK_FACES[0].id, -1)).toBe(CLOCK_FACES.at(-1)!.id);
  expect(nextFace('none', 1)).toBe(CLOCK_FACES[0].id);
});

it('tells a flick from a drag', () => {
  expect(readGesture(-60, 5, 120)).toBe(1);
  expect(readGesture(60, 5, 120)).toBe(-1);
  expect(readGesture(-200, 5, 700)).toBeNull();
  expect(readGesture(-40, 60, 120)).toBeNull();
});

it('puts the clock in the middle or back into the corner', () => {
  const stage = { left: 100, top: 100, width: 800, height: 500 };
  expect(placeOf({ left: 420, top: 300, width: 160, height: 80 }, stage)).toBe('center');
  expect(placeOf({ left: 120, top: 480, width: 160, height: 80 }, stage)).toBe('corner');
  expect(placeOf({ left: 720, top: 120, width: 160, height: 80 }, stage)).toBe('corner');
});
