import { describe, expect, it } from 'vitest';
import { clothShape, liftAt } from './useBlanket';

describe('blanket', () => {
  it('opens one cell fully and the neighbours only a little', () => {
    expect(liftAt(0, 168)).toBe(1);
    expect(liftAt(168, 168)).toBeGreaterThan(0);
    expect(liftAt(168, 168)).toBeLessThan(0.2);
    expect(liftAt(600, 168)).toBeLessThan(0.001);
  });

  it('is one piece of cloth across neighbouring cells', () => {
    const points = (shape: string) => shape.slice(8, -1).split(', ');
    const left = points(clothShape(0, 168, 100, 130, 0.8, 168));
    const right = points(clothShape(168, 168, 100, 130, 0.8, 168));
    const y = (point: string) => point.split(' ')[1];
    expect(y(left[12])).toBe(y(right[0]));
    expect(y(left[13])).toBe(y(right[25]));
  });
});
