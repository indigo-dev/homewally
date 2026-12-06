import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { GlyphIcon } from '../components/Icon';
import { locale, t, useLanguage } from '../i18n';
import { lazyNamed } from '../lib/lazy';
import { playSound } from '../lib/sounds';
import { pickLocalized, type MiniAppPermission } from '../modules/manifest';
import { activateBundledWapp, canInstallWebWapp, installMiniAppPackage, useMiniApps } from '../modules/miniAppsStore';
import { isNative } from '../native/launcher';
import {
  bundledCatalog,
  downloadCatalogWapp,
  fetchWappsCatalog,
  WAPP_CATEGORIES,
  wappFromStoreLink,
  wappStoreUrl,
  type CatalogWapp,
  type WappCategory,
} from './catalog';
import { WappInstallDialog } from './WappInstallDialog';
import './wapps-store.css';

const Scanner = lazyNamed(() => import('./WappScanner'), 'WappScanner');
const PUBLISHED_STORE = 'https://indigo-dev.github.io/homewally/wapps/';

type CatalogState = { status: 'loading' | 'error' } | { status: 'ready'; entries: CatalogWapp[] };

export function WappsStore({ page }: { page?: string }) {
  const lang = useLanguage();
  const { installed } = useMiniApps();
  const [catalog, setCatalog] = useState<CatalogState>(() =>
    isNative ? { status: 'ready', entries: bundledCatalog } : { status: 'loading' },
  );
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<WappCategory | ''>('');
  const [selectedId, setSelectedId] = useState(page || undefined);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [pending, setPending] = useState<CatalogWapp | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<'success' | 'error'>();
  const installController = useRef<AbortController | null>(null);
  const root = isNative ? new URL(PUBLISHED_STORE) : wappStoreUrl();
  const externalPage = page !== undefined;

  useEffect(() => {
    if (isNative) return;
    const controller = new AbortController();
    void fetchWappsCatalog(controller.signal).then(
      (entries) => {
        if (!controller.signal.aborted) setCatalog({ status: 'ready', entries });
      },
      () => {
        if (!controller.signal.aborted) setCatalog({ status: 'error' });
      },
    );
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => () => installController.current?.abort(), []);

  const filtered = useMemo(() => {
    if (catalog.status !== 'ready') return [];
    const needle = query.trim().toLocaleLowerCase(locale());
    return catalog.entries.filter(
      ({ manifest, category: key }) =>
        (!category || category === key) &&
        [pickLocalized(manifest.name, manifest.id, lang), pickLocalized(manifest.description, '', lang), manifest.author].some((value) =>
          value?.toLocaleLowerCase(locale()).includes(needle),
        ),
    );
  }, [catalog, category, lang, query]);
  const detail = catalog.status === 'ready' && catalog.entries.find(({ manifest }) => manifest.id === selectedId);
  const existing = detail ? installed.find(({ manifest }) => manifest.id === detail.manifest.id) : undefined;
  const installExisting = pending ? installed.find(({ manifest }) => manifest.id === pending.manifest.id) : undefined;

  const install = async (permissions: MiniAppPermission[]) => {
    if (!pending || busy) return;
    const controller = new AbortController();
    installController.current = controller;
    setBusy(true);
    setFeedback(undefined);
    try {
      if (isNative) {
        await activateBundledWapp(pending.manifest.id, permissions);
      } else {
        const pkg = await downloadCatalogWapp(pending, controller.signal);
        if (controller.signal.aborted) return;
        await installMiniAppPackage(pkg.manifest, pkg.files, permissions, 'catalog');
      }
      playSound('eventSaved');
      setFeedback('success');
    } catch {
      if (!controller.signal.aborted) setFeedback('error');
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        setPending(null);
      }
    }
  };

  const pick = (id?: string) => {
    setSelectedId(id);
    setFeedback(undefined);
  };

  return (
    <section className="wapps-store" aria-label={t('wappsStore.title')}>
      {externalPage && (
        <header className="wapps-store-header">
          <a className="wapps-store-home" href={new URL('./', document.baseURI).href}>
            <img alt="" src={new URL('icon.svg', document.baseURI).href} width="30" height="30" /> HomeWally
          </a>
          <a className="wapps-store-header-link" href={root.href} aria-current={page === '' ? 'page' : undefined}>
            <GlyphIcon glyph="🛍️" name="wappStore" /> {t('wappsStore.title')}
          </a>
        </header>
      )}
      {catalog.status === 'loading' && (
        <p className="wapps-store-empty" role="status">
          {t('common.loading')}
        </p>
      )}
      {catalog.status === 'error' && (
        <div className="wapps-store-empty">
          <p role="status">{t('wappsStore.unavailable')}</p>
          <button
            className="wapp-action"
            type="button"
            onClick={() => {
              setCatalog({ status: 'loading' });
              setAttempt((count) => count + 1);
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      )}
      {catalog.status === 'ready' &&
        (detail ? (
          <WappDetail
            key={detail.manifest.id}
            entry={detail}
            root={root}
            page={externalPage}
            back={() => pick()}
            installedVersion={existing?.manifest.version}
            canInstall={isNative || canInstallWebWapp(existing, detail.manifest, 'catalog')}
            onInstall={() => setPending(detail)}
            feedback={feedback}
          />
        ) : (
          <>
            <div className="wapps-store-intro">
              <span className="wapps-store-orb" aria-hidden>
                <GlyphIcon glyph="🛍️" name="wappStore" />
              </span>
              <div className="wapps-store-intro-text">
                <h1>{t('wappsStore.title')}</h1>
                <p>{t(isNative ? 'wappsStore.nativeIntro' : 'wappsStore.intro')}</p>
              </div>
              {!externalPage && (
                <button className="wapp-action wapp-action--accent" type="button" onClick={() => setScannerOpen(true)}>
                  <GlyphIcon glyph="▦" name="wappQr" /> {t('wappsStore.scan')}
                </button>
              )}
            </div>
            <div className="wapps-store-tools">
              <label className="wapps-store-search">
                <GlyphIcon glyph="⌕" name="wappSearch" />
                <span className="visually-hidden">{t('wappsStore.search')}</span>
                <input
                  className="wapp-store-input"
                  type="search"
                  placeholder={t('wappsStore.search')}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <div className="wapps-store-filters" role="group" aria-label={t('wappsStore.category')}>
                <button type="button" className="wapp-filter" aria-pressed={category === ''} onClick={() => setCategory('')}>
                  {t('common.all')}
                </button>
                {WAPP_CATEGORIES.filter((key) => catalog.entries.some((item) => item.category === key)).map((key) => (
                  <button type="button" className="wapp-filter" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}>
                    {t(`wappsStore.categories.${key}`)}
                  </button>
                ))}
              </div>
            </div>
            {(selectedId || filtered.length === 0) && (
              <div className="wapps-store-empty">
                <span aria-hidden className="wapps-store-orb">
                  <GlyphIcon glyph="🛍️" name="wappStore" />
                </span>
                <strong>{t(selectedId ? 'wappsStore.missing' : 'wappsStore.empty')}</strong>
                {(query || category) && (
                  <button
                    type="button"
                    className="wapp-action"
                    onClick={() => {
                      setQuery('');
                      setCategory('');
                    }}
                  >
                    {t('common.reset')}
                  </button>
                )}
              </div>
            )}
            <div className="wapps-store-grid">
              {filtered.map((entry, index) => (
                <WappCard
                  key={entry.manifest.id}
                  entry={entry}
                  featured={index === 0 && (filtered.length === 1 || (entry.official && !query.trim() && !category))}
                  href={externalPage ? new URL(`${entry.manifest.id}/`, root).href : undefined}
                  onOpen={() => pick(entry.manifest.id)}
                />
              ))}
            </div>
          </>
        ))}
      {pending && (
        <WappInstallDialog
          manifest={pending.manifest}
          initialPermissions={installExisting?.grantedPermissions}
          action={t(isNative ? 'wappsStore.activate' : 'settings.miniApps.installButton')}
          busy={busy}
          onConfirm={(permissions) => void install(permissions)}
          onClose={() => {
            if (!busy) setPending(null);
          }}
        />
      )}
      {scannerOpen && (
        <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
          <Scanner
            onClose={() => setScannerOpen(false)}
            onCode={(value) => {
              const id = wappFromStoreLink(value, root);
              if (!id || catalog.status !== 'ready' || !catalog.entries.some(({ manifest }) => manifest.id === id)) return false;
              pick(id);
              setScannerOpen(false);
              return true;
            }}
          />
        </Suspense>
      )}
    </section>
  );
}

function WappCard({ entry, featured, href, onOpen }: { entry: CatalogWapp; featured: boolean; href?: string; onOpen: () => void }) {
  const { manifest } = entry;
  const name = pickLocalized(manifest.name, manifest.id);
  const action = (
    <>
      {t('wappsStore.details')} <GlyphIcon glyph="›" name="forward" />
    </>
  );
  return (
    <article className={`wapps-store-card${featured ? ' wapps-store-card--featured' : ''}`}>
      <div className="wapps-store-card-media">
        <img alt="" loading={featured ? 'eager' : 'lazy'} src={wappStoreUrl(entry.preview).href} />
      </div>
      <div className="wapps-store-card-body">
        <div className="wapps-store-detail-heading">
          <span className="wapps-store-app-icon" aria-hidden>
            {manifest.icon}
          </span>
          <div>
            <small>{t(`wappsStore.categories.${entry.category}`)}</small>
            <h2>{name}</h2>
          </div>
        </div>
        <p>{pickLocalized(manifest.description)}</p>
        <div className="wapps-store-card-actions">
          {href ? (
            <a className="wapp-action wapp-action--accent wapp-card-link" href={href}>
              {action}
            </a>
          ) : (
            <button className="wapp-action wapp-action--accent wapp-card-link" type="button" onClick={onOpen}>
              {action}
            </button>
          )}
          <span className="wapps-store-author">{manifest.author}</span>
        </div>
      </div>
    </article>
  );
}

function WappDetail({
  entry,
  root,
  page,
  back,
  installedVersion,
  canInstall,
  onInstall,
  feedback,
}: {
  entry: CatalogWapp;
  root: URL;
  page: boolean;
  back: () => void;
  installedVersion?: string;
  canInstall: boolean;
  onInstall: () => void;
  feedback?: 'success' | 'error';
}) {
  const lang = useLanguage();
  const { manifest } = entry;
  const link = new URL(`${manifest.id}/`, root).href;
  const qr = useMemo(() => {
    const image = qrcode(0, 'M');
    image.addData(link);
    image.make();
    return image.createDataURL(5, 20);
  }, [link]);
  const name = pickLocalized(manifest.name, manifest.id, lang);
  const size = new Intl.NumberFormat(locale(), { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 }).format(entry.bytes / 1000);
  return (
    <article className="wapps-store-detail">
      {page ? (
        <a className="wapp-action wapps-store-back" href={root.href}>
          <GlyphIcon glyph="‹" name="back" /> {t('common.back')}
        </a>
      ) : (
        <button className="wapp-action wapps-store-back" type="button" onClick={back}>
          <GlyphIcon glyph="‹" name="back" /> {t('common.back')}
        </button>
      )}
      <div className="wapps-store-detail-hero">
        <div className="wapps-store-detail-copy">
          <div className="wapps-store-detail-heading">
            <span className="wapps-store-app-icon" aria-hidden>
              {manifest.icon}
            </span>
            <div>
              <small>{t(`wappsStore.categories.${entry.category}`)}</small>
              <h1>{name}</h1>
            </div>
          </div>
          <p>{pickLocalized(manifest.description, '', lang)}</p>
          <div className="wapps-store-detail-actions">
            <button className="wapp-action wapp-action--accent" type="button" disabled={!canInstall} onClick={onInstall}>
              <GlyphIcon
                glyph={installedVersion === manifest.version ? '⚙' : '✓'}
                name={installedVersion === manifest.version ? 'settings' : 'wappCheck'}
              />
              {t(
                installedVersion === manifest.version
                  ? 'wappsStore.managePermissions'
                  : isNative
                    ? 'wappsStore.activate'
                    : installedVersion
                      ? 'settings.miniApps.updateButton'
                      : 'settings.miniApps.installButton',
              )}
            </button>
            {!isNative && (
              <a className="wapp-action" download href={wappStoreUrl(entry.file).href}>
                <GlyphIcon glyph="↓" name="wappDownload" /> {t('wappsStore.download')}
              </a>
            )}
          </div>
          {installedVersion && (
            <p className="wapps-store-installed">
              <GlyphIcon glyph="✓" name="wappCheck" /> {t('wappsStore.installedVersion', { version: installedVersion })}
            </p>
          )}
          {!canInstall && <p>{t('wappsStore.wrongSource')}</p>}
          {feedback && (
            <p className={`wapps-store-feedback wapps-store-feedback--${feedback}`} role="status">
              {feedback === 'success' && <GlyphIcon glyph="✓" name="wappCheck" />}
              {t(feedback === 'success' ? 'wappsStore.installSuccess' : 'settings.miniApps.installFailed')}
            </p>
          )}
        </div>
        <img className="wapps-store-cover" src={wappStoreUrl(entry.preview).href} alt="" />
      </div>
      <div className="wapps-store-detail-columns">
        <dl className="wapps-store-facts">
          <div>
            <dt>{t('wappsStore.author')}</dt>
            <dd>{manifest.author}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.version')}</dt>
            <dd>{manifest.version}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.size')}</dt>
            <dd>{size}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.source')}</dt>
            <dd>{t(entry.official ? 'wappsStore.official' : 'wappsStore.community')}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.platform')}</dt>
            <dd>{t(entry.bundled ? 'wappsStore.bundleAvailable' : 'wappsStore.webAvailable')}</dd>
          </div>
        </dl>
        <figure className="wapps-store-qr">
          <img alt={t('wappsStore.qr', { name })} src={qr} width="150" height="150" />
          <figcaption>
            <strong>{t('wappsStore.scan')}</strong>
            <span>{t('wappsStore.qrHint')}</span>
          </figcaption>
        </figure>
      </div>
    </article>
  );
}
