import { it, expect } from 'vitest';
import { demoPage } from './wapps-catalog.mjs';
it('isolates the demo page and uses shared app assets without an install manifest', () => {
  const html = demoPage('<html><head><link rel="manifest" href="./manifest.webmanifest" /></head></html>', '../');
  expect(html).toContain('<base href="../">');
  expect(html).toContain('homewally-demo');
  expect(html).toContain("connect-src 'self'");
  expect(html).not.toContain('manifest.webmanifest');
});
