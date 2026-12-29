import { useIsPhone } from '../lib/hooks';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { haptic } from '../lib/haptics';
import { Icon, type IconName } from './Icon';
import { tabScrollLeft } from './frameLayout';
import { ToolbarExtras } from './ToolbarExtras';

function updateEdges(list: HTMLElement) {
  list.classList.toggle('more-left', list.scrollLeft > 1);
  list.classList.toggle('more-right', list.scrollWidth - list.clientWidth - list.scrollLeft > 1);
}

export interface ViewTabOption<T extends string> {
  id: T;
  label: string;
  content?: ReactNode;
}

/**
 * Shared Wapp function-tab switcher (DESIGN_SYSTEM §2):
 * - Unified across tablet and phone: elevated neutral sliding segment on a calm track (independent of style accent & person colour),
 *   with compact padding and horizontal scroll when needed on narrow phones.
 * Default start view is determined by feature/view ordering in Settings rather than long-press.
 */
export function ViewTabs<T extends string>({
  options,
  value,
  ariaLabel,
  className = 'vtabs',
  onChange,
}: {
  options: readonly ViewTabOption<T>[];
  value: T;
  ariaLabel?: string;
  className?: string;
  onChange: (next: T) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef(new Map<T, HTMLButtonElement>());
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const [ready, setReady] = useState(false);

  const measure = () => {
    const list = listRef.current;
    const btn = btnRefs.current.get(value);
    if (!list || !btn) {
      setThumb(null);
      return;
    }
    const left = btn.offsetLeft;
    const width = btn.offsetWidth;
    const scroll = tabScrollLeft(list.scrollLeft, list.clientWidth, list.scrollWidth, left, width);
    if (Math.abs(list.scrollLeft - scroll) > 0.5) list.scrollLeft = scroll;
    updateEdges(list);
    setThumb((cur) => (cur && cur.left === left && cur.width === width ? cur : { left, width }));
  };

  const optionsKey = options.map((o) => `${o.id}:${o.label}`).join('|');

  useLayoutEffect(() => {
    measure();
    // Enable glide animation only after first paint so initial render never jumps
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setReady(true)) : 0;
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') {
      return () => {
        if (raf) cancelAnimationFrame(raf);
      };
    }
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    btnRefs.current.forEach((button) => ro.observe(button));
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, optionsKey]);

  if (options.length === 0) return null;

  return (
    <div
      ref={listRef}
      onScroll={(e) => updateEdges(e.currentTarget)}
      className={`${className}${ready ? ' vtabs-ready' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {thumb && (
        <span className="vtabs-thumb" aria-hidden style={{ transform: `translateX(${thumb.left}px)`, width: `${thumb.width}px` }} />
      )}
      {options.map((opt) => (
        <button
          key={opt.id}
          ref={(el) => {
            if (el) btnRefs.current.set(opt.id, el);
            else btnRefs.current.delete(opt.id);
          }}
          type="button"
          role="tab"
          aria-selected={value === opt.id}
          className={`vtabs-btn ${value === opt.id ? 'active' : ''}`}
          onClick={() => {
            if (value === opt.id) return;
            haptic('tap');
            onChange(opt.id);
          }}
        >
          {opt.content ?? opt.label}
        </button>
      ))}
    </div>
  );
}

export interface WappPrimaryAction {
  /** Visible text on tablets (must NOT start with '+' if `icon` is `'wappPlus'`, or keep clean verb). */
  label: string;
  /** Accessible name used on mobile icon-only button (e.g. "Neue Aufgabe" vs bottom nav "Wapp hinzufügen"). */
  ariaLabel?: string;
  icon?: IconName;
  onClick: () => void;
  disabled?: boolean;
}

/**
 * Shared second row below ModuleHeader (DESIGN_SYSTEM §2):
 * - Left: ViewTabs (omitted automatically when <= 1 function).
 * - Right: optional subtle secondary action + at most one highlighted primary action (icon + text on tablet, compact 44×44 icon button on phone).
 */
export function WappToolbar<T extends string>({
  inHeader = false,
  forceExtrasMenu = false,
  tabs,
  value,
  ariaLabel,
  onChange,
  secondary,
  search,
  primary,
  className = '',
}: {
  inHeader?: boolean;
  forceExtrasMenu?: boolean;
  tabs?: readonly ViewTabOption<T>[];
  value?: T;
  ariaLabel?: string;
  onChange?: (next: T) => void;
  secondary?: ReactNode;
  search?: ReactNode;
  primary?: WappPrimaryAction | null;
  className?: string;
}) {
  const narrowHeader = useIsPhone(1120);
  const showTabs = Boolean(tabs && tabs.length > 1 && value !== undefined && onChange);
  if (!showTabs && !secondary && !search && !primary) return null;

  const cleanLabel = primary ? primary.label.replace(/^\+\s*/, '') : '';
  const iconName = primary?.icon ?? 'wappPlus';

  return (
    <div className={inHeader ? 'header-actions' : `wapp-toolbar ${className}`.trim()}>
      {showTabs && tabs && value !== undefined && onChange && (
        <ViewTabs options={tabs} value={value} ariaLabel={ariaLabel} onChange={onChange} />
      )}
      <div className="wapp-toolbar-actions">
        {search}
        {secondary && (
          <ToolbarExtras key={value} forceMenu={forceExtrasMenu || (inHeader && narrowHeader)}>
            {secondary}
          </ToolbarExtras>
        )}
        {primary && (
          <button
            type="button"
            className="btn primary wapp-primary-btn"
            aria-label={primary.ariaLabel ?? cleanLabel}
            disabled={primary.disabled}
            onClick={primary.onClick}
          >
            <Icon name={iconName} className="wapp-primary-icon" />
            <span className="wapp-primary-label">{cleanLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
