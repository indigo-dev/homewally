import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { canMarkWaste, parseYmd, wasteBinBodyColor, wasteCountdown, wasteStatus, type WasteCollection, type WasteDay } from '../lib/waste';
import { useStore } from '../store';
import { WasteBinSvg } from './WasteBinSvg';

interface DaysProps {
  days: WasteDay[];
  index: number;
  today: Date;
  select: (index: number) => void;
}

interface Actions {
  assign: boolean;
  toggle: (col: WasteCollection) => void;
  shift: (col: WasteCollection) => void;
}

function Bin({ col, size }: { col: WasteCollection; size: number }) {
  return <WasteBinSvg {...col.bin} bodyColor={wasteBinBodyColor(col.bin)} size={size} putOut={col.putOut} />;
}

export function WasteList({ days, index, today, select }: DaysProps) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const row = active.current;
    if (!row) return;
    const reveal = () =>
      row.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    const observer = new ResizeObserver(reveal);
    observer.observe(row);
    if (row.parentElement) observer.observe(row.parentElement);
    return () => observer.disconnect();
  }, [index, days]);
  return (
    <div className="waste-dates">
      {days.map(({ date, list, out }, i) => (
        <button
          type="button"
          className="waste-date-row"
          key={date}
          ref={i === index ? active : null}
          aria-current={i === index ? 'date' : undefined}
          onClick={() => select(i)}
        >
          <span className="waste-minis">
            {list.slice(0, 2).map((c) => (
              <Bin key={c.bin.id} col={c} size={38} />
            ))}
          </span>
          <span>
            <strong>{list.map((c) => c.bin.name).join(' · ')}</strong>
            <span className="muted small">
              {fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' })}
              {list.length > 1 && ' · ' + t('waste.progress', { count: out, total: list.length })}
            </span>
          </span>
          <span className="muted small">{i === 0 && index !== 0 ? <b>{t('waste.nextCollection')}</b> : wasteCountdown(today, date)}</span>
        </button>
      ))}
    </div>
  );
}

