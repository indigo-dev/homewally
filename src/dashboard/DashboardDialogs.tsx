import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AppPicker } from '../apps/AppPicker';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { sortBirthdaysUpcoming, useBirthdays } from '../lib/birthdays';
import { useToday } from '../lib/clock';
import {
  addAppTile,
  addBirthdayPersonWidget,
  addRouteMapWidget,
  pageTitle,
  SIZES,
  widgetDef,
  type DashboardPage,
  type WidgetInstance,
  type WidgetSize,
} from '../lib/dashboard';
import { fmt } from '../lib/dates';
import { useDeparturesStore } from '../lib/departures';
import { useMiniApps } from '../modules/miniAppsStore';
import { WidgetGalleryBody } from './WidgetGallery';

/** footprint of a widget size, drawn in a 3×2 grid */
export function SizeGlyph({ size }: { size: WidgetSize }) {
  const { w, h } = SIZES[size];
  return (
    <span className="size-glyph" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <i key={i} className={i % 3 < w && Math.floor(i / 3) < h ? 'on' : ''} />
      ))}
    </span>
  );
}

const MENU_W = 250;
const MENU_CLOSE_MS = 140;

/** pick one of the sizes the widget offers – shown next to the size button, outside the wiggling grid */
export function SizeMenu({
  destinations,
  onTransfer,
  onSelectRoute,
  onClockPlain,
  widget,
  anchor,
  onPick,
  onClose,
}: {
  destinations: DashboardPage[];
  onTransfer: (id: string) => void;
  onSelectRoute?: (routeId?: string) => void;
  onClockPlain: (plain: boolean) => void;
  widget: WidgetInstance;
  anchor: DOMRect;
  onPick: (s: WidgetSize) => void;
  onClose: () => void;
}) {
  const miniApps = useMiniApps();
  const { routes: allRoutes } = useDeparturesStore();
  const roadRoutes = useMemo(
    () => (widget.type === 'routeMap' ? allRoutes.filter((r) => r.mode !== 'transit') : []),
    [allRoutes, widget.type],
  );
  const def = widgetDef(widget.type);
  const extSpec =
    widget.type === 'miniapp' ? miniApps.installed.find((m) => m.manifest.id === widget.miniAppId)?.manifest.widget : undefined;
  const sizes = extSpec?.sizes.length ? extSpec.sizes : def.sizes;
  const routeExtraH = roadRoutes.length > 0 ? 44 + (roadRoutes.length + 1) * 48 : 0;
  const dayLine = widget.type === 'clock' && widget.size === 'm';
  const height = Math.min(
    window.innerHeight - 16,
    44 + sizes.length * 54 + routeExtraH + (dayLine ? 54 : 0) + (destinations.length ? 44 + destinations.length * 48 : 0),
  );
  const below = anchor.bottom + 8 + height < window.innerHeight;
  const top = below ? anchor.bottom + 8 : Math.max(8, anchor.top - 8 - height);
  const left = Math.min(window.innerWidth - MENU_W - 8, Math.max(8, anchor.right - MENU_W));
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const trigger = document.activeElement;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const requestClose = useCallback(
    (after?: () => void) => {
      if (closeTimer.current !== undefined) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        after?.();
        onClose();
        return;
      }
      setClosing(true);
      closeTimer.current = window.setTimeout(() => {
        after?.();
        onClose();
      }, MENU_CLOSE_MS);
    },
    [onClose],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && requestClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  return (
    <>
      <div className="size-menu-backdrop" onPointerDown={() => requestClose()} />
      <div
        className={`size-menu ${closing ? 'closing' : ''}`}
        ref={menuRef}
        role="menu"
        onKeyDown={(e) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab'].includes(e.key)) return;
          e.preventDefault();
          const items = Array.from(e.currentTarget.querySelectorAll('button'));
          const index = items.indexOf(e.target as HTMLButtonElement);
          const delta = e.key === 'ArrowUp' || e.shiftKey ? -1 : 1;
          const target = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + delta + items.length) % items.length;
          items[target]?.focus();
        }}
        aria-label={t('dashboard.sizeOf', { title: def.title })}
        style={{ top, left, maxHeight: `calc(100dvh - ${top + 8}px)`, '--origin': below ? 'top right' : 'bottom right' } as CSSProperties}
      >
        <div className="size-menu-title">{t('dashboard.sizeTitle', { title: def.title })}</div>
        {sizes.map((s) => (
          <button
            key={s}
            role="menuitemradio"
            aria-checked={widget.size === s}
            className={`size-opt ${widget.size === s ? 'on' : ''}`}
            onClick={() => requestClose(() => onPick(s))}
          >
            <span className="size-opt-glyph">
              <SizeGlyph size={s} />
            </span>
            <span className="size-opt-label">{SIZES[s].label}</span>
            <span className="size-opt-dim">
              {SIZES[s].w} × {SIZES[s].h}
            </span>
          </button>
        ))}
        {dayLine && (
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={!widget.plain}
            className="size-opt size-toggle"
            onClick={() => onClockPlain(!widget.plain)}
          >
            <span className="size-opt-label">{t('dashboard.dayLineToggle')}</span>
            <span className="size-opt-dim">{t(widget.plain ? 'dashboard.off' : 'dashboard.on')}</span>
          </button>
        )}
        {roadRoutes.length > 0 && onSelectRoute && (
          <>
            <div className="size-menu-title">{t('departures.pickRouteMenuTitle')}</div>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!widget.routeId}
              className={`size-opt ${!widget.routeId ? 'on' : ''}`}
              onClick={() => requestClose(() => onSelectRoute(undefined))}
            >
              <span className="size-opt-label">{t('departures.pickRouteAuto')}</span>
            </button>
            {roadRoutes.map((r) => (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={widget.routeId === r.id}
                className={`size-opt ${widget.routeId === r.id ? 'on' : ''}`}
                key={r.id}
                onClick={() => requestClose(() => onSelectRoute(r.id))}
              >
                <span className="size-opt-label">
                  {r.icon} {r.label}
                </span>
              </button>
            ))}
          </>
        )}
        {destinations.length > 0 && (
          <>
            <div className="size-menu-title">{t('dashboard.moveToPage')}</div>
            {destinations.map((p) => (
              <button
                type="button"
                className="size-opt dash-transfer"
                role="menuitem"
                key={p.id}
                onClick={() => requestClose(() => onTransfer(p.id))}
              >
                {pageTitle(p)}
              </button>
            ))}
          </>
        )}
      </div>
    </>
  );
}

