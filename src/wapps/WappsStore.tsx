import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import pkg from '../../package.json';
import { GlyphIcon } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { updateGamesSettings, useGamesSettings } from '../games/store';
import { locale, t, useLanguage } from '../i18n';
import { playSound } from '../lib/sounds';
import { pickLocalized, type MiniAppPermission } from '../modules/manifest';
import { activateBundledWapp, useMiniApps } from '../modules/miniAppsStore';
import { BUILTIN_MODULE_DEFS, isAnyModuleEnabled, setModuleEnabled, toMiniAppModuleId } from '../modules/registry';
import { isNative } from '../native/launcher';
import { useStore } from '../store';
import { builtInCategories, catalogModules } from './builtInCatalog';
import { bundledCatalog, publicWappUrl, WAPP_CATEGORIES, wappStoreUrl, type CatalogWapp, type WappCategory } from './catalog';
import { WappInstallDialog } from './WappInstallDialog';
import './wapps-store.css';

interface StoreEntry {
  id: string;
  module: ModuleId;
  name: string;
  description: string;
  icon: string;
  preview: string;
  category: WappCategory;
  author: string;
  official: boolean;
  androidOnly?: boolean;
  pack?: CatalogWapp;
}

function readEntries(): StoreEntry[] {
  return [
    ...bundledCatalog.map((pack) => ({
      id: pack.manifest.id,
      module: toMiniAppModuleId(pack.manifest.id),
      name: pickLocalized(pack.manifest.name, pack.manifest.id),
      description: pickLocalized(pack.manifest.description),
      icon: pack.manifest.icon,
      preview: pack.preview,
      category: pack.category,
      author: pack.manifest.author ?? 'HomeWally',
      official: pack.official,
      pack,
    })),
    ...catalogModules.map((module) => ({
      id: module,
      module,
      name: t(`nav.${module}`),
      description: t(`settings.miniApps.descriptions.${module}`),
      icon: BUILTIN_MODULE_DEFS.find(({ id }) => id === module)?.icon ?? '📱',
      preview: `previews/built-in/${module}.jpg`,
      category: builtInCategories[module],
      author: 'HomeWally',
      official: true,
      androidOnly: module === 'apps',
    })),
  ];
}

interface AppActions {
  enabled: (entry: StoreEntry) => boolean;
  permissions: (id: string) => MiniAppPermission[] | undefined;
  activate: (entry: StoreEntry) => void;
  open: (id: ModuleId) => void;
}

