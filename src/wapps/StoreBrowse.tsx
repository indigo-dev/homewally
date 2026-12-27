import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { GlyphIcon, Icon, type IconName } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import { isMiniAppModuleId } from '../modules/registry';
import { wappStoreUrl, type WappCategory } from './catalog';
import { everydayPicks, shelves } from './discovery';
import { filterWappEntries, installedWappsInOrder, type StoreEntry, type WappModuleId } from './entries';

type PickWapp = (id: string, button: HTMLElement) => void;
type Filter = WappCategory | '';
type BrowseTab = 'discover' | 'installed' | 'notInstalled';
type Props = {
  entries: StoreEntry[];
  installed?: ReadonlySet<WappModuleId>;
  order?: readonly ModuleId[];
  onManage?: () => void;
  onPick: PickWapp;
  concealed: boolean;
};

export function StoreBrowse({ entries, installed, order, onManage, onPick, concealed }: Props) {
  const [view, setView] = useState<BrowseTab>('discover');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('');
  const body = useRef<HTMLDivElement>(null);
  const [picks] = useState(() => (installed ? everydayPicks(entries, installed).map((e) => e.id) : []));
  const library = view === 'installed';
  const onlyMissing = view === 'notInstalled';
  const source = library && installed && order ? installedWappsInOrder(entries, installed, order) : entries;
  const visible = filterWappEntries(source, query, filter, installed, onlyMissing ? 'notInstalled' : library ? 'installed' : 'all');
  const grouped = view === 'discover' && !query.trim() && !filter;
  const highlight = picks.flatMap((id) => visible.filter((e) => e.id === id));
  const noInstalled = library && !installed?.size;
  const reset = (nextView: BrowseTab = view, nextFilter: Filter = '') => {
    setView(nextView);
    setQuery('');
    setFilter(nextFilter);
  };
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [view, filter, query]);
  const card = (entry: StoreEntry) => (
    <StoreCard key={entry.id} entry={entry} installed={!!installed?.has(entry.module)} external={!installed} onPick={onPick} />
  );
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
          <p>{t('wappsStore.previewIntro')}</p>
        )}
        <label className="wapps-store-search">
          <GlyphIcon glyph="⌕" name="wappSearch" />
          <input
            className="wapp-store-input"
            type="search"
            aria-label={t('wappsStore.search')}
            placeholder={t('wappsStore.searchHint')}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </label>
        <label className="ws-filter" data-active={!!filter}>
          <span>{filter ? t(`wappsStore.categories.${filter}`) : t('wappsStore.category')}</span>
          <GlyphIcon glyph="⌄" name="wappDown" />
          <select aria-label={t('wappsStore.category')} value={filter} onChange={(e) => setFilter(e.currentTarget.value as Filter)}>
            <option value="">{t('wappsStore.allCategories')}</option>
            {shelves.map((cat) => (
              <option key={cat} value={cat}>
                {t(`wappsStore.categories.${cat}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="wapp-store-modal-body" ref={body}>
        {grouped ? (
          <div className="ws-shelves">
            {!!highlight.length && (
              <Shelf heading={t('wappsStore.everyday')} onAll={() => setView('notInstalled')}>
                {highlight.map(card)}
              </Shelf>
            )}
            {shelves.map((cat) => {
              const group = visible.filter((e) => e.category === cat);
              return group.length ? (
                <Shelf key={cat} heading={t(`wappsStore.categories.${cat}`)} onAll={() => reset('discover', cat)}>
                  {group.map(card)}
                </Shelf>
              ) : null;
            })}
          </div>
        ) : (
          <>
            <div className="ws-row-head">
              <h3 aria-live="polite">
                {query.trim()
                  ? t('wappsStore.results')
                  : onlyMissing
                    ? t('wappsStore.notInstalled')
                    : filter
                      ? t(`wappsStore.categories.${filter}`)
                      : t('wappsStore.installed')}{' '}
                <small>{visible.length}</small>
              </h3>
              {library && onManage && !noInstalled && (
                <button className="ws-text" onClick={onManage}>
                  <GlyphIcon glyph="⚙" name="settings" />
                  {t('wappsStore.manage')}
                </button>
              )}
              {(query || filter) && visible.length > 0 && (
                <button className="ws-text" onClick={() => reset()}>
                  <GlyphIcon glyph="‹" name="back" />
                  {t('common.reset')}
                </button>
              )}
            </div>
            {visible.length ? (
              <div className="wapps-store-grid">{visible.map(card)}</div>
            ) : (
              <div className="wapps-store-empty">
                <GlyphIcon glyph="🛍️" name="wappStore" />
                <strong>{t(noInstalled ? 'wappsStore.noneInstalled' : 'wappsStore.empty')}</strong>
                <button className="wapp-action" onClick={() => reset(noInstalled || onlyMissing ? 'discover' : view)}>
                  {t(noInstalled || onlyMissing ? 'wappsStore.discover' : 'common.reset')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Shelf({ heading, onAll, children }: { heading: string; onAll: () => void; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState('both');
  useLayoutEffect(() => {
    const el = row.current!;
    function update() {
      const end = el.scrollWidth - el.clientWidth;
      setEdge(end <= 2 ? 'both' : el.scrollLeft <= 1 ? 'start' : el.scrollLeft >= end - 1 ? 'end' : '');
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [children]);
  function step(dir: number) {
    const el = row.current!;
    const first = el.firstElementChild as HTMLElement;
    const gap = parseFloat(getComputedStyle(el).columnGap);
    const distance = first.getBoundingClientRect().width + gap;
    el.scrollBy({ left: dir * distance * Math.max(1, Math.floor((el.clientWidth + gap) / distance)) });
  }
  return (
    <section className="ws-shelf" aria-label={heading}>
      <div className="ws-row-head">
        <h3>{heading}</h3>
        <button className="ws-text" aria-label={t('wappsStore.showSection', { name: heading })} onClick={onAll}>
          <span className="ws-long">
            {t('wappsStore.showAll')}
            <GlyphIcon glyph="›" name="forward" />
          </span>
          <span className="ws-short">{t('common.all')}</span>
        </button>
        {edge !== 'both' && (
          <div className="ws-arrows">
            <button
              className="ws-circle"
              disabled={edge === 'start'}
              aria-label={t('wappsStore.prev', { name: heading })}
              onClick={() => step(-1)}
            >
              <GlyphIcon glyph="‹" name="back" />
            </button>
            <button
              className="ws-circle"
              disabled={edge === 'end'}
              aria-label={t('wappsStore.next', { name: heading })}
              onClick={() => step(1)}
            >
              <GlyphIcon glyph="›" name="forward" />
            </button>
          </div>
        )}
      </div>
      <div className="ws-rail" data-edge={edge} ref={row}>
        {children}
      </div>
    </section>
  );
}

function StoreCard({ entry, installed, onPick, external }: { entry: StoreEntry; installed: boolean; onPick: PickWapp; external: boolean }) {
  const [coverMissing, setCoverMissing] = useState(false);
  const iconName = !isMiniAppModuleId(entry.module) ? (entry.module as IconName) : undefined;
  const content = (
    <>
      <span className={`wapps-store-card-media ${entry.core ? 'is-core' : ''}`}>
        {coverMissing ? (
          <span className="ws-cover-fallback" aria-hidden>
            <span className="ui-glyph">{entry.icon}</span>
            {iconName && <Icon name={iconName} />}
          </span>
        ) : (
          <img alt="" loading="lazy" decoding="async" src={wappStoreUrl(entry.preview).href} onError={() => setCoverMissing(true)} />
        )}
        {entry.core && (
          <span className="ws-core-badge" title={t('wappsStore.coreWapp')}>
            <span className="ws-core-star" aria-hidden>
              ★
            </span>
            <span>{t('wappsStore.coreBadge')}</span>
          </span>
        )}
        {installed && (
          <span className="ws-tick">
            <GlyphIcon glyph="✓" name="wappCheck" />
            <span className="visually-hidden">{t('wappsStore.installed')}</span>
          </span>
        )}
      </span>
      <strong>
        {entry.name}
        {external && entry.androidOnly && <> · {t('wappsStore.androidOnly')}</>}
      </strong>
      <span className="ws-caption">{entry.tagline ?? entry.description}</span>
    </>
  );
  return external ? (
    <a className="wapps-store-card" href={wappStoreUrl(entry.id + '/').href}>
      {content}
    </a>
  ) : (
    <button className="wapps-store-card" onClick={(e) => onPick(entry.id, e.currentTarget)}>
      {content}
    </button>
  );
}
