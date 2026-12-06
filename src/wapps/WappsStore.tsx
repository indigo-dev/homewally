import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import pkg from '../../package.json';
import { GlyphIcon } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { locale, t, useLanguage } from '../i18n';
import { playSound } from '../lib/sounds';
import type { MiniAppPermission } from '../modules/manifest';
import { installBundledWapp, updateBundledWappPermissions } from '../modules/miniAppsStore';
import { isMiniAppModuleId } from '../modules/registry';
import { isNative } from '../native/launcher';
import { publicWappUrl, WAPP_CATEGORIES, wappStoreUrl, type WappCategory } from './catalog';
import { filterWappEntries, INSTALL_STATES, type InstallFilter, readWappEntries, type StoreEntry, type WappModuleId } from './entries';
import { setBuiltInWappInstalled, useInstalledWapps } from './lifecycle';
import { WappInstallDialog } from './WappInstallDialog';
import { WappUninstallDialog } from './WappUninstallDialog';
import './wapps-store.css';

interface AppActions {
  installed: ReadonlySet<WappModuleId>;
  permissions: (id: string) => MiniAppPermission[] | undefined;
  open: (id: ModuleId) => void;
}

export function AppWappsStore({ onOpenModule }: { onOpenModule: (id: ModuleId) => void }) {
  const { installed, packages } = useInstalledWapps();
  return (
    <WappsStore
      app={{
        installed,
        permissions: (id) => packages.find(({ manifest, enabled }) => enabled && manifest.id === id)?.grantedPermissions,
        open: onOpenModule,
      }}
    />
  );
}

type Feedback = 'installSuccess' | 'installFailed' | 'uninstallSuccess' | 'permissionsSaved';

