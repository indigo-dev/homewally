import { describe, expect, it } from 'vitest';
import { pickListDensity, planFullscreenLayout } from './layout';

describe('shopping dynamic density layout', () => {
  it('stays normal when empty or dimensions are not measured yet', () => {
    expect(pickListDensity([], 460, 620)).toBe('normal');
    expect(pickListDensity([2, 2, 2], 0, 0)).toBe('normal');
  });

  it('scales down dynamically only when categories come very close to the bottom edge', () => {
    // 2 small categories easily fit at normal size
    expect(pickListDensity([2, 2], 460, 620)).toBe('normal');
    // 3 categories (1 row each = 468px) in a 480px viewport still stay normal instead of shrinking early
    expect(pickListDensity([2, 2, 2], 460, 480)).toBe('normal');
    // 7 categories with 1 item each exceed the viewport at normal size, so density steps down
    const sevenSmallGroups = [1, 1, 1, 1, 1, 1, 1];
    expect(pickListDensity(sevenSmallGroups, 460, 560)).not.toBe('normal');
    // 10 packed categories with multiple items step down to compact/xcompact
    const crowded = [4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
    expect(pickListDensity(crowded, 420, 520)).toBe('xcompact');
  });

  it('plans balanced fullscreen columns and picks tighter density only when needed', () => {
    const small = [{ rows: 2 }, { rows: 3 }];
    const pSmall = planFullscreenLayout(small, (g) => g.rows, 1000, 720);
    expect(pSmall.density).toBe('normal');
    expect(pSmall.cols).toHaveLength(2);

    const large = Array.from({ length: 10 }, () => ({ rows: 6 }));
    const pLarge = planFullscreenLayout(large, (g) => g.rows, 980, 620);
    expect(pLarge.density).not.toBe('normal');
    expect(pLarge.cols.length).toBeGreaterThanOrEqual(3);
    // All groups are preserved across columns
    const flatCount = pLarge.cols.reduce((sum, col) => sum + col.length, 0);
    expect(flatCount).toBe(10);
  });
});