export function Gallery({ pageId, onClose }: { pageId: string; onClose: () => void }) {
  // app tiles, person-pinned birthday countdowns & route maps: pick target first
  const [pickingApp, setPickingApp] = useState(false);
  const [pickingBdaySize, setPickingBdaySize] = useState<WidgetSize | null>(null);
  const [pickingRouteSize, setPickingRouteSize] = useState<WidgetSize | null>(null);
  const { routes } = useDeparturesStore();
  const roadRoutes = useMemo(() => routes.filter((r) => r.mode !== 'transit'), [routes]);
  if (pickingApp)
    return (
      <AppPicker
        onClose={() => setPickingApp(false)}
        onPick={(app) => {
          addAppTile(app, pageId);
          onClose();
        }}
      />
    );
  if (pickingBdaySize)
    return (
      <BirthdayPersonPicker
        onClose={() => setPickingBdaySize(null)}
        onPick={(birthdayId) => {
          addBirthdayPersonWidget(birthdayId, pickingBdaySize, pageId);
          onClose();
        }}
      />
    );
  if (pickingRouteSize)
    return (
      <RouteWidgetPicker
        routes={roadRoutes}
        onClose={() => setPickingRouteSize(null)}
        onPick={(routeId) => {
          addRouteMapWidget(pickingRouteSize, routeId, pageId);
          onClose();
        }}
      />
    );
  return (
    <Modal onClose={onClose} layerClass="dash-gallery-backdrop" label={t('dashboard.gallery')}>
      <WidgetGalleryBody
        pageId={pageId}
        onPickApp={() => setPickingApp(true)}
        onPickBirthdayPerson={(size) => setPickingBdaySize(size)}
        onPickRouteMap={(size) => {
          if (roadRoutes.length === 0) {
            addRouteMapWidget(size, undefined, pageId);
            onClose();
          } else {
            setPickingRouteSize(size);
          }
        }}
        onClose={onClose}
      />
    </Modal>
  );
}

function RouteWidgetPicker({
  routes,
  onPick,
  onClose,
}: {
  routes: ReturnType<typeof useDeparturesStore>['routes'];
  onPick: (routeId?: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} label={t('departures.pickRouteTitle')}>
      <div className="modal bday-picker">
        <div className="event-editor-head">
          <h2>🗺️ {t('departures.pickRouteTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="bday-picker-list">
          <button type="button" className="bday-picker-row" onClick={() => onPick(undefined)}>
            <span className="bday-picker-name">
              <strong>{t('departures.pickRouteAuto')}</strong>
              <small className="muted">{t('departures.pickRouteAutoHint')}</small>
            </span>
          </button>
          {routes.map((r) => (
            <button key={r.id} type="button" className="bday-picker-row" onClick={() => onPick(r.id)}>
              <span className="bday-picker-name">
                <strong>
                  {r.icon} {r.label}
                </strong>
                <small className="muted">
                  {r.from.name} → {r.to.name}
                </small>
              </span>
              <span className="bday-picker-days">{t(`departures.modes.${r.mode}`)}</span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function BirthdayPersonPicker({ onPick, onClose }: { onPick: (birthdayId: string) => void; onClose: () => void }) {
  const { birthdays } = useBirthdays();
  const today = useToday();
  const sorted = useMemo(() => sortBirthdaysUpcoming(birthdays, today), [birthdays, today]);
  return (
    <Modal onClose={onClose} label={t('birthdays.pickPersonTitle')}>
      <div className="modal bday-picker">
        <div className="event-editor-head">
          <h2>🎯 {t('birthdays.pickPersonTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        {sorted.length === 0 ? (
          <p className="muted">{t('birthdays.pickPersonEmpty')}</p>
        ) : (
          <div className="bday-picker-list">
            {sorted.map((u) => (
              <button key={u.birthday.id} type="button" className="bday-picker-row" onClick={() => onPick(u.birthday.id)}>
                <span className="bday-picker-name">
                  <strong>{u.birthday.name}</strong>
                  <small className="muted">
                    {fmt(u.date, { day: 'numeric', month: 'long' })}
                    {u.age !== undefined ? ` · ${t('birthdays.turnsAge', { age: u.age })}` : ''}
                  </small>
                </span>
                <span className="bday-picker-days">
                  {u.isToday ? t('birthdays.today') : t('birthdays.inDaysShort', { n: u.daysUntil })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
