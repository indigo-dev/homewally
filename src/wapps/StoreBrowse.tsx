import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { GlyphIcon } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import { wappStoreUrl, type WappCategory } from './catalog';
import { everydayPicks, shelves } from './discovery';
import { filterWappEntries, installedWappsInOrder, type StoreEntry, type WappModuleId } from './entries';

type PickWapp = (id: string, button: HTMLElement) => void;
type Filter = WappCategory | '' | 'notInstalled';
type Props = {
  entries: StoreEntry[];
  installed?: ReadonlySet<WappModuleId>;
  order?: readonly ModuleId[];
  onManage?: () => void;
  onPick: PickWapp;
  concealed: boolean;
};

export function StoreBrowse({ entries, installed, order, onManage, onPick, concealed }: Props) {
  const [library, setLibrary] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('');
  const body = useRef<HTMLDivElement>(null);
  const [picks] = useState(() => (installed ? everydayPicks(entries, installed).map((e) => e.id) : []));
  const selected = filter === 'notInstalled' ? '' : filter;
  const source = library && installed && order ? installedWappsInOrder(entries, installed, order) : entries;
  const visible = filterWappEntries(
    source,
    query,
    selected,
    installed,
    filter === 'notInstalled' ? 'notInstalled' : library ? 'installed' : 'all',
  );
  const grouped = !library && !query.trim() && !filter;
  const highlight = picks.flatMap((id) => visible.filter((e) => e.id === id));
  const noInstalled = library && !installed?.size;
  const reset = (nextLibrary = library, nextFilter: Filter = '') => {
    setLibrary(nextLibrary);
    setQuery('');
    setFilter(nextFilter);
  };
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [library, filter, query]);
  const card = (entry: StoreEntry) => (
    <StoreCard key={entry.id} entry={entry} installed={!!installed?.has(entry.module)} external={!installed} onPick={onPick} />
  );
  return (
    <div className="ws-library" inert={concealed} aria-hidden={concealed}>
      <div className="wapps-store-tools">
        {installed ? (
          <div role="group" className="wapp-status-filter" aria-label={t('wappsStore.installStatus')}>
            <button
              aria-pressed={!library}
              onClick={() => {
                if (library) reset(false);
              }}
            >
              {t('wappsStore.discover')}
            </button>
            <button
              aria-pressed={library}
              onClick={() => {
                if (!library) reset(true);
              }}
            >
              {t('wappsStore.installed')}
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
          <span>
            {filter === 'notInstalled'
              ? t('wappsStore.notInstalled')
              : filter
                ? t(`wappsStore.categories.${filter}`)
                : t('wappsStore.category')}
          </span>
          <GlyphIcon glyph="⌄" name="wappDown" />
          <select aria-label={t('wappsStore.category')} value={filter} onChange={(e) => setFilter(e.currentTarget.value as Filter)}>
            <option value="">{t('wappsStore.allCategories')}</option>
            {!library && installed && <option value="notInstalled">{t('wappsStore.notInstalled')}</option>}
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
              <Shelf heading={t('wappsStore.everyday')} onAll={() => reset(false, 'notInstalled')}>
                {highlight.map(card)}
              </Shelf>
            )}
            {shelves.map((cat) => {
              const group = visible.filter((e) => e.category === cat);
              return group.length ? (
                <Shelf key={cat} heading={t(`wappsStore.categories.${cat}`)} onAll={() => reset(false, cat)}>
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
                  : filter === 'notInstalled'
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
              {!library && visible.length > 0 && (
                <button className="ws-text" onClick={() => reset(false)}>
                  <GlyphIcon glyph="‹" name="back" />
                  {t('wappsStore.discover')}
                </button>
              )}
            </div>
            {visible.length ? (
              <div className="wapps-store-grid">{visible.map(card)}</div>
            ) : (
              <div className="wapps-store-empty">
                <GlyphIcon glyph="🛍️" name="wappStore" />
                <strong>{t(noInstalled ? 'wappsStore.noneInstalled' : 'wappsStore.empty')}</strong>
                <button className="wapp-action" onClick={() => reset(!noInstalled && library)}>
                  {t(noInstalled ? 'wappsStore.discover' : 'common.reset')}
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
  const content = (
    <>
      <span className="wapps-store-card-media">
        <img alt="" loading="lazy" decoding="async" src={wappStoreUrl(entry.preview).href} />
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
