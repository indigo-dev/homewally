import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './store';
import { ErrorBoundary } from './components/ErrorBoundary';
import { t } from './i18n';
import { configStore } from './lib/config';
import { storage } from './lib/persisted';
import { capabilities } from './native/platform';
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

function mount() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary label={t('app.wholeApp')}>
        <StoreProvider>
          <App />
        </StoreProvider>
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
