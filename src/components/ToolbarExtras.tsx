import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { GlyphIcon } from './Icon';
import { menuInset } from './frameLayout';

/** Keep the original action buttons mounted, including their handlers and confirmation flows. */
export function ToolbarExtras({ children, forceMenu = false }: { children: ReactNode; forceMenu?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const items = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [measuredCompact, setCompact] = useState(false);
  const compact = forceMenu || measuredCompact;
  const [open, setOpen] = useState(false);
  const id = useId();

  useLayoutEffect(() => {
    const group = box.current?.parentElement;
    const row = group?.closest<HTMLElement>('.wapp-toolbar');
    const actions = items.current;
    if (forceMenu || !row || !group || !actions || open) return;
    const tabs = row.querySelector<HTMLElement>('.vtabs');
    const primary = row.querySelector<HTMLElement>('.wapp-primary-btn');
    const measure = () => {
      const last = tabs?.querySelector<HTMLElement>('.vtabs-btn:last-child');
      const gap = (el: HTMLElement) => parseFloat(getComputedStyle(el).columnGap) || 0;
      const tabWidth =
        tabs && last
          ? last.offsetLeft + last.offsetWidth + tabs.clientLeft * 2 + parseFloat(getComputedStyle(tabs).paddingRight) + gap(row)
          : 0;
      const primaryWidth = primary ? primary.offsetWidth + gap(group) : 0;
      setCompact(actions.childElementCount > 0 && tabWidth + actions.offsetWidth + primaryWidth > row.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(actions);
    if (primary) observer.observe(primary);
    tabs?.querySelectorAll('.vtabs-btn').forEach((tab) => observer.observe(tab));
    return () => observer.disconnect();
  }, [children, open, forceMenu]);

  useLayoutEffect(() => {
    const anchor = box.current;
    const panel = items.current;
    if (!open || !anchor || !panel) return;
    panel.style.right = menuInset(anchor.getBoundingClientRect().right, panel.offsetWidth, window.innerWidth) + 'px';
    panel.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    const outside = (e: Event) => {
      if (!anchor.contains(e.target as Node)) setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', close);
    return () => {
      panel.style.removeProperty('right');
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const dismiss = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  return (
    <div
      className={`wapp-extras${compact ? ' compact' : ''}${open ? ' open' : ''}`}
      ref={box}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      {compact && (
        <button
          className="icon-btn wapp-more"
          ref={trigger}
          type="button"
          aria-label={t('nav.moreActions')}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <GlyphIcon name="wappMore" glyph="…" />
        </button>
      )}
      <div
        id={id}
        className="wapp-extra-items"
        ref={items}
        inert={compact && !open}
        onClick={(e) => {
          if (open && (e.target as Element).closest('button')) dismiss();
        }}
      >
        {children}
      </div>
    </div>
  );
}
