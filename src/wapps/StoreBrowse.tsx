import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { GlyphIcon, Icon, type IconName } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import { publicDemo } from '../lib/publicDemo';
import { isMiniAppModuleId } from '../modules/registry';
import { demoTarget } from './builtInCatalog';
import { wappStoreUrl, type WappCategory } from './catalog';
import { shelves, windowDisplay } from './discovery';
import { filterWappEntries, installedWappsInOrder, pitchOf, type StoreEntry, type WappModuleId } from './entries';

type PickWapp = (id: string, button: HTMLElement) => void;
/** Up to this many Wapps stand together; only more of them need shelves. */
const ONE_SHELF = 8;

type Props = {
  entries: StoreEntry[];
  /** missing on the public page */
  installed?: ReadonlySet<WappModuleId>;
  order?: readonly ModuleId[];
  mine: boolean;
  query: string;
  onReset: () => void;
  onDiscover: () => void;
  onManage?: () => void;
  onPick: PickWapp;
  onTry: PickWapp;
  concealed: boolean;
};

export function StoreBrowse({ entries, installed, order, mine, query, onReset, onDiscover, onManage, onPick, onTry, concealed }: Props) {
  const [filter, setFilter] = useState<WappCategory | ''>('');
  const [day] = useState(() => Math.floor(Date.now() / 86_400_000));
  const body = useRef<HTMLDivElement>(null);
  const searching = !!query.trim();
  const fresh = installed ? windowDisplay(entries, installed, day) : entries;
  const card = (entry: StoreEntry) => (
    <StoreCard key={entry.id} entry={entry} installed={!!installed?.has(entry.module)} external={!installed} onPick={onPick} />
  );
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [mine, filter, query]);

  let content: ReactNode;
  if (searching) {
    const found = filterWappEntries(entries, query, '', installed, 'all');
    content = (
      <>
        <Heading label={t('wappsStore.results')} count={found.length} />
        {found.length ? (
          <div className="wapps-store-grid">{found.map(card)}</div>
        ) : (
          <Empty text={t('wappsStore.empty')} action={t('common.reset')} onAction={onReset} />
        )}
      </>
    );
  } else if (mine && installed) {
    const own = installedWappsInOrder(entries, installed, order ?? []);
    content = (
      <>
        <Heading label={t('wappsStore.mine')} count={own.length}>
          {onManage && (
            <button className="ws-text" onClick={onManage}>
              <GlyphIcon glyph="⚙" name="settings" />
              {t('wappsStore.manage')}
            </button>
          )}
        </Heading>
        <div className="wapps-store-grid">{own.map(card)}</div>
      </>
    );
  } else if (filter) {
    const group = fresh.filter((entry) => entry.category === filter);
    content = (
      <>
        <Heading label={t(`wappsStore.categories.${filter}`)} count={group.length}>
          <button className="ws-text" onClick={() => setFilter('')}>
            <GlyphIcon glyph="‹" name="back" />
            {t('wappsStore.discover')}
          </button>
        </Heading>
        <div className="wapps-store-grid">{group.map(card)}</div>
      </>
    );
  } else if (!fresh.length) {
    content = <Empty text={t('wappsStore.allInstalled')} />;
  } else {
    content = (
      <div className="ws-shelves">
        {installed && <Spotlight entries={fresh} onPick={onPick} onTry={onTry} />}
        {!installed || fresh.length > ONE_SHELF ? (
          shelves.map((category) => {
            const group = fresh.filter((entry) => entry.category === category);
            return group.length ? (
              <Shelf key={category} heading={t(`wappsStore.categories.${category}`)} onAll={() => setFilter(category)}>
                {group.map(card)}
              </Shelf>
            ) : null;
          })
        ) : fresh.length > 1 ? (
          <section>
            <Heading label={t('wappsStore.fresh')} count={fresh.length} />
            <div className="wapps-store-grid">{fresh.map(card)}</div>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="ws-library" inert={concealed} aria-hidden={concealed}>
      <div className="wapp-store-modal-body" ref={body}>
        {!installed && !searching && <p className="ws-intro">{t('wappsStore.previewIntro')}</p>}
        {content}
        {mine && !searching && installed && fresh.length > 0 && (
          <button className="wapp-action ws-more" onClick={onDiscover}>
            {t('wappsStore.discoverMore')}
            <GlyphIcon glyph="›" name="forward" />
          </button>
        )}
      </div>
    </div>
  );
}

/** One Wapp at a time in the shop window. It changes only when somebody asks for the next one. */
function Spotlight({ entries, onPick, onTry }: { entries: StoreEntry[]; onPick: PickWapp; onTry: PickWapp }) {
  const [index, setIndex] = useState(0);
  const entry = entries[index % entries.length];
  return (
    <section className="ws-window" aria-label={t('wappsStore.everyday')}>
      <div className="ws-window-scene" key={entry.id}>
        <button className="ws-window-cover" aria-label={entry.name} onClick={(e) => onPick(entry.id, e.currentTarget)}>
          <img alt="" src={wappStoreUrl(entry.preview).href} />
        </button>
        <div className="ws-window-copy" aria-live="polite">
          <h3>{pitchOf(entry)}</h3>
          <p>
            <strong>{entry.name}</strong> · {entry.tagline ?? entry.description}
          </p>
        </div>
      </div>
      <div className="ws-window-actions">
        {demoTarget(entry.id) && !entry.pack && !publicDemo && (
          <button className="wapp-action wapp-action--accent" onClick={(e) => onTry(entry.id, e.currentTarget)}>
            {t('wappsStore.tryDemo')}
          </button>
        )}
        <button className="wapp-action" onClick={(e) => onPick(entry.id, e.currentTarget)}>
          {t('wappsStore.more')}
        </button>
        {entries.length > 1 && (
          <button className="ws-circle" aria-label={t('wappsStore.nextPick')} onClick={() => setIndex((now) => now + 1)}>
            <GlyphIcon glyph="›" name="forward" />
          </button>
        )}
      </div>
    </section>
  );
}

function Heading({ label, count, children }: { label: string; count: number; children?: ReactNode }) {
  return (
    <div className="ws-row-head">
      <h3 aria-live="polite">
        {label} <small>{count}</small>
      </h3>
      {children}
    </div>
  );
}

function Empty({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="wapps-store-empty">
      <GlyphIcon glyph="🛍️" name="wappStore" />
      <strong>{text}</strong>
      {action && (
        <button className="wapp-action" onClick={onAction}>
          {action}
        </button>
      )}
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
