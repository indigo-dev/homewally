import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { externalWappIconName, GlyphIcon, type IconName } from '../components/Icon';
import { MODULES, moduleOrderStore, type ModuleId } from '../components/ModuleNav';
import { useModalClose } from '../components/Modal';
import { useGamesSettings } from '../games/store';
import { t, useLanguage } from '../i18n';
import {
  SIZES,
  WIDGETS,
  addMiniAppWidget,
  addWidget,
  widgetDef,
  type WidgetInstance,
  type WidgetSize,
  type WidgetType,
} from '../lib/dashboard';
import { haptic } from '../lib/haptics';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { pickLocalized } from '../modules/manifest';
import { useMiniApps, type InstalledMiniApp, type MiniAppsState } from '../modules/miniAppsStore';
import { BUILTIN_MINI_APP_DEFS, isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, toMiniAppModuleId } from '../modules/registry';
import { capabilities } from '../native/platform';
import { useStore } from '../store';
import { buildPreviewDashData } from './previewData';
import { DashCtx, WIDGET_COMPONENTS } from './widgets';

export interface GalleryCardItem {
  key: string;
  type: WidgetType;
  size: WidgetSize;
  title: string;
  miniAppId?: string;
  previewWidget?: WidgetInstance;
}

export interface GallerySection {
  id: string;
  icon: string;
  iconName: IconName;
  title: string;
  items: GalleryCardItem[];
}

const VIRTUAL_CELL = 176;
const VIRTUAL_GAP = 12;

function frameDims(size: WidgetSize): { w: number; h: number } {
  const { w, h } = SIZES[size];
  return {
    w: w * VIRTUAL_CELL + (w - 1) * VIRTUAL_GAP,
    h: h * VIRTUAL_CELL + (h - 1) * VIRTUAL_GAP,
  };
}

function cardsForBuiltIn(types: readonly WidgetType[]): GalleryCardItem[] {
  const items: GalleryCardItem[] = [];
  for (const type of types) {
    const def = WIDGETS.find((w) => w.type === type);
    if (!def) continue;
    for (const size of def.sizes) {
      const previewWidget: WidgetInstance | undefined =
        type === 'app'
          ? {
              id: `preview-app-${size}`,
              type: 'app',
              size,
              app: { packageName: 'preview.app', activity: 'Main', label: 'App' },
            }
          : type === 'birthdayPerson'
            ? {
                id: `preview-bp-${size}`,
                type: 'birthdayPerson',
                size,
                birthdayId: 'p-b1',
              }
            : undefined;
      items.push({
        key: `${type}:${size}`,
        type,
        size,
        title: def.title,
        previewWidget,
      });
    }
  }
  return items;
}

/**
 * Builds ordered Widget Gallery sections:
 *   1. Core General (clock, holidays, Android battery)
 *   2. Core Calendar (events, family)
 *   3. Enabled Mini-Apps (built-in + external `.wma`) in exact Settings -> Mini-Apps (`moduleOrderStore`) order.
 */