// Keep rows stationary when a check changes. Re-evaluate the open-first order on entry.
function DayBins({ day, today, assign, toggle, shift }: Actions & { day: WasteDay; today: Date }) {
  const { memberById } = useStore();
  const [outside] = useState(() => new Set(day.list.filter((c) => c.putOut).map((c) => c.bin.id)));
  const rows = [...day.list].sort((a, b) => Number(outside.has(a.bin.id)) - Number(outside.has(b.bin.id)));
  return (
    <div className="waste-items">
      {rows.map((c) => {
        const { bin } = c;
        const member = assign && bin.memberId ? memberById.get(bin.memberId) : undefined;
        const canToggle = canMarkWaste(today, c.date, c.putOut);
        return (
          <div key={bin.id} className="waste-item">
            <Bin col={c} size={170} />
            <div className="waste-details">
              <strong>{bin.name}</strong>
              {member && (
                <span className="waste-person-tag">
                  <Avatar member={member} size={20} ring={false} />
                  <span>{member.name}</span>
                </span>
              )}
              {c.shiftedFrom && (
                <span className="small">
                  {t('waste.shiftedBadge')} · {fmt(parseYmd(c.shiftedFrom), { day: 'numeric', month: 'short' })}
                </span>
              )}
              {bin.notes && (
                <span className="muted small waste-note" title={bin.notes}>
                  {bin.notes}
                </span>
              )}
            </div>
            <div className="waste-actions">
              {canToggle && (
                <button
                  type="button"
                  className={'btn waste-check ' + (c.putOut ? 'done' : 'primary')}
                  aria-pressed={c.putOut}
                  aria-label={bin.name + ' · ' + t(c.putOut ? 'waste.putOutDone' : 'waste.markPutOut')}
                  onClick={() => toggle(c)}
                >
                  {c.putOut ? '✓ ' + t('waste.putOutDone') : t('waste.markPutOut')}
                </button>
              )}
              <button
                type="button"
                className="btn waste-more"
                onClick={() => shift(c)}
                aria-label={t('waste.shift') + ' · ' + bin.name}
                title={t('waste.shift')}
              >
                {canToggle ? '•••' : t('waste.shift')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WasteCarousel({ days, index, today, select, openList, ...actions }: DaysProps & Actions & { openList: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; width: number; offset: number } | null>(null);
  const frame = useRef(0);
  const swiped = useRef(false);
  function step(direction: number) {
    const next = index + direction;
    if (days[next]) {
      select(next);
      haptic('tap');
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    if (!swiped.current) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - start.y)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      swiped.current = true;
      e.currentTarget.classList.add('dragging');
    }
    start.offset = Math.max(-start.width, Math.min(start.width, dx));
    const offset = days[index + Math.sign(-dx)] ? start.offset : start.offset * 0.15;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => track.current?.style.setProperty('--drag', offset + 'px'));
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(frame.current);
    e.currentTarget.classList.remove('dragging');
    e.currentTarget.style.removeProperty('--drag');
    if (e.type === 'pointerup' && Math.abs(start.offset) > Math.min(65, start.width * 0.16)) step(-Math.sign(start.offset));
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const lastWheel = useRef(-Infinity);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let total = 0;
    function wheel(e: WheelEvent) {
      const vertical = Math.abs(e.deltaY) > Math.abs(e.deltaX);
      const scroll = e.target instanceof Element ? e.target.closest('.waste-items') : null;
      if (e.ctrlKey || (vertical && scroll && scroll.scrollHeight > scroll.clientHeight)) return;
      e.preventDefault();
      if (performance.now() - lastWheel.current < 420) return;
      total += vertical ? e.deltaY : e.deltaX;
      if (Math.abs(total) < 36 && e.deltaMode === 0) return;
      const next = index + Math.sign(total);
      if (days[next]) select(next);
      total = 0;
      lastWheel.current = performance.now();
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [days, index, select]);
  return (
    <div
      className="waste-stage"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          step(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <div className="waste-deck">
        <div
          className="waste-track"
          ref={track}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            swiped.current = false;
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, offset: 0, width: e.currentTarget.clientWidth };
          }}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={(e) => {
            // Touch implicitly captures the child first. Its loss bubbles when the track takes over.
            if (e.target === e.currentTarget) end(e);
          }}
          onPointerLeave={(e) => {
            if (!swiped.current) end(e);
          }}
          onClickCapture={(e) => {
            if (e.detail && swiped.current) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          {[-1, 0, 1].map((pos) => {
            const day = days[index + pos];
            if (!day) return null;
            const { date, list } = day;
            return (
              <article
                key={date}
                className={'waste-day ' + (pos ? 'peek' : 'current') + (list.length > 1 ? ' multi' : '')}
                style={{ '--pos': pos } as CSSProperties}
              >
                {pos ? (
                  <button type="button" className="waste-peek" tabIndex={-1} onClick={() => step(pos)}>
                    <span className="waste-minis">
                      {list.slice(0, 2).map((c) => (
                        <Bin key={c.bin.id} col={c} size={88} />
                      ))}
                    </span>
                    <strong>{list.map((c) => c.bin.name).join(' · ')}</strong>
                    <span className="muted small">{fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  </button>
                ) : (
                  <>
                    <header aria-live="polite">
                      <strong className="waste-hcal-day-num">{wasteCountdown(today, date, true)}</strong>
                      <span className="muted">
                        {fmt(parseYmd(date), {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: parseYmd(date).getFullYear() === today.getFullYear() ? undefined : 'numeric',
                        })}
                      </span>
                      {list.length > 1 && <b className="small">{wasteStatus(day)}</b>}
                    </header>
                    <DayBins day={day} today={today} {...actions} />
                  </>
                )}
              </article>
            );
          })}
        </div>
      </div>
      <div className="waste-controls">
        <button className="btn" type="button" aria-label={t('waste.scrollLeft')} disabled={!index} onClick={() => step(-1)}>
          ‹
        </button>
        <span className="muted small">{t('waste.position', { count: index + 1, total: days.length })}</span>
        <button
          className="btn"
          type="button"
          aria-label={t('waste.scrollRight')}
          disabled={index === days.length - 1}
          onClick={() => step(1)}
        >
          ›
        </button>
        <button className="btn waste-all" type="button" onClick={openList}>
          {t('waste.allDates')}
        </button>
        {index > 0 && (
          <button className="btn waste-return" type="button" onClick={() => select(0)}>
            {t('waste.return')}
          </button>
        )}
      </div>
    </div>
  );
}
