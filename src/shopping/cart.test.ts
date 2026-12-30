import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cartNow, putInCart, takeOutOfCart, TRIP_MS } from './cart';

const entry = (itemId: string) => ({ itemId, qty: 1, addedAt: 1 });
const ids = () => cartNow().map((c) => c.entry.itemId);

describe('shopping cart of the current trip', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it('collects what was checked off and gives single items back', () => {
    const milk = entry('milk');
    putInCart(1, milk);
    putInCart(1, entry('bread'));
    putInCart(1, entry('milk'));
    takeOutOfCart(milk);
    takeOutOfCart(milk);
    expect(ids()).toEqual(['bread', 'milk']);
  });

  it('never mixes two lists', () => {
    putInCart(1, entry('milk'));
    putInCart(2, entry('bread'));
    expect(ids()).toEqual(['bread']);
  });

  it('is empty again after the trip, counted from the last item', () => {
    putInCart(1, entry('milk'));
    vi.advanceTimersByTime(TRIP_MS - 1);
    putInCart(1, entry('bread'));
    vi.advanceTimersByTime(TRIP_MS - 1);
    expect(ids()).toEqual(['milk', 'bread']);
    vi.advanceTimersByTime(1);
    expect(ids()).toEqual([]);
  });
});