export function WappsStore({ page, app }: { page?: string; app?: AppActions }) {
  const lang = useLanguage();
  const entries = useMemo(() => readWappEntries(lang), [lang]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<WappCategory | ''>('');
  const [status, setStatus] = useState<InstallFilter>('all');
  const [selectedId, setSelectedId] = useState(page || undefined);
  const [pending, setPending] = useState<{ entry: StoreEntry; editPermissions: boolean } | null>(null);
  const [removing, setRemoving] = useState<StoreEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const viewRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);
  const root = wappStoreUrl();
  const externalPage = app === undefined;
  const installed = app?.installed;
  const activeFilters = Boolean(query.trim() || category);
  const filtered = useMemo(
    () => filterWappEntries(entries, query, category, installed, status),
    [entries, query, category, status, installed],
  );
  const detail = entries.find(({ id }) => id === selectedId);
  const detailInstalled = Boolean(detail && installed?.has(detail.module));

  useLayoutEffect(() => {
    const scroll = viewRef.current?.closest('.settings-body');
    if (scroll) scroll.scrollTop = selectedId ? 0 : listScroll.current;
  }, [selectedId]);

  const pick = (id?: string) => {
    if (id && !selectedId) listScroll.current = viewRef.current?.closest('.settings-body')?.scrollTop ?? 0;
    setSelectedId(id);
    setFeedback(undefined);
  };

  const savePackage = async (permissions: MiniAppPermission[]) => {
    if (!pending || busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      if (pending.editPermissions) updateBundledWappPermissions(pending.entry.id, permissions);
      else await installBundledWapp(pending.entry.id, permissions);
      playSound('eventSaved');
      setFeedback(pending.editPermissions ? 'permissionsSaved' : 'installSuccess');
    } catch {
      setFeedback('installFailed');
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <section className={`wapps-store${externalPage ? '' : ' wapps-store--settings'}`} ref={viewRef} aria-label={t('wappsStore.title')}>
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
      {detail ? (
        <WappDetail
          key={detail.id}
          entry={detail}
          backHref={externalPage ? root.href : undefined}
          onBack={() => pick()}
          available={Boolean(app && (!detail.androidOnly || isNative))}
          installed={detailInstalled}
          feedback={feedback}
          onAction={() => {
            if (!app) return;
            if (detailInstalled) app.open(detail.module);
            else if (detail.pack) setPending({ entry: detail, editPermissions: false });
            else {
              if (isMiniAppModuleId(detail.module)) return;
              setBuiltInWappInstalled(detail.module, true);
              playSound('eventSaved');
              setFeedback('installSuccess');
            }
          }}
          onPermissions={detail.pack && detailInstalled ? () => setPending({ entry: detail, editPermissions: true }) : undefined}
          onUninstall={detailInstalled ? () => setRemoving(detail) : undefined}
        />
      ) : (
        <>
          {externalPage && (
            <div className="wapps-store-intro">
              <span className="wapps-store-orb" aria-hidden>
                <GlyphIcon glyph="🛍️" name="wappStore" />
              </span>
              <div className="wapps-store-intro-text">
                <h1>{t('wappsStore.title')}</h1>
                <p>{t('wappsStore.previewIntro')}</p>
              </div>
            </div>
          )}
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
            {app && (
              <div role="group" className="wapp-status-filter" aria-label={t('wappsStore.installStatus')}>
                {INSTALL_STATES.map((item) => (
                  <button type="button" className="wapp-filter" key={item} aria-pressed={status === item} onClick={() => setStatus(item)}>
                    {t(item === 'all' ? 'common.all' : item === 'installed' ? 'wappsStore.installed' : 'wappsStore.notInstalled')}
                  </button>
                ))}
              </div>
            )}
            <div className="wapps-store-filters" role="group" aria-label={t('wappsStore.category')}>
              <button type="button" className="wapp-filter" aria-pressed={category === ''} onClick={() => setCategory('')}>
                {t(app ? 'wappsStore.allCategories' : 'common.all')}
              </button>
              {WAPP_CATEGORIES.map((item) => (
                <button key={item} type="button" className="wapp-filter" aria-pressed={category === item} onClick={() => setCategory(item)}>
                  {t(`wappsStore.categories.${item}`)}
                </button>
              ))}
            </div>
          </div>
          {(selectedId || filtered.length === 0) && (
            <div className="wapps-store-empty">
              <span className="wapps-store-orb" aria-hidden>
                <GlyphIcon glyph="🛍️" name="wappStore" />
              </span>
              <strong>
                {t(
                  selectedId
                    ? 'wappsStore.missing'
                    : status === 'installed' && !activeFilters
                      ? 'wappsStore.noneInstalled'
                      : 'wappsStore.empty',
                )}
              </strong>
              {activeFilters && (
                <button
                  className="wapp-action"
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('');
                    setStatus('all');
                  }}
                >
                  {t('common.reset')}
                </button>
              )}
              {status !== 'all' && !activeFilters && (
                <button className="wapp-action wapp-action--accent" type="button" onClick={() => setStatus('all')}>
                  {t('wappsStore.allWapps')}
                </button>
              )}
            </div>
          )}
          <div className="wapps-store-grid">
            {filtered.map((entry, index) => (
              <WappCard
                key={entry.id}
                entry={entry}
                featured={index === 0 && !activeFilters && status === 'all'}
                installed={Boolean(installed?.has(entry.module))}
                href={externalPage ? new URL(`${entry.id}/`, root).href : undefined}
                onOpen={() => pick(entry.id)}
              />
            ))}
          </div>
        </>
      )}
      {pending?.entry.pack && (
        <WappInstallDialog
          manifest={pending.entry.pack.manifest}
          initialPermissions={app?.permissions(pending.entry.id)}
          editPermissions={pending.editPermissions}
          busy={busy}
          onConfirm={(permissions) => void savePackage(permissions)}
          onClose={() => {
            if (!busy) setPending(null);
          }}
        />
      )}
      {removing && (
        <WappUninstallDialog
          entry={removing}
          onClose={() => setRemoving(null)}
          onUninstalled={() => {
            setRemoving(null);
            setFeedback('uninstallSuccess');
          }}
        />
      )}
    </section>
  );
}

function WappCard({
  entry,
  featured,
  installed,
  href,
  onOpen,
}: {
  entry: StoreEntry;
  featured: boolean;
  installed: boolean;
  href?: string;
  onOpen: () => void;
}) {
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
            {entry.icon}
          </span>
          <div>
            <small>{t(`wappsStore.categories.${entry.category}`)}</small>
            <h2>{entry.name}</h2>
          </div>
        </div>
        <p>{entry.description}</p>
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
          {installed ? (
            <InstalledBadge />
          ) : (
            <span className="wapps-store-author">{entry.androidOnly ? t('wappsStore.androidOnly') : entry.author}</span>
          )}
        </div>
      </div>
    </article>
  );
}

function InstalledBadge() {
  return (
    <span className="wapps-store-installed">
      <GlyphIcon glyph="✓" name="wappCheck" /> {t('wappsStore.installed')}
    </span>
  );
}

