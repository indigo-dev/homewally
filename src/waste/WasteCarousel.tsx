import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { MoreDots } from '../components/Icon';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { canMarkWaste, parseYmd, wasteBinBodyColor, wasteCountdown, wasteStatus, type WasteCollection, type WasteDay } from '../lib/waste';
import { useLifeSign } from '../lib/useLifeSign';
import { useStore } from '../store';
import { WasteBinSvg, type WasteLife } from './WasteBinSvg';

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

/** Mostly just the lid, now and then two eyes, very rarely the tentacle. */
function pickLife(): { life: WasteLife; place: number } {
  const roll = Math.random();
  return { life: roll < 0.55 ? 'lid' : roll < 0.9 ? 'eyes' : 'tentacle', place: Math.random() };
}

const LID_OPEN_MS = 1100;
const PEEK_MS = 2600;

/** The large bin of the current day: a tap opens the lid, and sometimes someone is at home. */
function LiveBin({ col, life, rolling, onRolled }: { col: WasteCollection; life?: WasteLife; rolling: boolean; onRolled: () => void }) {
  const { settings } = useStore();
  const [tapped, setTapped] = useState<WasteLife | 'open' | null>(null);
  const timer = useRef(0);
  const taps = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const open = () => {
    haptic('tap');
    taps.current += 1;
    // Someone who keeps knocking gets an answer on the third tap.
    const answer = settings.surprises && taps.current % 3 === 0;
    const next = answer ? (taps.current % 9 === 0 ? 'tentacle' : 'eyes') : 'open';
    window.clearTimeout(timer.current);
    setTapped(next);
    timer.current = window.setTimeout(() => setTapped(null), answer ? PEEK_MS : LID_OPEN_MS);
  };
  return (
    <WasteBinSvg
      {...col.bin}
      bodyColor={wasteBinBodyColor(col.bin)}
      size={210}
      putOut={col.putOut}
      life={tapped ?? life}
      className={rolling ? 'is-rolling' : ''}
      onClick={() => {
        if (tapped === null || tapped === 'open') open();
      }}
      onRolled={onRolled}
    />
  );
}