export function AppWappsStore({ onOpenModule }: { onOpenModule: (id: ModuleId) => void }) {
  const { settings, updateSettings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  return (
    <WappsStore
      app={{
        enabled: (entry) => isAnyModuleEnabled(entry.module, settings.schoolEnabled, games.enabled, miniApps),
        permissions: (id) => miniApps.installed.find(({ manifest }) => manifest.id === id)?.grantedPermissions,
        activate: (entry) =>
          setModuleEnabled(entry.module, true, {
            setSchool: (schoolEnabled) => updateSettings({ schoolEnabled }),
            setGames: (enabled) => updateGamesSettings({ enabled }),
          }),
        open: onOpenModule,
      }}
    />
  );
}

export function WappsStore({ page, app }: { page?: string; app?: AppActions }) {
  useLanguage();
  const entries = readEntries();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<WappCategory | ''>('');
  const [selectedId, setSelectedId] = useState(page || undefined);
  const [pending, setPending] = useState<StoreEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<'success' | 'error'>();
  const viewRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);
  const root = wappStoreUrl();
  const externalPage = app === undefined;
  const needle = query.trim().toLocaleLowerCase(locale());
  const filtered = entries.filter(
    (entry) =>
      (!category || category === entry.category) &&
      [entry.name, entry.description, entry.author].some((value) => value.toLocaleLowerCase(locale()).includes(needle)),
  );
  const detail = entries.find(({ id }) => id === selectedId);
  const enabled = detail && app?.enabled(detail);

  useLayoutEffect(() => {
    const scroll = viewRef.current?.closest('.wapps-in-app, .settings-body');
    if (scroll) scroll.scrollTop = selectedId ? 0 : listScroll.current;
  }, [selectedId]);

  const pick = (id?: string) => {
    if (id && !selectedId) listScroll.current = viewRef.current?.closest('.wapps-in-app, .settings-body')?.scrollTop ?? 0;
    setSelectedId(id);
    setFeedback(undefined);
  };

  const activatePackage = async (permissions: MiniAppPermission[]) => {
    if (!pending || busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      await activateBundledWapp(pending.id, permissions);
      playSound('eventSaved');
      setFeedback('success');
    } catch {
      setFeedback('error');
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <section className="wapps-store" ref={viewRef} aria-label={t('wappsStore.title')}>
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
          enabled={Boolean(enabled)}
          feedback={feedback}
          onAction={() => {
            if (!app) return;
            if (enabled) app.open(detail.module);
            else if (detail.pack) setPending(detail);
            else {
              app.activate(detail);
              playSound('eventSaved');
              setFeedback('success');
            }
          }}
          onPermissions={app && detail.pack && enabled ? () => setPending(detail) : undefined}
        />
      ) : (
        <>
          <div className="wapps-store-intro">
            <span className="wapps-store-orb" aria-hidden>
              <GlyphIcon glyph="🛍️" name="wappStore" />
            </span>
            <div className="wapps-store-intro-text">
              <h1>{t('wappsStore.title')}</h1>
              <p>{t(externalPage ? 'wappsStore.previewIntro' : 'wappsStore.includedIntro')}</p>
            </div>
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
              <strong>{t(selectedId ? 'wappsStore.missing' : 'wappsStore.empty')}</strong>
              {(query || category) && (
                <button
                  className="wapp-action"
                  type="button"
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
                key={entry.id}
                entry={entry}
                featured={index === 0 && !needle && !category}
                href={externalPage ? new URL(`${entry.id}/`, root).href : undefined}
                onOpen={() => pick(entry.id)}
              />
            ))}
          </div>
        </>
      )}
      {pending?.pack && (
        <WappInstallDialog
          manifest={pending.pack.manifest}
          initialPermissions={app?.permissions(pending.id)}
          action={t(app?.enabled(pending) ? 'common.save' : 'wappsStore.activate')}
          busy={busy}
          onConfirm={(permissions) => void activatePackage(permissions)}
          onClose={() => {
            if (!busy) setPending(null);
          }}
        />
      )}
    </section>
  );
}

function WappCard({ entry, featured, href, onOpen }: { entry: StoreEntry; featured: boolean; href?: string; onOpen: () => void }) {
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
          <span className="wapps-store-author">{entry.androidOnly ? 'Android' : entry.author}</span>
        </div>
      </div>
    </article>
  );
}

function WappDetail({
  entry,
  backHref,
  onBack,
  enabled,
  available,
  feedback,
  onAction,
  onPermissions,
}: {
  entry: StoreEntry;
  backHref?: string;
  onBack: () => void;
  enabled: boolean;
  available: boolean;
  feedback?: 'success' | 'error';
  onAction: () => void;
  onPermissions?: () => void;
}) {
  const link = publicWappUrl(entry.id).href;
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
          {available && (
            <div className="wapps-store-detail-actions">
              <button type="button" className="wapp-action wapp-action--accent" onClick={onAction}>
                <GlyphIcon glyph={enabled ? '›' : '✓'} name={enabled ? 'forward' : 'wappCheck'} />
                {t(enabled ? 'wappsStore.open' : 'wappsStore.activate')}
              </button>
              {onPermissions && (
                <button type="button" className="wapp-action" onClick={onPermissions}>
                  {t('wappsStore.managePermissions')}
                </button>
              )}
            </div>
          )}
          {feedback && (
            <p className={`wapps-store-feedback wapps-store-feedback--${feedback}`} role="status">
              {feedback === 'success' && <GlyphIcon glyph="✓" name="wappCheck" />}
              {t(feedback === 'success' ? 'wappsStore.activationSuccess' : 'settings.miniApps.installFailed')}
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
