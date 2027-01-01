import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../../components/Modal';
import { t } from '../../i18n';
import { stop, useDash } from './shared';

export function CalendarPreview({
  title,
  children,
  full,
  layout = '',
}: {
  title: string;
  /** a function gets the opener of the dialog with all entries */
  children: ReactNode | ((openAll: () => void) => ReactNode);
  /** content of the dialog when the widget itself only shows a summary */
  full?: ReactNode;
  layout?: string;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState('');
  const [open, setOpen] = useState(false);
  const { preview } = useDash();
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const grid = el.firstElementChild!;
    const measure = () => {
      const bottom = el.getBoundingClientRect().bottom - 6;
      const rows = Array.from(grid.querySelectorAll<HTMLElement>('.dw-fam,.dw-event,.dw-group-label,.dw-none,.dw-tasks')).filter(
        (row) => !row.closest('.dw-later'),
      );
      const reserve = rows.some((row) => row.getBoundingClientRect().bottom > bottom + 0.5) ? 44 : 0;
      const hidden = [0, 0];
      for (const row of rows) {
        const hide = row.getBoundingClientRect().bottom > bottom - reserve + 0.5;
        row.style.visibility = hide ? 'hidden' : '';
        if (hide && row.matches('.dw-event,.dw-fam,.dw-tasks')) {
          hidden[row.closest('.dw-group:nth-child(2)') ? 1 : 0] += Number(row.dataset.count ?? 1);
          const label = row.previousElementSibling;
          if (label instanceof HTMLElement && label.matches('.dw-group-label')) label.style.visibility = 'hidden';
        }
      }
      // Later days only fill free space: whole days, in order, and never at the cost of today and tomorrow.
      let room = reserve === 0;
      for (const day of grid.querySelectorAll<HTMLElement>('.dw-later')) {
        room &&= day.getBoundingClientRect().bottom <= bottom + 0.5;
        day.style.visibility = room ? '' : 'hidden';
      }
      setMore(
        grid.querySelector('.dw-fam')
          ? hidden[0]
            ? t('calendar.morePeople', { n: hidden[0] })
            : ''
          : [hidden[0] && `+${hidden[0]} ${t('common.today')}`, hidden[1] && `+${hidden[1]} ${t('common.tomorrow')}`]
              .filter(Boolean)
              .join(' · '),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [children]);
  const content = typeof children === 'function' ? children(() => setOpen(true)) : children;
  return (
    <div className="dw-body dw-cal-preview" ref={body}>
      <div className={`dw-cal-grid ${layout}`}>{content}</div>
      {more && (
        <button
          className="dw-cal-more"
          disabled={!!preview}
          onClick={(e) => {
            stop(e);
            setOpen(true);
          }}
        >
          {more}
        </button>
      )}
      {open &&
        createPortal(
          <div onClick={stop} onPointerDown={stop}>
            <Modal label={title} onClose={() => setOpen(false)}>
              <div className="modal dw-cal-all">
                <h2>{title}</h2>
                <div className="dw-cal-grid">{full ?? content}</div>
                <button className="btn" onClick={() => setOpen(false)}>
                  {t('common.close')}
                </button>
              </div>
            </Modal>
          </div>,
          document.body,
        )}
    </div>
  );
}
