import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import pkg from '../../package.json';
import { GlyphIcon } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { locale, t, useLanguage } from '../i18n';
import { playSound } from '../lib/sounds';
import type { MiniAppPermission } from '../modules/manifest';
import { installBundledWapp, updateBundledWappPermissions } from '../modules/miniAppsStore';
import { isMiniAppModuleId } from '../modules/registry';
import { capabilities } from '../native/platform';
import { WAPP_CATEGORIES, wappStoreUrl, type WappCategory } from './catalog';
import { filterWappEntries, INSTALL_STATES, type InstallFilter, readWappEntries, type StoreEntry, type WappModuleId } from './entries';
import { isWappRequired, setBuiltInWappInstalled, useInstalledWapps } from './lifecycle';
import { WappInstallDialog } from './WappInstallDialog';
import { WappUninstallDialog } from './WappUninstallDialog';
import './wapps-store.css';

interface AppActions {
  installed: ReadonlySet<WappModuleId>;
  permissions: (id: string) => MiniAppPermission[] | undefined;
  open: (id: ModuleId) => void;
}

export interface WappStoreTarget {
  id: string;
  openPermissions?: boolean;
  nonce: number;
}

export function AppWappsStore({ onOpenModule, target }: { onOpenModule: (id: ModuleId) => void; target?: WappStoreTarget }) {
  const { installed, packages } = useInstalledWapps();
  return (
    <WappsStore
      target={target}
      app={{
        installed,
        permissions: (id) => packages.find(({ manifest, enabled }) => enabled && manifest.id === id)?.grantedPermissions,
        open: onOpenModule,
      }}
    />
  );
}

type Feedback = 'installSuccess' | 'installFailed' | 'uninstallSuccess' | 'permissionsSaved';

const INSTALL_MIN_MS = 1150;
const INSTALL_MAX_MS = 2200;

/** Randomized Wapp install duration (1.15–2.20 s) so installation feels tangible without dragging. */
export function randomInstallDurationMs(rand: () => number = Math.random): number {
  const clamped = Math.min(1, Math.max(0, rand()));
  return Math.round(INSTALL_MIN_MS + clamped * (INSTALL_MAX_MS - INSTALL_MIN_MS));
}

/** Eased progress percentage (0–100) with a gentle mid-install plateau and smooth finish. */
export function installProgressAt(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return 100;
  if (elapsedMs <= 0) return 0;
  const p = elapsedMs / durationMs;
  const eased = 1 - Math.pow(1 - p, 2.15);
  return Math.min(99, Math.max(1, Math.round(eased * 100)));
}