// Keep rows stationary when a check changes. Re-evaluate the open-first order on entry.
function DayBins({ day, today, current, assign, toggle, shift }: Actions & { day: WasteDay; today: Date; current: boolean }) {
  const { memberById } = useStore();
  const [outside] = useState(() => new Set(day.list.filter((c) => c.putOut).map((c) => c.bin.id)));
  const rows = [...day.list].sort((a, b) => Number(outside.has(a.bin.id)) - Number(outside.has(b.bin.id)));
  const [rolling, setRolling] = useState<string | null>(null);
  // Only bins still at home stir, and only one of them at a time.
  const atHome = rows.filter((c) => !c.putOut);
  const sign = useLifeSign(current && atHome.length > 0, pickLife);
  const stirring = sign && atHome[Math.floor(sign.place * atHome.length)]?.bin.id;
  return (
    <div className="waste-items">
      {rows.map((c) => {
        const { bin } = c;
        const member = assign && bin.memberId ? memberById.get(bin.memberId) : undefined;
        const canToggle = canMarkWaste(today, c.date, c.putOut);
        return (
          <div key={bin.id} className="waste-item">
            <LiveBin
              col={c}
              life={sign && stirring === bin.id ? sign.life : undefined}
              rolling={rolling === bin.id}
              onRolled={() => setRolling(null)}
            />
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
                  onClick={() => {
                    setRolling(c.putOut ? null : bin.id);
                    toggle(c);
                  }}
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
                {canToggle ? <MoreDots /> : t('waste.shift')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function WasteCarousel({ days, index, today, select, openList, ...actions }: DaysProps & Actions & { openList: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const drag = useRef<{ id: number; startX: number; startScroll: number; moved: boolean } | null>(null);
  const animRaf = useRef(0);
  const visualRaf = useRef(0);
  const scrollSettle = useRef(0);
  const programmatic = useRef(false);
  const indexRef = useRef(index);
  const syncedIndex = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const cardTargetScroll = useCallback((i: number) => {
    const el = track.current;
    const card = cards.current[i];
    if (!el || !card) return 0;
    return Math.max(0, card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2);
  }, []);

  const syncVisuals = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const reduced = prefersReducedMotion();
    const center = el.scrollLeft + el.clientWidth / 2;
    const sample = cards.current[0];
    const stride = sample ? Math.max(180, sample.offsetWidth + 8) : 320;
    for (let i = 0; i < days.length; i++) {
      const card = cards.current[i];
      if (!card) continue;
      if (reduced) {
        const isCurrent = i === indexRef.current;
        card.style.setProperty('--waste-scale', isCurrent ? '1' : '0.8');
        card.style.setProperty('--waste-bin-scale', isCurrent ? '1' : '0.84');
        card.style.setProperty('--waste-opacity', isCurrent ? '1' : '0.52');
        continue;
      }
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const norm = Math.min(1, Math.abs(cardCenter - center) / stride);
      card.style.setProperty('--waste-scale', (1 - 0.22 * norm).toFixed(4));
      card.style.setProperty('--waste-bin-scale', (1 - 0.16 * norm).toFixed(4));
      card.style.setProperty('--waste-opacity', (1 - 0.5 * norm).toFixed(4));
    }
  }, [days.length]);

  const stopAnim = useCallback(() => {
    if (animRaf.current) {
      cancelAnimationFrame(animRaf.current);
      animRaf.current = 0;
    }
  }, []);

  const scrollToCard = useCallback(
    (targetIdx: number, instant = false) => {
      const el = track.current;
      if (!el || targetIdx < 0 || targetIdx >= days.length) return;
      stopAnim();
      const target = cardTargetScroll(targetIdx);
      if (instant || prefersReducedMotion() || Math.abs(el.scrollLeft - target) < 1) {
        programmatic.current = true;
        el.scrollLeft = target;
        syncVisuals();
        window.requestAnimationFrame(() => {
          programmatic.current = false;
        });
        return;
      }
      const from = el.scrollLeft;
      const delta = target - from;
      const duration = Math.min(440, Math.max(240, Math.abs(delta) * 0.55));
      const t0 = performance.now();
      programmatic.current = true;
      el.style.scrollSnapType = 'none';
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        // smooth ease-out quintic
        const eased = 1 - (1 - p) ** 4;
        el.scrollLeft = from + delta * eased;
        syncVisuals();
        if (p < 1) {
          animRaf.current = requestAnimationFrame(tick);
        } else {
          animRaf.current = 0;
          el.scrollLeft = target;
          el.style.scrollSnapType = '';
          programmatic.current = false;
          syncVisuals();
        }
      };
      animRaf.current = requestAnimationFrame(tick);
    },
    [cardTargetScroll, days.length, stopAnim, syncVisuals],
  );

  // Align track on initial mount and whenever index changes externally (sidebar, buttons, return)
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      syncedIndex.current = index;
      scrollToCard(index, true);
      return;
    }
    if (syncedIndex.current !== index) {
      syncedIndex.current = index;
      scrollToCard(index, false);
    }
  }, [index, scrollToCard]);

  // Keep centered on resize without fighting active drags
  useEffect(() => {
    const el = track.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!drag.current && !animRaf.current) {
        scrollToCard(indexRef.current, true);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollToCard]);

  // Native scroll handler: update 60fps scale/opacity and sync active index smoothly
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const findNearest = () => {
      const center = el.scrollLeft + el.clientWidth / 2;
      let best = indexRef.current;
      let bestDist = Infinity;
      for (let i = 0; i < days.length; i++) {
        const card = cards.current[i];
        if (!card) continue;
        const d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      return best;
    };
    const onScroll = () => {
      if (!visualRaf.current) {
        visualRaf.current = requestAnimationFrame(() => {
          visualRaf.current = 0;
          syncVisuals();
        });
      }
      if (programmatic.current) return;
      window.clearTimeout(scrollSettle.current);
      const nearest = findNearest();
      if (nearest !== syncedIndex.current) {
        syncedIndex.current = nearest;
        select(nearest);
      }
      scrollSettle.current = window.setTimeout(() => {
        const settled = findNearest();
        if (settled !== indexRef.current) {
          syncedIndex.current = settled;
          select(settled);
        }
      }, 90);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.clearTimeout(scrollSettle.current);
      if (visualRaf.current) cancelAnimationFrame(visualRaf.current);
      stopAnim();
    };
  }, [days.length, select, stopAnim, syncVisuals]);

  const step = useCallback(
    (direction: number) => {
      const next = indexRef.current + direction;
      if (days[next]) {
        syncedIndex.current = next;
        select(next);
        scrollToCard(next, false);
        haptic('tap');
      }
    },
    [days, scrollToCard, select],
  );

  // Mouse drag-to-scroll (touch uses native browser momentum & scroll-snap!)
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !e.isPrimary || e.button !== 0) return;
    const el = track.current;
    if (!el) return;
    stopAnim();
    programmatic.current = false;
    drag.current = { id: e.pointerId, startX: e.clientX, startScroll: el.scrollLeft, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = track.current;
    if (!d || !el || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      el.classList.add('dragging');
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    el.scrollLeft = d.startScroll - dx;
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = track.current;
    if (!d || !el || d.id !== e.pointerId) return;
    const moved = d.moved;
    const dx = e.clientX - d.startX;
    drag.current = null;
    el.classList.remove('dragging');
    if (moved) {
      const target = Math.abs(dx) > 48 ? Math.max(0, Math.min(days.length - 1, indexRef.current + (dx < 0 ? 1 : -1))) : indexRef.current;
      syncedIndex.current = target;
      if (target !== indexRef.current) select(target);
      scrollToCard(target, false);
    }
  };

  const lastWheel = useRef(-Infinity);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let total = 0;
    function wheel(e: WheelEvent) {
      const vertical = Math.abs(e.deltaY) > Math.abs(e.deltaX);
      const scroll = e.target instanceof Element ? e.target.closest('.waste-items') : null;
      if (e.ctrlKey || (vertical && scroll && scroll.scrollHeight > scroll.clientHeight)) return;
      if (!vertical) return; // let native horizontal trackpad scroll glide smoothly
      e.preventDefault();
      if (performance.now() - lastWheel.current < 320) return;
      total += e.deltaY;
      if (Math.abs(total) < 32 && e.deltaMode === 0) return;
      step(Math.sign(total));
      total = 0;
      lastWheel.current = performance.now();
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [step]);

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
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClickCapture={(e) => {
            if (e.detail && drag.current?.moved) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          {days.map((day, i) => {
            const { date, list } = day;
            const current = i === index;
            return (
              <article
                key={date}
                ref={(el) => {
                  cards.current[i] = el;
                }}
                className={'waste-day ' + (current ? 'current' : 'peek') + (list.length > 1 ? ' multi' : '')}
                aria-current={current ? 'date' : undefined}
                onClickCapture={(e) => {
                  if (!current) {
                    e.preventDefault();
                    e.stopPropagation();
                    syncedIndex.current = i;
                    select(i);
                    scrollToCard(i, false);
                    haptic('tap');
                  }
                }}
              >
                <header aria-live={current ? 'polite' : undefined}>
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
                <DayBins day={day} today={today} current={current} {...actions} />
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
          <button
            className="btn waste-return"
            type="button"
            onClick={() => {
              syncedIndex.current = 0;
              select(0);
              scrollToCard(0, false);
            }}
          >
            {t('waste.return')}
          </button>
        )}
      </div>
    </div>
  );
}
