import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import pkg from '../../package.json';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { publicWappUrl } from './catalog';
import { DesignPreview } from './DesignPreview';
import type { DesignEntry } from './designs';

interface Props {
  entry: DesignEntry;
  available: boolean;
  installed: boolean;
  active: boolean;
  busy: boolean;
  onInstall: () => void;
  onActivate: () => void;
  onCustomize?: () => void;
  onUninstall: () => void;
}

export function DesignDetail({ entry, available, installed, active, busy, onInstall, onActivate, onCustomize, onUninstall }: Props) {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    document.documentElement.getAttribute('data-mode') === 'dark' ? 'dark' : 'light',
  );
  const [previewAccent, setPreviewAccent] = useState<string | undefined>(entry.defaultAccent);
  const [share, setShare] = useState(false);
  const [askRemove, setAskRemove] = useState(false);

  return (
    <article className="wapps-store-detail">
      <div className="ws-detail-inner">
        <div className="wapps-store-detail-hero">
          <div className="ws-design-hero-preview">
            <div className="wapps-store-cover ws-design-cover-frame">
              <DesignPreview styleId={entry.id} variant="detail" mode={mode} accentOverride={previewAccent} />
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
                <button className="ws-text ws-remove" disabled={busy} onClick={() => setAskRemove(true)}>
                  <GlyphIcon glyph="−" name="wappRemove" />
                  {t('wappsStore.uninstall')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {askRemove && (
        <ConfirmDialog
          title={t('wappsStore.uninstallDesignTitle', { name: entry.name })}
          confirmLabel={t('wappsStore.uninstall')}
          onConfirm={() => {
            setAskRemove(false);
            onUninstall();
          }}
          onClose={() => setAskRemove(false)}
        >
          <p>{t(active ? 'wappsStore.uninstallActiveDesignBody' : 'wappsStore.uninstallDesignBody', { name: entry.name })}</p>
        </ConfirmDialog>
      )}
    </article>
  );
}

function DesignShare({ id, showLink }: { id: string; showLink: boolean }) {
  const url = publicWappUrl(`designs/${id}`).href;
  const qr = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(url);
    q.make();
    const n = q.getModuleCount();
    const cells: string[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) cells.push(`M${x},${y}h1v1h-1z`);
    return { size: n, d: cells.join('') };
  }, [url]);
  return (
    <div className="wapps-store-share">
      <svg className="wapps-store-qr" viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`} role="img" aria-label={t('wappsStore.qrLabel')}>
        <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
        <path d={qr.d} fill="#111" />
      </svg>
      <div>
        <p>{t('wappsStore.designShareHint')}</p>
        {showLink && (
          <a className="ws-text" href={url} target="_blank" rel="noreferrer">
            {t('wappsStore.openPublicPage')}
            <GlyphIcon glyph="↗" name="wappLink" />
          </a>
        )}
      </div>
    </div>
  );
}
