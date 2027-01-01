import { describe, expect, it } from 'vitest';
import { openRowOffset, rowAt, rowTop } from './tapeShape';

const shape = { base: 50, openIdx: 3, openH: 300 };

describe('tapeShape', () => {
  it('finds every row again, before, inside and after the open one', () => {
    for (let i = 0; i < 8; i++) {
      expect(rowAt(shape, rowTop(shape, i))).toBe(i);
      expect(rowAt(shape, rowTop(shape, i) + 49)).toBe(i);
    }
    expect(rowAt(shape, 449)).toBe(3);
    expect(rowAt(shape, 450)).toBe(4);
  });
  it('works without an open row', () => {
    expect(rowAt({ ...shape, openIdx: -1 }, 175)).toBe(3);
    expect(rowAt({ ...shape, base: 0 }, 175)).toBe(0);
  });
  it('keeps the tapped week in place, one week above and below it, and all of it on screen', () => {
    expect(openRowOffset(100, shape, 500)).toBe(100);
    expect(openRowOffset(0, shape, 500)).toBe(50);
    expect(openRowOffset(450, shape, 500)).toBe(150);
    expect(openRowOffset(80, shape, 280)).toBe(0);
  });
});