export function buildGallerySections(opts: {
  order: readonly ModuleId[];
  schoolEnabled: boolean;
  gamesEnabled: boolean;
  miniApps: MiniAppsState;
  lang: 'de' | 'en';
  hasBattery?: boolean;
}): GallerySection[] {
  const { order, schoolEnabled, gamesEnabled, miniApps, lang, hasBattery = capabilities.battery } = opts;
  const sections: GallerySection[] = [];

  const generalTypes: WidgetType[] = hasBattery ? ['clock', 'holidays', 'battery'] : ['clock', 'holidays'];
  const generalItems = cardsForBuiltIn(generalTypes);
  if (generalItems.length) {
    sections.push({
      id: 'core-general',
      icon: '🏠',
      iconName: 'home',
      title: t('dashboard.galleryGeneral'),
      items: generalItems,
    });
  }

  const calendarItems = cardsForBuiltIn(['events', 'family']);
  if (calendarItems.length) {
    sections.push({
      id: 'core-calendar',
      icon: '📅',
      iconName: 'calendar',
      title: t('nav.calendar'),
      items: calendarItems,
    });
  }

  const mydayItems = cardsForBuiltIn(['myday', 'presence']);
  if (mydayItems.length) {
    sections.push({
      id: 'core-myday',
      icon: '⭕',
      iconName: 'myday',
      title: t('nav.myday'),
      items: mydayItems,
    });
  }

  const builtInMap = new Map(BUILTIN_MINI_APP_DEFS.map((m) => [m.id, m]));
  const extMap = new Map<ModuleId, InstalledMiniApp>(miniApps.installed.map((m) => [toMiniAppModuleId(m.manifest.id), m]));

  // Same ordering algorithm as Settings -> Mini-Apps (`MiniAppsTab.tsx`)
  const orderedIds: ModuleId[] = [
    ...new Set<ModuleId>([
      ...order.filter((id) => builtInMap.has(id as never) || extMap.has(id)),
      ...BUILTIN_MINI_APP_DEFS.map((m) => m.id),
      ...miniApps.installed.map((m) => toMiniAppModuleId(m.manifest.id)),
    ]),
  ];

  for (const id of orderedIds) {
    if (!isAnyModuleEnabled(id, schoolEnabled, gamesEnabled, miniApps)) continue;

    if (isMiniAppModuleId(id)) {
      const ext = extMap.get(id);
      const spec = ext?.manifest.widget;
      if (!ext || !spec || spec.sizes.length === 0) continue;
      const appTitle = pickLocalized(ext.manifest.name, ext.manifest.id, lang);
      const wTitle = pickLocalized(spec.title, appTitle, lang);
      sections.push({
        id: `mod-${miniAppIdOf(id)}`,
        icon: ext.manifest.icon,
        iconName: externalWappIconName(ext.manifest.id),
        title: appTitle,
        items: spec.sizes.map((size) => ({
          key: `miniapp:${ext.manifest.id}:${size}`,
          type: 'miniapp',
          size,
          title: wTitle,
          miniAppId: ext.manifest.id,
          previewWidget: { id: `preview-ma-${ext.manifest.id}-${size}`, type: 'miniapp', size, miniAppId: ext.manifest.id },
        })),
      });
      continue;
    }

    const meta = builtInMap.get(id as never);
    if (!meta) continue;
    const items = cardsForBuiltIn(meta.widgets);
    if (!items.length) continue;
    const modMeta = MODULES.find((m) => m.id === meta.id);
    sections.push({
      id: `mod-${meta.id}`,
      icon: meta.icon,
      iconName: meta.id,
      title: modMeta ? modMeta.label : t(`nav.${meta.id}`),
      items,
    });
  }

  return sections;
}