function WappsStore({ app, target }: { app: AppActions; target?: WappStoreTarget }) {
  const lang = useLanguage();
  const entries = useMemo(() => readWappEntries(lang), [lang]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<WappCategory | ''>('');
  const [status, setStatus] = useState<InstallFilter>('all');
  const [selectedId, setSelectedId] = useState(target?.id);
  const [pending, setPending] = useState<{ entry: StoreEntry; editPermissions: boolean } | null>(() => {
    if (!target?.openPermissions) return null;
    const entry = entries.find(({ id }) => id === target.id);
    return entry?.pack && app.installed.has(entry.module) ? { entry, editPermissions: true } : null;
  });
  const [prevTargetNonce, setPrevTargetNonce] = useState(target?.nonce);
  const [removing, setRemoving] = useState<StoreEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [installState, setInstallState] = useState<{ id: string; progress: number } | null>(null);
  const [feedback, setFeedback] = useState<Feedback>();
  const viewRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);
  const installCancelRef = useRef<(() => void) | null>(null);
  const installed = app.installed;
  const activeFilters = Boolean(query.trim() || category);
  const filtered = useMemo(
    () => filterWappEntries(entries, query, category, installed, status),
    [entries, query, category, status, installed],
  );
  const detail = entries.find(({ id }) => id === selectedId);
  const detailInstalled = Boolean(detail && installed.has(detail.module));
  const detailRequired = Boolean(detail && isWappRequired(detail.module));

  if (target && target.nonce !== prevTargetNonce) {
    setPrevTargetNonce(target.nonce);
    setSelectedId(target.id);
    setFeedback(undefined);
    if (target.openPermissions) {
      const entry = entries.find(({ id }) => id === target.id);
      if (entry?.pack && installed.has(entry.module)) {
        setPending({ entry, editPermissions: true });
      }
    }
  }

  useEffect(() => () => installCancelRef.current?.(), []);

  const runInstallWithProgress = useCallback(async (id: string, work: () => Promise<void> | void) => {
    installCancelRef.current?.();
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 0 : randomInstallDurationMs();
    let cancelled = false;
    let raf = 0;

    const animateProgress =
      duration === 0
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            const start = performance.now();
            setInstallState({ id, progress: 4 });
            const step = (now: number) => {
              if (cancelled) return;
              const elapsed = now - start;
              const pct = installProgressAt(elapsed, duration);
              setInstallState({ id, progress: pct });
              if (elapsed >= duration) {
                resolve();
                return;
              }
              raf = requestAnimationFrame(step);
            };
            raf = requestAnimationFrame(step);
          });

    installCancelRef.current = () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
    };

    try {
      await Promise.all([Promise.resolve(work()), animateProgress]);
      if (cancelled) return;
      if (duration > 0) {
        setInstallState({ id, progress: 100 });
        await new Promise<void>((r) => window.setTimeout(r, 120));
      }
      if (cancelled) return;
      setInstallState(null);
      playSound('eventSaved');
      setFeedback('installSuccess');
    } catch {
      if (cancelled) return;
      setInstallState(null);
      setFeedback('installFailed');
    } finally {
      installCancelRef.current = null;
    }
  }, []);

  useLayoutEffect(() => {
    const scroll = viewRef.current?.closest('.settings-body');
    if (scroll) scroll.scrollTop = selectedId ? 0 : listScroll.current;
  }, [selectedId]);

  const pick = (id?: string) => {
    if (installState) return;
    if (id && !selectedId) listScroll.current = viewRef.current?.closest('.settings-body')?.scrollTop ?? 0;
    setSelectedId(id);
    setFeedback(undefined);
  };

  const savePackage = async (permissions: MiniAppPermission[]) => {
    if (!pending || busy || installState) return;
    const target = pending;
    if (target.editPermissions) {
      setBusy(true);
      setFeedback(undefined);
      try {
        updateBundledWappPermissions(target.entry.id, permissions);
        playSound('eventSaved');
        setFeedback('permissionsSaved');
      } catch {
        setFeedback('installFailed');
      } finally {
        setBusy(false);
        setPending(null);
      }
      return;
    }
    setPending(null);
    setFeedback(undefined);
    await runInstallWithProgress(target.entry.id, () => installBundledWapp(target.entry.id, permissions));
  };

  return (
    <section className="wapps-store wapps-store--settings" ref={viewRef} aria-label={t('wappsStore.title')}>
      {detail ? (
        <WappDetail
          key={detail.id}
          entry={detail}
          onBack={() => pick()}
          available={!detail.androidOnly || capabilities.appLauncher}
          installed={detailInstalled}
          required={detailRequired}
          installProgress={installState?.id === detail.id ? installState.progress : undefined}
          feedback={feedback}
          onAction={() => {
            if (installState) return;
            if (detailInstalled) app.open(detail.module);
            else if (detail.pack) setPending({ entry: detail, editPermissions: false });
            else {
              if (isMiniAppModuleId(detail.module)) return;
              const mod = detail.module;
              setFeedback(undefined);
              void runInstallWithProgress(detail.id, () => {
                setBuiltInWappInstalled(mod, true);
              });
            }
          }}
          onPermissions={
            detail.pack && detailInstalled && !installState ? () => setPending({ entry: detail, editPermissions: true }) : undefined
          }
          onUninstall={detailInstalled && !detailRequired && !installState ? () => setRemoving(detail) : undefined}
        />
      ) : (
        <>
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
            <div role="group" className="wapp-status-filter" aria-label={t('wappsStore.installStatus')}>
              {INSTALL_STATES.map((item) => (
                <button type="button" className="wapp-filter" key={item} aria-pressed={status === item} onClick={() => setStatus(item)}>
                  {t(item === 'all' ? 'common.all' : item === 'installed' ? 'wappsStore.installed' : 'wappsStore.notInstalled')}
                </button>
              ))}
            </div>
            <div className="wapps-store-filters" role="group" aria-label={t('wappsStore.category')}>
              <button type="button" className="wapp-filter" aria-pressed={category === ''} onClick={() => setCategory('')}>
                {t('wappsStore.allCategories')}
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
                installed={Boolean(installed.has(entry.module))}
                onOpen={() => pick(entry.id)}
              />
            ))}
          </div>
        </>
      )}
      {pending?.entry.pack && (
        <WappInstallDialog
          manifest={pending.entry.pack.manifest}
          initialPermissions={app.permissions(pending.entry.id)}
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
  onOpen,
}: {
  entry: StoreEntry;
  featured: boolean;
  installed: boolean;
  onOpen: () => void;
}) {
  const action = (
    <>
      {t('wappsStore.details')} <GlyphIcon glyph="›" name="forward" />
    </>
  );
  return (
    <article className={`wapps-store-card${featured ? ' wapps-store-card--featured' : ''} wapps-store-card--interactive`} onClick={onOpen}>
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
          <button
            className="wapp-action wapp-action--accent wapp-card-link"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
          >
            {action}
          </button>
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
  onBack,
  installed,
  required,
  available,
  installProgress,
  feedback,
  onAction,
  onPermissions,
  onUninstall,
}: {
  entry: StoreEntry;
  onBack: () => void;
  installed: boolean;
  required?: boolean;
  available: boolean;
  installProgress?: number;
  feedback?: Feedback;
  onAction: () => void;
  onPermissions?: () => void;
  onUninstall?: () => void;
}) {
  const installing = installProgress !== undefined;
  const primaryAction = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (feedback === 'uninstallSuccess') primaryAction.current?.focus({ preventScroll: true });
  }, [feedback]);
  const back = (
    <>
      <GlyphIcon glyph="‹" name="back" /> {t('common.back')}
    </>
  );
  return (
    <article className="wapps-store-detail">
      <button className="wapp-action wapps-store-back" type="button" onClick={onBack} disabled={installing}>
        {back}
      </button>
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
          {!available && entry.androidOnly && <p>{t('wappsStore.requiresAndroid')}</p>}
          {available && (
            <div className="wapps-store-detail-actions">
              <button
                ref={primaryAction}
                type="button"
                className="wapp-action wapp-action--accent"
                onClick={onAction}
                disabled={installing}
              >
                <GlyphIcon glyph={installed ? '›' : '+'} name={installed ? 'forward' : 'wappPlus'} />
                {t(installing ? 'wappsStore.installing' : installed ? 'wappsStore.open' : 'wappsStore.install')}
              </button>
              {installed && !installing && <InstalledBadge />}
              {onPermissions && (
                <button type="button" className="wapp-action" onClick={onPermissions}>
                  {t('wappsStore.managePermissions')}
                </button>
              )}
            </div>
          )}
          {installing && (
            <div
              className="wapps-store-progress"
              role="progressbar"
              aria-label={t('wappsStore.installing')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={installProgress}
            >
              <div className="wapps-store-progress-meta">
                <span>{t('wappsStore.installing')}</span>
                <strong>{installProgress}%</strong>
              </div>
              <div className="wapps-store-progress-track">
                <div className="wapps-store-progress-fill" style={{ width: `${installProgress}%` }} />
              </div>
            </div>
          )}
          {onUninstall && (
            <button type="button" className="wapp-action wapp-action--danger" onClick={onUninstall}>
              <GlyphIcon glyph="−" name="wappRemove" /> {t('wappsStore.uninstall')}
            </button>
          )}
          {available && installed && required && <p>{t('wappsStore.requiredOnAndroid')}</p>}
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
            <dd>{t('wappsStore.official')}</dd>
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
      </div>
    </article>
  );
}
