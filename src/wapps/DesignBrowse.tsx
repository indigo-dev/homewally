import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import type { UiStyle } from '../types';
import { wappStoreUrl } from './catalog';
import type { DesignEntry } from './designs';

export function DesignBrowse({
  entries,
  installed,
  activeStyle,
  onManage,
  onFit,
  onPick,
  concealed,
}: {
  entries: readonly DesignEntry[];
  installed?: ReadonlySet<UiStyle>;
  activeStyle?: UiStyle;
  onManage?: () => void;
  onFit?: () => void;
  onPick: (id: UiStyle, button: HTMLElement) => void;
  concealed: boolean;
}) {
  return (
    <div className="ws-library" inert={concealed} aria-hidden={concealed}>
      <div className="wapp-store-modal-body">
        {onFit ? (
          <section className="ws-fit-call">
            <div>
              <h3>{t('wappsStore.fitting.title')}</h3>
              <p>{t('wappsStore.fitting.text')}</p>
            </div>
            <button className="wapp-action wapp-action--accent" onClick={onFit}>
              {t('wappsStore.fitting.start')}
            </button>
          </section>
        ) : (
          <p className="ws-intro">{t('wappsStore.designsPreviewIntro')}</p>
        )}
        <div className="ws-row-head">
          <h3>
            {t('wappsStore.sections.designs')} <small>{entries.length}</small>
          </h3>
          {onManage && (
            <button className="ws-text" onClick={onManage}>
              <GlyphIcon glyph="⚙" name="settings" />
              {t('wappsStore.manageDesigns')}
            </button>
          )}
        </div>
        <div className="wapps-store-grid ws-designs-grid">
          {entries.map((entry) => (
            <DesignCard
              key={entry.id}
              entry={entry}
              installed={!!installed?.has(entry.id)}
              active={activeStyle === entry.id}
              external={!installed}
              onPick={onPick}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function DesignCard({
  entry,
  installed,
  active,
  external,
  onPick,
}: {
  entry: DesignEntry;
  installed: boolean;
  active: boolean;
  external: boolean;
  onPick: (id: UiStyle, button: HTMLElement) => void;
}) {
  const content = (
    <>
      <span className={`wapps-store-card-media ${entry.core ? 'is-core' : ''}`}>
        <img alt="" loading="lazy" decoding="async" src={wappStoreUrl(`previews/designs/${entry.id}.jpg`).href} />
        {entry.core && (
          <span className="ws-core-badge" title={t('wappsStore.coreDesign')}>
            <span className="ws-core-star" aria-hidden>
              ★
            </span>
            <span>{t('wappsStore.coreBadge')}</span>
          </span>
        )}
        {active ? (
          <span className="ws-active-badge">{t('wappsStore.designActive')}</span>
        ) : (
          installed && (
            <span className="ws-tick">
              <GlyphIcon glyph="✓" name="wappCheck" />
              <span className="visually-hidden">{t('wappsStore.installed')}</span>
            </span>
          )
        )}
      </span>
      <strong>{entry.name}</strong>
      <span className="ws-caption">{entry.note}</span>
    </>
  );

  return external ? (
    <a className="wapps-store-card" href={wappStoreUrl(`designs/${entry.id}/`).href}>
      {content}
    </a>
  ) : (
    <button className="wapps-store-card" onClick={(e) => onPick(entry.id, e.currentTarget)}>
      {content}
    </button>
  );
}