export function WidgetGalleryBody({
  pageId,
  onPickApp,
  onPickBirthdayPerson,
  onPickRouteMap,
  onClose,
}: {
  pageId: string;
  onPickApp: () => void;
  onPickBirthdayPerson: (size: WidgetSize) => void;
  onPickRouteMap: (size: WidgetSize) => void;
  onClose: () => void;
}) {
  const { settings, members } = useStore();
  const gamesSettings = useGamesSettings();
  const miniApps = useMiniApps();
  const order = usePersisted(moduleOrderStore);
  const lang = useLanguage();
  const smoothClose = useModalClose(onClose);

  const sections = useMemo(
    () =>
      buildGallerySections({
        order,
        schoolEnabled: settings.schoolEnabled,
        gamesEnabled: gamesSettings.enabled,
        miniApps,
        lang,
      }),
    [order, settings.schoolEnabled, gamesSettings.enabled, miniApps, lang],
  );

  const previewData = useMemo(() => buildPreviewDashData(members, lang), [members, lang]);

  const [selectedId, setSelectedId] = useState<string>(sections[0]?.id ?? '');
  const activeId = sections.some((s) => s.id === selectedId) ? selectedId : (sections[0]?.id ?? '');

  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());
  const lockedRef = useRef(false);
  const lockTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(lockTimerRef.current), []);

  // Scroll-spy: highlight the topmost visible section in the sticky jump bar
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || sections.length === 0) return;
    const visible = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.sectionId;
          if (!id) continue;
          if (e.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        if (lockedRef.current) return;
        const first = sections.find((s) => visible.has(s.id));
        if (first) setSelectedId(first.id);
      },
      { root, rootMargin: '-8% 0px -65% 0px', threshold: 0 },
    );
    for (const s of sections) {
      const el = sectionRefs.current.get(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [sections]);

  // Keep active jump chip visible in horizontal nav strip
  useEffect(() => {
    const chip = chipRefs.current.get(activeId);
    chip?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [activeId]);

  const jumpTo = (id: string) => {
    setSelectedId(id);
    lockedRef.current = true;
    window.clearTimeout(lockTimerRef.current);
    lockTimerRef.current = window.setTimeout(() => {
      lockedRef.current = false;
    }, 420);
    const scroller = scrollRef.current;
    const target = sectionRefs.current.get(id);
    if (!scroller || !target) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = Math.max(0, scroller.scrollTop + target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8);
    scroller.scrollTo({
      top,
      behavior: reduced ? 'auto' : 'smooth',
    });
  };

  const pickItem = (item: GalleryCardItem) => {
    haptic('tap');
    playSound('shopPop');
    if (item.type === 'app') {
      onPickApp();
      return;
    }
    if (item.type === 'birthdayPerson') {
      onPickBirthdayPerson(item.size);
      return;
    }
    if (item.type === 'routeMap') {
      onPickRouteMap(item.size);
      return;
    }
    if (item.type === 'miniapp' && item.miniAppId) {
      addMiniAppWidget(item.miniAppId, item.size, pageId);
    } else {
      addWidget(item.type, item.size, pageId);
    }
    smoothClose();
  };

  return (
    <div className="dash-gallery dg">
      <div className="dash-gallery-head">
        <div className="dg-head-title">
          <h2>{t('dashboard.gallery')}</h2>
          <span className="dg-head-hint muted">{t('dashboard.galleryTapToAdd')}</span>
        </div>
        <button className="btn" onClick={smoothClose}>
          {t('common.close')}
        </button>
      </div>

      <nav className="dg-nav" aria-label={t('dashboard.galleryJump')}>
        <div className="dg-nav-track">
          {sections.map((sec) => (
            <button
              key={sec.id}
              ref={(el) => {
                if (el) chipRefs.current.set(sec.id, el);
                else chipRefs.current.delete(sec.id);
              }}
              type="button"
              className={`dg-chip ${sec.id === activeId ? 'on' : ''}`}
              aria-current={sec.id === activeId ? 'location' : undefined}
              onClick={() => jumpTo(sec.id)}
            >
              <span className="dg-chip-icon" aria-hidden>
                <GlyphIcon glyph={sec.icon} name={sec.iconName} />
              </span>
              <span>{sec.title}</span>
            </button>
          ))}
        </div>
      </nav>

      <div className="dg-scroll" ref={scrollRef}>
        <DashCtx.Provider value={previewData}>
          {sections.map((sec) => (
            <section
              key={sec.id}
              data-section-id={sec.id}
              ref={(el) => {
                if (el) sectionRefs.current.set(sec.id, el);
                else sectionRefs.current.delete(sec.id);
              }}
              className="dg-section"
              aria-labelledby={`dg-sec-${sec.id}`}
            >
              <header className="dg-sec-head">
                <span className="dg-sec-icon" aria-hidden>
                  <GlyphIcon glyph={sec.icon} name={sec.iconName} />
                </span>
                <h3 id={`dg-sec-${sec.id}`}>{sec.title}</h3>
              </header>
              <div className="dg-grid">
                {sec.items.map((item) => {
                  const Comp = WIDGET_COMPONENTS[item.type];
                  const dims = frameDims(item.size);
                  const sizeInfo = SIZES[item.size];
                  const def = widgetDef(item.type);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`dg-card dg-size-${item.size}`}
                      aria-label={`${item.title} (${sizeInfo.label}, ${sizeInfo.w}×${sizeInfo.h})`}
                      title={def?.description}
                      onClick={() => pickItem(item)}
                    >
                      <div className="dg-stage" style={{ '--fw': `${dims.w}px`, '--fh': `${dims.h}px` } as CSSProperties} aria-hidden>
                        <div className={`dw dw-${item.type} size-${item.size} dg-frame`} data-size={item.size}>
                          {/* Same size container as on the dashboard: widgets measure themselves in cqw/cqh. */}
                          <div className="dw-inner">
                            <Comp size={item.size} widget={item.previewWidget} />
                          </div>
                        </div>
                      </div>
                      <div className="dg-card-foot">
                        <span className="dg-card-name">{item.title}</span>
                        <span className="dg-card-size">
                          {sizeInfo.w}×{sizeInfo.h}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </DashCtx.Provider>
      </div>
    </div>
  );
}
