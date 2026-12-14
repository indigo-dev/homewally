import { describe, expect, it } from 'vitest';
import { ABOUT_LINKS, APP_VERSION } from './AboutTab';

describe('AboutTab metadata', () => {
  it('offers email support and the offline privacy policy without private repository links', () => {
    expect(ABOUT_LINKS).toEqual({ support: 'mailto:dj.lenz@gmail.com', privacy: './privacy.html' });
  });

  it('exposes a non-empty semantic version string from package.json', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });
});
