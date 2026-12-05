import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Icon } from '../components/Icon';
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
  const [feedback, setFeedback] = useState('');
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
    setFeedback('');
    try {
      if (isNative) {
        await activateBundledWapp(pending.manifest.id, permissions);
      } else {
        const pkg = await downloadCatalogWapp(pending, controller.signal);
        if (controller.signal.aborted) return;
        await installMiniAppPackage(pkg.manifest, pkg.files, permissions, 'catalog');
      }
      playSound('eventSaved');
      setFeedback(t('wappsStore.installSuccess'));
    } catch {
      if (!controller.signal.aborted) setFeedback(t('settings.miniApps.installFailed'));
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        setPending(null);
      }
    }
  };

  const pick = (id?: string) => {
    setSelectedId(id);
    setFeedback('');
  };

  return (
    <section className="wapps-store" aria-label={t('wappsStore.title')}>
      {externalPage && (
        <header className="wapps-store-header">
          <a className="wapps-store-home" href={new URL('./', document.baseURI).href}>
            <img alt="" src={new URL('icon.svg', document.baseURI).href} width="30" height="30" /> HomeWally
          </a>
          <a href={root.href}>{t('wappsStore.title')}</a>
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
            className="btn"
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
          />
        ) : (
          <>
            <div className="wapps-store-intro">
              <div>
                <h1>{t('wappsStore.title')}</h1>
                <p>{t(isNative ? 'wappsStore.nativeIntro' : 'wappsStore.intro')}</p>
              </div>
              {!externalPage && (
                <button className="btn" type="button" onClick={() => setScannerOpen(true)}>
                  <Icon name="wappQr" /> {t('wappsStore.scan')}
                </button>
              )}
            </div>
            <label className="wapps-store-search">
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
              <button type="button" className="chip" aria-pressed={category === ''} onClick={() => setCategory('')}>
                {t('common.all')}
              </button>
              {WAPP_CATEGORIES.filter((key) => catalog.entries.some((item) => item.category === key)).map((key) => (
                <button type="button" className="chip" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}>
                  {t(`wappsStore.categories.${key}`)}
                </button>
              ))}
            </div>
            {(selectedId || filtered.length === 0) && (
              <div className="wapps-store-empty">
                <span aria-hidden className="wapps-store-orb">
                  <Icon name="wappStore" />
                </span>
                <strong>{t(selectedId ? 'wappsStore.missing' : 'wappsStore.empty')}</strong>
                {(query || category) && (
                  <button
                    type="button"
                    className="btn"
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
              {filtered.map((entry) => (
                <article className="wapps-store-card" key={entry.manifest.id}>
                  <img alt="" loading="lazy" src={wappStoreUrl(entry.preview).href} />
                  <div>
                    <small>{t(`wappsStore.categories.${entry.category}`)}</small>
                    <h2>{pickLocalized(entry.manifest.name, entry.manifest.id)}</h2>
                    <p>{pickLocalized(entry.manifest.description)}</p>
                    <div className="wapps-store-card-actions">
                      <span className="muted">{entry.manifest.author}</span>
                      {externalPage ? (
                        <a className="btn" href={new URL(`${entry.manifest.id}/`, root).href}>
                          {t('wappsStore.details')}
                        </a>
                      ) : (
                        <button className="btn" type="button" onClick={() => pick(entry.manifest.id)}>
                          {t('wappsStore.details')}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        ))}
      {feedback && (
        <p className="wapps-store-feedback" role="status">
          {feedback}
        </p>
      )}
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

function WappDetail({
  entry,
  root,
  page,
  back,
  installedVersion,
  canInstall,
  onInstall,
}: {
  entry: CatalogWapp;
  root: URL;
  page: boolean;
  back: () => void;
  installedVersion?: string;
  canInstall: boolean;
  onInstall: () => void;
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
        <a className="btn" href={root.href}>
          {t('common.back')}
        </a>
      ) : (
        <button className="btn" type="button" onClick={back}>
          {t('common.back')}
        </button>
      )}
      <img className="wapps-store-cover" src={wappStoreUrl(entry.preview).href} alt="" />
      <div className="wapps-store-detail-heading">
        <span className="wapps-store-orb" aria-hidden>
          {manifest.icon}
        </span>
        <div>
          <small>{t(`wappsStore.categories.${entry.category}`)}</small>
          <h1>{name}</h1>
        </div>
      </div>
      <div className="wapps-store-detail-columns">
        <div>
          <p>{pickLocalized(manifest.description, '', lang)}</p>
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
          <div className="wapps-store-detail-actions">
            <button className="btn primary" type="button" disabled={!canInstall} onClick={onInstall}>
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
              <a className="btn" download href={wappStoreUrl(entry.file).href}>
                {t('wappsStore.download')}
              </a>
            )}
          </div>
          {installedVersion && <p className="muted">{t('wappsStore.installedVersion', { version: installedVersion })}</p>}
          {!canInstall && <p className="muted">{t('wappsStore.wrongSource')}</p>}
        </div>
        <figure className="wapps-store-qr">
          <img alt={t('wappsStore.qr', { name })} src={qr} width="150" height="150" />
          <figcaption>{t('wappsStore.qrHint')}</figcaption>
        </figure>
      </div>
    </article>
  );
}
