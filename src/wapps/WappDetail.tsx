import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import pkg from '../../package.json';
import { GlyphIcon, Icon, type IconName } from '../components/Icon';
import { isMiniAppModuleId } from '../modules/registry';
import { buildPreviewDashData } from '../dashboard/previewData';
import { DashCtx, WIDGET_COMPONENTS } from '../dashboard/widgets';
import { locale, t, useLanguage } from '../i18n';
import { demoMembers } from '../lib/config';
import { WIDGETS, type WidgetType } from '../lib/dashboard';
import { publicWappUrl, wappDemoUrl, wappStoreUrl } from './catalog';
import { demoTarget } from './builtInCatalog';
import { connectionOf, integrations } from './discovery';
import { benefitsOf, pitchOf, type StoreEntry } from './entries';

interface Props {
  entry: StoreEntry;
  available: boolean;
  installed: boolean;
  required: boolean;
  busy: boolean;
  movedIn: boolean;
  /** the tile for the overview: still to offer, or there already */
  tile?: 'offer' | 'there';
  onInstall: () => void;
  onOpen: () => void;
  onTry?: () => void;
  onTile: () => void;
  onPermissions: () => void;
  onUninstall: () => void;
}

export function WappDetail({
  entry,
  available,
  installed,
  required,
  busy,
  movedIn,
  tile,
  onInstall,
  onOpen,
  onTry,
  onTile,
  onPermissions,
  onUninstall,
}: Props) {
  const [share, setShare] = useState(false);
  const [coverMissing, setCoverMissing] = useState(false);
  const iconName = !isMiniAppModuleId(entry.module) ? (entry.module as IconName) : undefined;
  const labels = integrations(entry);
  const demo = !entry.pack && demoTarget(entry.id);
  const benefits = benefitsOf(entry);
  // Photos, school and to-dos consult local household data even in the widget gallery.
  const widget =
    available &&
    demo &&
    demo !== 'frame' &&
    demo !== 'timetable' &&
    demo !== 'pinboard' &&
    WIDGETS.find((w) => w.module === demo && w.sizes.includes('l'));
  return (
    <article className="wapps-store-detail">
      <div className="ws-detail-inner">
        <div className="wapps-store-detail-hero">
          {coverMissing ? (
            <div className="wapps-store-cover ws-cover-fallback" aria-hidden>
              <span className="ui-glyph">{entry.icon}</span>
              {iconName && <Icon name={iconName} />}
            </div>
          ) : (
            <img className="wapps-store-cover" src={wappStoreUrl(entry.preview).href} alt="" onError={() => setCoverMissing(true)} />
          )}
          <div className="wapps-store-detail-copy">
            <small>
              {entry.core && (
                <span className="ws-core-pill">
                  <span aria-hidden>★</span> {t('wappsStore.coreWapp')}
                </span>
              )}
              {entry.core && ' · '}
              {t(`wappsStore.categories.${entry.category}`)}
              {' · '}
              {t(entry.official ? 'wappsStore.official' : 'wappsStore.community')}
              {installed && <> · {t('wappsStore.installed')}</>}
            </small>
            <h1>{entry.name}</h1>
            <p className="ws-pitch">{pitchOf(entry)}</p>
            {benefits.length > 0 && (
              <ul className="ws-benefits">
                {benefits.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            {entry.androidOnly && <p>{t(required ? 'wappsStore.requiredOnAndroid' : 'wappsStore.requiresAndroid')}</p>}
            {movedIn && (
              <p className="ws-moved" role="status">
                <GlyphIcon glyph="✓" name="wappCheck" />
                {t('wappsStore.movedIn', { name: entry.name })}
              </p>
            )}
            <div className="wapps-store-detail-actions">
              {available &&
                (installed ? (
                  <>
                    <button className="wapp-action wapp-action--accent" onClick={onOpen} disabled={busy}>
                      {t('wappsStore.open')}
                    </button>
                    {tile === 'offer' && (
                      <button className="wapp-action" onClick={onTile} disabled={busy}>
                        <GlyphIcon glyph="+" name="wappPlus" />
                        {t('wappsStore.addTile')}
                      </button>
                    )}
                    {tile === 'there' && (
                      <span className="ws-there">
                        <GlyphIcon glyph="✓" name="wappCheck" />
                        {t('wappsStore.hasTile')}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    {onTry && (
                      <button className="wapp-action wapp-action--accent" onClick={onTry} disabled={busy}>
                        {t('wappsStore.tryDemo')}
                      </button>
                    )}
                    <button
                      className={`wapp-action ${onTry ? '' : 'wapp-action--accent'}`}
                      aria-busy={busy}
                      onClick={onInstall}
                      disabled={busy}
                    >
                      <GlyphIcon glyph="+" name="wappPlus" />
                      {t('wappsStore.install')}
                    </button>
                  </>
                ))}
              {!available && demo && (
                <a className="wapp-action" href={wappDemoUrl(demo, document.baseURI).href} target="_blank" rel="noreferrer">
                  {t('wappsStore.tryDemo')}
                  <GlyphIcon glyph="↗" name="wappLink" />
                </a>
              )}
            </div>
            <p className="ws-net">{t(`wappsStore.connection.${connectionOf(entry)}`)}</p>
          </div>
        </div>
        <div className="ws-detail-lower">
          {widget && <WidgetPreview type={widget.type} />}
          <div className="ws-meta">
            {labels.length > 0 && (
              <ul className="ws-integrations">
                {labels.map((label) => (
                  <li key={label}>
                    <GlyphIcon glyph="✓" name="wappCheck" />
                    {t(`wappsStore.integrations.${label}`)}
                  </li>
                ))}
              </ul>
            )}
            <details>
              <summary>{t('wappsStore.info')}</summary>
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
              {entry.pack && entry.pack.manifest.permissions.length > 0 && (
                <>
                  <strong>{t('settings.miniApps.permissionsTitle')}</strong>
                  <ul>
                    {entry.pack.manifest.permissions.map((p) => (
                      <li key={p}>{t(`settings.miniApps.perm.${p}`)}</li>
                    ))}
                  </ul>
                </>
              )}
            </details>
            <details onToggle={(e) => setShare(e.currentTarget.open)}>
              <summary>{t('wappsStore.share')}</summary>
              {share && <StoreShare entry={entry} showLink={available} />}
            </details>
            {installed && (
              <div className="wapps-store-detail-actions">
                {entry.pack && (
                  <button className="ws-text" disabled={busy} onClick={onPermissions}>
                    {t('wappsStore.managePermissions')}
                  </button>
                )}
                {!required && (
                  <button className="ws-text ws-remove" disabled={busy} onClick={onUninstall}>
                    <GlyphIcon glyph="−" name="wappRemove" />
                    {t('wappsStore.uninstall')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function WidgetPreview({ type }: { type: WidgetType }) {
  const lang = useLanguage();
  const data = useMemo(() => buildPreviewDashData(demoMembers(), lang), [lang]);
  const Comp = WIDGET_COMPONENTS[type];
  return (
    <figure className="ws-preview">
      <figcaption>{t('wappsStore.widgetPreview')}</figcaption>
      <div className={`dw dw-${type}`} inert>
        <div className="dw-inner">
          <DashCtx.Provider value={data}>
            <Comp size="l" />
          </DashCtx.Provider>
        </div>
      </div>
    </figure>
  );
}

function StoreShare({ entry, showLink }: { entry: StoreEntry; showLink: boolean }) {
  const link = publicWappUrl(entry.id).href;
  const qr = useMemo(() => {
    const image = qrcode(0, 'M');
    image.addData(link);
    image.make();
    return image.createDataURL(5, 20);
  }, [link]);
  return (
    <figure className="wapps-store-qr">
      <img alt={t('wappsStore.qr', { name: entry.name })} src={qr} width="150" height="150" />
      <figcaption>
        {t('wappsStore.shareHint')}
        {showLink && (
          <a className="ws-text" href={link} target="_blank" rel="noreferrer">
            <GlyphIcon glyph="↗" name="wappLink" />
            {t('wappsStore.preview')}
          </a>
        )}
      </figcaption>
    </figure>
  );
}
