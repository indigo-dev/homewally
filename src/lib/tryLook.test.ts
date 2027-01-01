import { expect, it } from 'vitest';
import { configStore } from './config';
import { householdLook } from './demoEmbed';
import { getTryLook, setTryLook, withTryLook } from './tryLook';

it('wears a design without saving it', () => {
  const before = configStore.get();
  setTryLook({ style: 'aurora', theme: 'dark' });
  expect(withTryLook(before.settings, getTryLook())).toMatchObject({ style: 'aurora', theme: 'dark', language: before.settings.language });
  expect(configStore.get()).toBe(before);
  setTryLook(null);
  expect(withTryLook(before.settings, getTryLook())).toBe(before.settings);
});

it('takes only the looks of the household into the sample family', () => {
  const raw = JSON.stringify({
    members: [{ name: 'Mia' }],
    settings: { style: 'robot', language: 'de', proxyKey: 'secret', theme: 'auto' },
  });
  expect(householdLook(raw)).toEqual({ style: 'robot', language: 'de' });
  for (const broken of [null, '', '{', '[]', '{"settings":3}']) expect(householdLook(broken)).toEqual({});
});
