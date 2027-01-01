import { useEffect, useRef, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import type { DemoMessage } from '../lib/demoEmbed';
import type { CatalogModule } from './builtInCatalog';
import { wappStoreUrl, wappTryUrl } from './catalog';
import type { StoreEntry } from './entries';

const PATIENCE = 20_000;

/** The real Wapp with the sample family, in a page of its own that forgets everything when it closes. */
export function TryWapp({
  entry,
  module,
  onKeep,
  onBack,
}: {
  entry: StoreEntry;
  module: CatalogModule;
  onKeep: () => void;
  onBack: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [src] = useState(() => wappTryUrl(module, document.documentElement.dataset.mode ?? 'light').href);

  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => setState((now) => (now === 'loading' ? 'failed' : now)), PATIENCE);
    const listen = (event: MessageEvent<DemoMessage>) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data === 'hw-demo-ready') setState('ready');
      // keeps the wall display awake while somebody plays in the frame
      else if (event.data === 'hw-demo-active') window.dispatchEvent(new Event('pointerdown'));
    };
    window.addEventListener('message', listen);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', listen);
    };
  }, []);

  return (
    <section className="ws-try" aria-label={t('wappsStore.tryTitle', { name: entry.name })}>
      <div className="ws-try-stage" data-state={state}>
        {state !== 'failed' && <iframe ref={frame} title={entry.name} src={src} />}
        {state !== 'ready' && (
          <div className="ws-try-wait" role="status">
            <img src={wappStoreUrl(entry.preview).href} alt="" />
            <p>{t(state === 'failed' ? 'wappsStore.tryFailed' : 'wappsStore.tryLoading')}</p>
          </div>
        )}
      </div>
      <footer className="ws-try-bar">
        <button ref={back} type="button" className="wapp-action" onClick={onBack}>
          <GlyphIcon glyph="‹" name="back" />
          {t('common.back')}
        </button>
        <p>{t('wappsStore.tryNotice')}</p>
        <button type="button" className="wapp-action wapp-action--accent" onClick={onKeep}>
          <GlyphIcon glyph="✓" name="wappCheck" />
          {t('wappsStore.keep')}
        </button>
      </footer>
    </section>
  );
}
