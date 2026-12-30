import { expect, it, vi } from 'vitest';
import { onCleaningViewRequest, requestCleaningView } from './cleaningNav';

it('opens the asked view for the asked person, before and after the Wapp is there', () => {
  const open = vi.fn();
  requestCleaningView('work', 'lena');
  const off = onCleaningViewRequest(open);
  requestCleaningView('todo');
  off();
  expect(open.mock.calls).toEqual([
    ['work', 'lena'],
    ['todo', undefined],
  ]);
});
