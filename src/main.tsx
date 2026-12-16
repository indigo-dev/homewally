import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './store';
import { ErrorBoundary } from './components/ErrorBoundary';
import { configStore } from './lib/config';
import { resolveLanguage, setLanguage, t } from './i18n';
import { lazyNamed } from './lib/lazy';
import { storage } from './lib/persisted';
import { capabilities, platform } from './native/platform';
import { shouldRecoverDashboard } from './native/launcher';
import './styles.css';
// self-hosted fonts for the Flow and Aurora styles (only downloaded when a style uses them)
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '@fontsource-variable/sora/wght.css';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
// Workflow, Diagramm, Minimal and Robot styles
import '@fontsource-variable/open-sans/wght.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter-tight/wght.css';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import './themes.css';
// HomeWally, the app's own design (default style)
import './wally.css';

// set the style before the first paint (App.tsx keeps it in sync afterwards)
document.documentElement.setAttribute('data-style', configStore.get().settings.style);
const storePage = platform !== 'web' ? null : document.querySelector<HTMLMetaElement>('meta[name="homewally-wapps-store"]');
const PublicWapps = lazyNamed(() => import('./wapps/WappsStore'), 'WappsStore');
if (storePage) {
  const { language, theme } = configStore.get().settings;
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const applyMode = () =>
    document.documentElement.setAttribute('data-mode', theme === 'dark' || (theme === 'auto' && dark.matches) ? 'dark' : 'light');
  applyMode();
  if (theme === 'auto') dark.addEventListener('change', applyMode);
  setLanguage(resolveLanguage(language));
  document.title = `${t('wappsStore.title')} · HomeWally`;
  document.getElementById('hw-boot')?.remove();
}

function mount() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary label={t('app.wholeApp')}>
        {storePage ? (
          <main className="wapps-page">
            <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
              <PublicWapps page={storePage.content} />
            </Suspense>
          </main>
        ) : (
          <StoreProvider>
            <App />
          </StoreProvider>
        )}
      </ErrorBoundary>
    </StrictMode>,
  );
}

if (capabilities.appLauncher) {
  void shouldRecoverDashboard().then((recover) => {
    if (recover) storage.remove('fc.module');
    mount();
  });
} else {
  mount();
}

// the Android app has all files on the device already: no service worker (it would only cache twice)
if (import.meta.env.PROD && platform === 'web' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
