import { describe, expect, it } from 'vitest';
import { inSavedOrder } from './featureOrder';

const cats = ['produce', 'bakery', 'drinks', 'school'].map((id) => ({ id }));
const sorted = (order: string[]) => inSavedOrder(cats, order).map((c) => c.id);

describe('inSavedOrder', () => {
  it('leaves everything as it is without an own order', () => {
    expect(sorted([])).toEqual(['produce', 'bakery', 'drinks', 'school']);
  });

  it('follows the own order, ignores what is gone and puts new entries behind', () => {
    expect(sorted(['drinks', 'gone', 'bakery', 'produce'])).toEqual(['drinks', 'bakery', 'produce', 'school']);
  });
});