function WappDetail({
  entry,
  backHref,
  onBack,
  installed,
  available,
  feedback,
  onAction,
  onPermissions,
  onUninstall,
}: {
  entry: StoreEntry;
  backHref?: string;
  onBack: () => void;
  installed: boolean;
  available: boolean;
  feedback?: Feedback;
  onAction: () => void;
  onPermissions?: () => void;
  onUninstall?: () => void;
}) {
  const link = publicWappUrl(entry.id).href;
  const primaryAction = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (feedback === 'uninstallSuccess') primaryAction.current?.focus({ preventScroll: true });
  }, [feedback]);
  const qr = useMemo(() => {
    const image = qrcode(0, 'M');
    image.addData(link);
    image.make();
    return image.createDataURL(5, 20);
  }, [link]);
  const back = (
    <>
      <GlyphIcon glyph="‹" name="back" /> {t('common.back')}
    </>
  );
  return (
    <article className="wapps-store-detail">
      {backHref ? (
        <a className="wapp-action wapps-store-back" href={backHref}>
          {back}
        </a>
      ) : (
        <button className="wapp-action wapps-store-back" type="button" onClick={onBack}>
          {back}
        </button>
      )}
      <div className="wapps-store-detail-hero">
        <div className="wapps-store-detail-copy">
          <div className="wapps-store-detail-heading">
            <span className="wapps-store-app-icon" aria-hidden>
              {entry.icon}
            </span>
            <div>
              <small>{t(`wappsStore.categories.${entry.category}`)}</small>
              <h1>{entry.name}</h1>
            </div>
          </div>
          <p>{entry.description}</p>
          {!available && !backHref && entry.androidOnly && <p>{t('wappsStore.requiresAndroid')}</p>}
          {available && (
            <div className="wapps-store-detail-actions">
              <button ref={primaryAction} type="button" className="wapp-action wapp-action--accent" onClick={onAction}>
                <GlyphIcon glyph={installed ? '›' : '+'} name={installed ? 'forward' : 'wappPlus'} />
                {t(installed ? 'wappsStore.open' : 'wappsStore.install')}
              </button>
              {installed && <InstalledBadge />}
              {onPermissions && (
                <button type="button" className="wapp-action" onClick={onPermissions}>
                  {t('wappsStore.managePermissions')}
                </button>
              )}
            </div>
          )}
          {onUninstall && (
            <button type="button" className="wapp-action wapp-action--danger" onClick={onUninstall}>
              <GlyphIcon glyph="−" name="wappRemove" /> {t('wappsStore.uninstall')}
            </button>
          )}
          {feedback && (
            <p className={`wapps-store-feedback wapps-store-feedback--${feedback === 'installFailed' ? 'error' : 'success'}`} role="status">
              {feedback !== 'installFailed' && <GlyphIcon glyph="✓" name="wappCheck" />}
              {t(`wappsStore.${feedback}`)}
            </p>
          )}
        </div>
        <img className="wapps-store-cover" src={wappStoreUrl(entry.preview).href} alt="" />
      </div>
      <div className="wapps-store-detail-columns">
        <dl className="wapps-store-facts">
          <div>
            <dt>{t('wappsStore.author')}</dt>
            <dd>{entry.author}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.source')}</dt>
            <dd>{t(entry.official ? 'wappsStore.official' : 'wappsStore.community')}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.version')}</dt>
            <dd>{entry.pack?.manifest.version ?? `HomeWally ${pkg.version}`}</dd>
          </div>
          <div>
            <dt>{t('wappsStore.packageSize')}</dt>
            <dd>
              {entry.pack
                ? new Intl.NumberFormat(locale(), { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 }).format(
                    entry.pack.bytes / 1000,
                  )
                : t('wappsStore.builtIntoApp')}
            </dd>
          </div>
          <div>
            <dt>{t('wappsStore.platform')}</dt>
            <dd>{t(entry.androidOnly ? 'wappsStore.androidOnly' : 'wappsStore.localPlatforms')}</dd>
          </div>
        </dl>
        <figure className="wapps-store-qr">
          <img alt={t('wappsStore.qr', { name: entry.name })} src={qr} width="150" height="150" />
          <figcaption>
            <strong>{t('wappsStore.share')}</strong>
            <span>{t('wappsStore.shareHint')}</span>
            {!backHref && (
              <a className="wapp-action" href={link} target="_blank" rel="noreferrer">
                <GlyphIcon glyph="↗" name="wappLink" /> {t('wappsStore.preview')}
              </a>
            )}
          </figcaption>
        </figure>
      </div>
    </article>
  );
}
