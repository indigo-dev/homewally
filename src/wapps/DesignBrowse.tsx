import { useLayoutEffect, useRef, useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import type { UiStyle } from '../types';
import { wappStoreUrl } from './catalog';
import { filterDesignEntries, type DesignEntry } from './designs';

type BrowseTab = 'discover' | 'installed' | 'notInstalled';

export function DesignBrowse({
  entries,
  installed,
  activeStyle,
  onManage,
  onPick,
  concealed,
}: {
  entries: readonly DesignEntry[];
  installed?: ReadonlySet<UiStyle>;
  activeStyle?: UiStyle;
  onManage?: () => void;
  onPick: (id: UiStyle, button: HTMLElement) => void;
  concealed: boolean;
}) {
  const [view, setView] = useState<BrowseTab>('discover');
  const [query, setQuery] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const library = view === 'installed';
  const onlyMissing = view === 'notInstalled';
  const visible = filterDesignEntries(entries, query, installed, onlyMissing ? 'notInstalled' : library ? 'installed' : 'all');

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [view, query]);

  const reset = (nextView: BrowseTab = view) => {
    setView(nextView);
    setQuery('');
  };

  return (
    <div className="ws-library" inert={concealed} aria-hidden={concealed}>
      <div className="wapps-store-tools">
        {installed ? (
          <div role="group" className="wapp-status-filter" aria-label={t('wappsStore.installStatus')}>
            <button
              type="button"
              className={`chip small ${view === 'discover' ? 'on' : ''}`}
              aria-pressed={view === 'discover'}
              onClick={() => setView('discover')}
            >
              {t('wappsStore.discover')}
            </button>
            <button
              type="button"
              className={`chip small ${view === 'installed' ? 'on' : ''}`}
              aria-pressed={view === 'installed'}
              onClick={() => setView('installed')}
            >
              {t('wappsStore.installed')}
            </button>
            <button
              type="button"
              className={`chip small ${view === 'notInstalled' ? 'on' : ''}`}
              aria-pressed={view === 'notInstalled'}
              onClick={() => setView('notInstalled')}
            >
              {t('wappsStore.notInstalled')}
            </button>
          </div>
        ) : (
          <p>{t('wappsStore.designsPreviewIntro')}</p>
        )}
        <label className="wapps-store-search">
          <GlyphIcon glyph="⌕" name="wappSearch" />
          <input
            className="wapp-store-input"
            type="search"
            aria-label={t('wappsStore.searchDesigns')}
            placeholder={t('wappsStore.searchDesignsHint')}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </label>
      </div>
      <div className="wapp-store-modal-body" ref={body}>
        <div className="ws-row-head">
          <h3 aria-live="polite">
            {query.trim()
              ? t('wappsStore.results')
              : onlyMissing
                ? t('wappsStore.notInstalled')
                : library
                  ? t('wappsStore.installed')
                  : t('wappsStore.sections.designs')}{' '}
            <small>{visible.length}</small>
          </h3>
          {library && onManage && (
            <button className="ws-text" onClick={onManage}>
              <GlyphIcon glyph="⚙" name="settings" />
              {t('wappsStore.manageDesigns')}
            </button>
          )}
          {query && visible.length > 0 && (
            <button className="ws-text" onClick={() => reset()}>
              <GlyphIcon glyph="‹" name="back" />
              {t('common.reset')}
            </button>
          )}
        </div>
        {visible.length ? (
          <div className="wapps-store-grid ws-designs-grid">
            {visible.map((entry) => (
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
        ) : (
          <div className="wapps-store-empty">
            <GlyphIcon glyph="🎨" name="design" />
            <strong>{t(onlyMissing && !query.trim() ? 'wappsStore.allDesignsInstalled' : 'wappsStore.emptyDesigns')}</strong>
            <button className="wapp-action" onClick={() => reset(onlyMissing && !query.trim() ? 'discover' : view)}>
              {t(onlyMissing && !query.trim() ? 'wappsStore.discover' : 'common.reset')}
            </button>
          </div>
        )}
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
