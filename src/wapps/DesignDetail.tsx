import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import pkg from '../../package.json';
import { GlyphIcon } from '../components/Icon';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { publicDesignUrl } from './catalog';
import { DesignPreview } from './DesignPreview';
import type { DesignEntry } from './designs';

interface Props {
  entry: DesignEntry;
  available: boolean;
  installed: boolean;
  active: boolean;
  previewing?: boolean;
  busy: boolean;
  onInstall: () => void;
  onActivate: () => void;
  onPreview?: () => void;
  onCustomize?: () => void;
  onUninstall: () => void;
}

export function DesignDetail({
  entry,
  available,
  installed,
  active,
  previewing,
  busy,
  onInstall,
  onActivate,
  onPreview,
  onCustomize,
  onUninstall,
}: Props) {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    document.documentElement.getAttribute('data-mode') === 'dark' ? 'dark' : 'light',
  );
  const [previewAccent, setPreviewAccent] = useState<string | undefined>(entry.defaultAccent);
  const [share, setShare] = useState(false);

  return (
    <article className="wapps-store-detail">
      <div className="ws-detail-inner">
        <div className="wapps-store-detail-hero">
          <div className="ws-design-hero-preview">
            <div className="wapps-store-cover ws-design-cover-frame">
              <DesignPreview styleId={entry.id} mode={mode} accentOverride={previewAccent} />
            </div>
            <div className="ws-design-preview-bar">
              <OptionGroup<'light' | 'dark'>
                size="small"
                label={t('settings.design.lightDark')}
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'light', label: t('settings.design.themes.light') },
                  { value: 'dark', label: t('settings.design.themes.dark') },
                ]}
              />
              {entry.accentPresets && (
                <div className="ws-design-preview-swatches" role="radiogroup" aria-label={t('settings.design.accent')}>
                  {entry.accentPresets.map((c, i) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={(previewAccent ?? entry.defaultAccent) === c}
                      aria-label={t('settings.design.accentN', { n: i + 1 })}
                      className={`ws-design-swatch ${(previewAccent ?? entry.defaultAccent) === c ? 'on' : ''}`}
                      onClick={() => setPreviewAccent(c)}
                    >
                      <span style={{ background: c }} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="wapps-store-detail-copy">
            <small>
              {entry.core && (
                <span className="ws-core-pill">
                  <span aria-hidden>★</span> {t('wappsStore.coreDesign')}
                </span>
              )}
              {entry.core && ' · '}
              {t('wappsStore.sections.designs')}
              {active ? <> · {t('wappsStore.designActive')}</> : installed ? <> · {t('wappsStore.installed')}</> : null}
            </small>
            <h1>{entry.name}</h1>
            <p>{entry.description}</p>
            <div className="wapps-store-detail-actions">
              {available &&
                (!installed ? (
                  <button className="wapp-action wapp-action--accent" aria-busy={busy} onClick={onInstall} disabled={busy}>
                    <GlyphIcon glyph="+" name="wappPlus" />
                    {t(busy ? 'wappsStore.installing' : 'wappsStore.install')}
                  </button>
                ) : !active ? (
                  <button className="wapp-action wapp-action--accent" onClick={onActivate} disabled={busy}>
                    <GlyphIcon glyph="✓" name="wappCheck" />
                    {t('wappsStore.activateDesign')}
                  </button>
                ) : (
                  <>
                    <button className="wapp-action wapp-action--accent" disabled>
                      <GlyphIcon glyph="✓" name="wappCheck" />
                      {t('wappsStore.designActive')}
                    </button>
                    {onCustomize && (
                      <button className="wapp-action" onClick={onCustomize} disabled={busy}>
                        <GlyphIcon glyph="⚙" name="settings" />
                        {t('wappsStore.customizeDesign')}
                      </button>
                    )}
                  </>
                ))}
              {available && !active && onPreview && (
                <button type="button" className="wapp-action" onClick={onPreview} disabled={busy}>
                  {t(previewing ? 'wappsStore.stopPreviewDesign' : 'wappsStore.previewDesign')}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="ws-detail-lower">
          <div className="ws-meta">
            <ul className="ws-integrations">
              <li>
                <GlyphIcon glyph="✓" name="wappCheck" />
                {t('wappsStore.designFeatures.lightDark')}
              </li>
              {entry.customAccent && (
                <li>
                  <GlyphIcon glyph="✓" name="wappCheck" />
                  {t('wappsStore.designFeatures.customAccent')}
                </li>
              )}
              <li>
                <GlyphIcon glyph="✓" name="wappCheck" />
                {t('wappsStore.designFeatures.offline')}
              </li>
            </ul>
            <details>
              <summary>{t('wappsStore.info')}</summary>
              <dl className="wapps-store-facts">
                <div>
                  <dt>{t('wappsStore.author')}</dt>
                  <dd>HomeWally</dd>
                </div>
                <div>
                  <dt>{t('wappsStore.source')}</dt>
                  <dd>{t('wappsStore.official')}</dd>
                </div>
                <div>
                  <dt>{t('wappsStore.version')}</dt>
                  <dd>HomeWally {pkg.version}</dd>
                </div>
                <div>
                  <dt>{t('wappsStore.packageSize')}</dt>
                  <dd>{t('wappsStore.builtIntoApp')}</dd>
                </div>
              </dl>
            </details>
            <details onToggle={(e) => setShare(e.currentTarget.open)}>
              <summary>{t('wappsStore.share')}</summary>
              {share && <DesignShare id={entry.id} showLink={available} />}
            </details>
            {available && installed && !entry.core && (
              <div className="wapps-store-detail-actions">
                <button className="ws-text ws-remove" disabled={busy} onClick={onUninstall}>
                  <GlyphIcon glyph="−" name="wappRemove" />
                  {t('wappsStore.uninstall')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function DesignShare({ id, showLink }: { id: string; showLink: boolean }) {
  const url = publicDesignUrl(id).href;
  const qr = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(url);
    q.make();
    return q.createDataURL(5, 20);
  }, [url]);
  return (
    <figure className="wapps-store-qr">
      <img alt={t('wappsStore.qrLabel')} src={qr} width="150" height="150" />
      <figcaption>
        {t('wappsStore.designShareHint')}
        {showLink && (
          <a className="ws-text" href={url} target="_blank" rel="noreferrer">
            <GlyphIcon glyph="↗" name="wappLink" />
            {t('wappsStore.openPublicPage')}
          </a>
        )}
      </figcaption>
    </figure>
  );
}
