import { dropUnboundJournals } from './lib/familyJournals';
import { usePilot, pilot, pilotEnabled } from './lib/familyPilot';
import { demoEmbed, demoWapp, publicDemo } from './lib/publicDemo';
import { markOnboardingDone } from './lib/onboarding';
import { OverlayToast } from './components/OverlayToast';
import { StrictMode, useEffect, useState, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './store';
import { ErrorBoundary } from './components/ErrorBoundary';
import { configStore } from './lib/config';
import { removeBootScreen } from './lib/boot';
import { resolveLanguage, setLanguage, t, useLanguage } from './i18n';
import { lazyNamed } from './lib/lazy';
import { storage } from './lib/persisted';
import { capabilities, platform } from './native/platform';
import { shouldRecoverDashboard } from './native/launcher';
import './styles.css';
import './arriving.css';
// self-hosted fonts for the Flow and Aurora styles (only downloaded when a style uses them)
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '@fontsource-variable/sora/wght.css';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
// Workflow, Diagramm, Minimal, Robot and Digital (Doto dot-matrix, SIL OFL-1.1; its numerals: Bitcount Single in themes.css) styles
import '@fontsource-variable/open-sans/wght.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter-tight/wght.css';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import '@fontsource-variable/doto/full.css';
import './themes.css';
// HomeWally, the app's own design (default style)
import './wally.css';

// set the style before the first paint (App.tsx keeps it in sync afterwards)
document.documentElement.setAttribute('data-style', configStore.get().settings.style);
const storePage = platform !== 'web' ? null : document.querySelector<HTMLMetaElement>('meta[name="homewally-wapps-store"]');
const PublicWapps = lazyNamed<'WappsStore', { page: string }>(() => import('./wapps/WappsStore'), 'WappsStore');
if (storePage) {
  const { language, theme } = configStore.get().settings;
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const applyMode = () =>
    document.documentElement.setAttribute('data-mode', theme === 'dark' || (theme === 'auto' && dark.matches) ? 'dark' : 'light');
  applyMode();
  if (theme === 'auto') dark.addEventListener('change', applyMode);
  setLanguage(resolveLanguage(language));
  document.title = `${t('wappsStore.title')} · HomeWally`;
  removeBootScreen();
}

function DemoBar() {
  useLanguage();
  return (
    <aside className="demo-bar" aria-label={t('demoSession.title')}>
      <strong>{t('demoSession.title')}</strong>
      <span>{t('demoSession.notice')}</span>
      <button type="button" onClick={() => location.reload()}>
        {t('demoSession.reset')}
      </button>
      <a href="./">{t('demoSession.exit')}</a>
    </aside>
  );
}

function mount() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary label={t('app.wholeApp')} onError={removeBootScreen}>
        {storePage ? (
          <main className="wapps-page">
            <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
              <PublicWapps page={storePage.content} />
            </Suspense>
          </main>
        ) : (
          <StoreProvider>
            {publicDemo && !demoEmbed && <DemoBar />}
            <App />
            {pilotEnabled && <PilotNotice />}
          </StoreProvider>
        )}
      </ErrorBoundary>
    </StrictMode>,
  );
}

if (publicDemo) {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });
  void import('./lib/demoData')
    .then(async ({ loadDemo }) => {
      markOnboardingDone();
      loadDemo();
      if (demoWapp) {
        const { setBuiltInWappInstalled } = await import('./wapps/lifecycle');
        setBuiltInWappInstalled(demoWapp, true);
      }
      document.title = 'HomeWally · ' + t('demoSession.title');
      if (demoEmbed) {
        const { startDemoEmbed } = await import('./lib/demoEmbed');
        startDemoEmbed();
      }
      mount();
    })
    .catch(() => {
      removeBootScreen();
      const root = document.getElementById('root')!;
      root.textContent = t('demoSession.failed');
    });
} else if (capabilities.appLauncher) {
  void shouldRecoverDashboard().then((recover) => {
    if (recover) storage.remove('fc.module');
    mount();
  });
} else {
  mount();
}

// the Android app has all files on the device already: no service worker (it would only cache twice)
if (!publicDemo && import.meta.env.PROD && platform === 'web' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

if (pilotEnabled) {
  const keys = storage.keys();
  if (keys.includes('fc.family.pilot.binding') || keys.includes('fc.family.pilot.restored')) void pilot('boot');
}
void dropUnboundJournals();

function PilotNotice() {
  const { active, status, error, blocked } = usePilot();
  const notice = blocked ? 'blocked' : active && error ? 'error' : active && status === 'conflict' ? 'conflict' : null;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const show = setTimeout(() => setVisible(true), 0);
    const hide = setTimeout(() => setVisible(false), 6000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [notice]);
  return visible && notice ? (
    <OverlayToast tone="warn" onClose={() => setVisible(false)}>
      {t(`familyPilot.${notice}`)}
    </OverlayToast>
  ) : null;
}
