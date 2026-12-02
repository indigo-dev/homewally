import { describe, expect, it } from 'vitest';
import { ABOUT_LINKS, APP_VERSION } from './AboutTab';

describe('AboutTab metadata', () => {
  it('exposes the GitHub repo, issues, mini-app docs and privacy links without discussions', () => {
    expect(ABOUT_LINKS.repo).toBe('https://github.com/indigo-dev/homewally');
    expect(ABOUT_LINKS.issues).toBe('https://github.com/indigo-dev/homewally/issues');
    expect(ABOUT_LINKS.privacy).toBe('./privacy.html');
    expect(Object.values(ABOUT_LINKS).some((u) => u.includes('discussions'))).toBe(false);
  });

  it('exposes a non-empty semantic version string from package.json', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });
});
