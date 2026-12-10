import { Suspense, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { GlyphIcon } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import { lazyNamed } from '../lib/lazy';
import type { WappStoreTarget } from '../wapps/WappsStore';
import { MiniAppsTab } from './MiniAppsTab';
import './wapps-settings.css';

const StoreTab = lazyNamed<'AppWappsStore', { onOpenModule: (id: ModuleId) => void; target?: WappStoreTarget }>(
  () => import('../wapps/WappsStore'),
  'AppWappsStore',
);
const SECTIONS = ['installed', 'store'] as const;
export type WappsSettingsSection = (typeof SECTIONS)[number];

export function WappsSettings({
  initialSection = 'installed',
  target,
  onOpenModule,
}: {
  initialSection?: WappsSettingsSection;
  target?: WappStoreTarget;
  onOpenModule: (id: ModuleId) => void;
}) {
  const [section, setSection] = useState<WappsSettingsSection>(target ? 'store' : initialSection);
  const [storeVisited, setStoreVisited] = useState(Boolean(target) || initialSection === 'store');
  const [storeTarget, setStoreTarget] = useState<WappStoreTarget | undefined>(target);
  const [prevTarget, setPrevTarget] = useState<WappStoreTarget | undefined>(target);
  const localNonce = useRef(0);
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const tabs = useRef<Partial<Record<WappsSettingsSection, HTMLButtonElement>>>({});
  const scroll = useRef<Record<WappsSettingsSection, number>>({ installed: 0, store: 0 });

  if (target !== prevTarget) {
    setPrevTarget(target);
    if (target) {
      setStoreTarget(target);
      setStoreVisited(true);
      setSection('store');
    }
  }

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = scroll.current[section];
  }, [section]);

  const select = (next: WappsSettingsSection, focus = false) => {
    if (next !== section) {
      scroll.current[section] = body.current?.scrollTop ?? 0;
      if (next === 'store') setStoreVisited(true);
      setSection(next);
    }
    if (focus) tabs.current[next]?.focus({ preventScroll: true });
  };

  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>) => {
    let next: WappsSettingsSection;
    switch (event.key) {
      case 'Home':
        next = 'installed';
        break;
      case 'End':
        next = 'store';
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        next = section === 'store' ? 'installed' : 'store';
        break;
      default:
        return;
    }
    event.preventDefault();
    select(next, true);
  };

  return (
    <>
      <div className="wapp-settings-tab-bar" role="tablist" aria-label={t('settings.tabs.miniApps')}>
        {SECTIONS.map((item) => (
          <button
            key={item}
            ref={(node) => {
              if (node) tabs.current[item] = node;
              else delete tabs.current[item];
            }}
            id={`${id}-${item}-tab`}
            type="button"
            role="tab"
            aria-selected={section === item}
            aria-controls={`${id}-${item}-panel`}
            tabIndex={section === item ? 0 : -1}
            onClick={() => select(item)}
            onKeyDown={moveFocus}
            onPointerEnter={item === 'store' ? () => void StoreTab.preload() : undefined}
          >
            {item === 'installed' ? (
              <>
                <GlyphIcon glyph="✓" name="wappCheck" /> {t('wappsStore.installed')}
              </>
            ) : (
              <>
                <GlyphIcon glyph="🛍️" name="wappStore" /> {t('settings.miniApps.storeTab')}
              </>
            )}
          </button>
        ))}
      </div>
      <div className="settings-body" ref={body}>
        <div
          className="wapp-settings-panel"
          role="tabpanel"
          hidden={section !== 'installed'}
          id={`${id}-installed-panel`}
          aria-labelledby={`${id}-installed-tab`}
        >
          <MiniAppsTab
            onBrowse={() => select('store', true)}
            onOpenPermissions={(wappId) => {
              localNonce.current -= 1;
              setStoreTarget({ id: wappId, openPermissions: true, nonce: localNonce.current });
              select('store');
            }}
          />
        </div>
        <div
          className="wapp-settings-panel"
          role="tabpanel"
          hidden={section !== 'store'}
          id={`${id}-store-panel`}
          aria-labelledby={`${id}-store-tab`}
        >
          {storeVisited && (
            <Suspense
              fallback={
                <div className="wapp-settings-loading" role="status">
                  {t('common.loading')}
                </div>
              }
            >
              <StoreTab onOpenModule={onOpenModule} target={storeTarget} />
            </Suspense>
          )}
        </div>
      </div>
    </>
  );
}
