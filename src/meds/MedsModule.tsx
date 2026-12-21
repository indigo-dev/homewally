import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useMinute, useToday } from '../lib/clock';
import { dayKey, fmt, fmtTime } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import {
  MED_SLOTS,
  medHistory,
  defaultMedFeature,
  visibleMedications,
  type MedLog,
  lowStockMeds,
  medCarouselDays,
  medColorOf,
  medIconOf,
  medShoppingItemId,
  newMedication,
  slotTimeOf,
  useMeds,
  visibleMedFeatures,
  type MedFeatureId,
  type MedSlot,
  type Medication,
} from '../lib/meds';
import { playSound } from '../lib/sounds';
import { addToShoppingSink, isItemOnShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { MedEditor } from './MedEditor';
import { MedIcon } from './MedIcon';
import './meds.css';

const SLOT_META: Record<MedSlot, { icon: string; color: string }> = {
  morning: { icon: '🌅', color: '#f59e0b' },
  noon: { icon: '☀️', color: '#0ea5e9' },
  evening: { icon: '🌆', color: '#8b5cf6' },
  night: { icon: '🌙', color: '#6366f1' },
};

const PAST_DAYS = 3;
const FUTURE_DAYS = 7;
const TODAY_INDEX = PAST_DAYS;
const CAROUSEL_ANIM_MS = 340;
const WHEEL_THRESHOLD = 36;
const WHEEL_COOLDOWN_MS = 240;

function stockRatio(med: Medication): number {
  if (!med.stock) return 1;
  const maxRef = Math.max(med.stock.lowThreshold * 4, 30, med.stock.remaining);
  return Math.max(0, Math.min(1, med.stock.remaining / maxRef));
}

function relativeDayBadge(offset: number): string | null {
  if (offset === 0) return t('common.today');
  if (offset === 1) return t('common.tomorrow');
  if (offset === -1) return t('meds.yesterday');
  if (offset < -1) return t('meds.daysAgo', { n: Math.abs(offset) });
  return t('dashboard.inDays', { n: offset });
}

/** Only this small part of the view changes when a scheduled time is reached. */
function MedicationHistory({ medications, logs, compact = false }: { medications: Medication[]; logs: MedLog[]; compact?: boolean }) {
  const now = useMinute();
  const { rows: historyDays, summary: adherence } = useMemo(() => medHistory(medications, logs, now), [medications, logs, now]);
  return compact ? (
    <div className="med-dots-card">
      <div className="med-dots-head">
        <span className="med-kicker">{t('meds.adherenceTitle')}</span>
        {adherence.pct !== null && <strong className="med-dots-pct">{adherence.pct} %</strong>}
      </div>
      <div className="med-dots-strip" aria-hidden>
        {[...historyDays].reverse().map((d) => {
          const state = d.total === 0 ? 'empty' : d.taken >= d.total ? 'ok' : d.taken > 0 ? 'part' : 'miss';
          return (
            <div
              key={dayKey(d.date)}
              className={`med-dot-col ${state}`}
              title={`${fmt(d.date, { day: 'numeric', month: 'short' })}: ${d.taken}/${d.total}`}
            >
              <i />
              <span>{fmt(d.date, { weekday: 'narrow' })}</span>
            </div>
          );
        })}
      </div>
    </div>
  ) : (
    <div className="med-history">
      <div className="med-hist-list">
        {historyDays.map((row) => {
          const complete = row.total > 0 && row.taken >= row.total;
          const pct = row.total > 0 ? Math.round((row.taken / row.total) * 100) : 0;
          return (
            <div key={dayKey(row.date)} className={`med-hist-row ${complete ? 'ok' : ''}`}>
              <span className="med-hist-day">{fmt(row.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              <span className="med-hist-bar" aria-hidden>
                <i style={{ width: `${pct}%` }} />
              </span>
              <span className="med-hist-val">
                {row.total > 0 ? `${row.taken}/${row.total}` : '–'}
                {row.prnCount > 0 && ` (+${row.prnCount})`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MedsModule({ initialSlot }: { initialSlot?: MedSlot }) {
  useLanguage();
  const { medications, logs, settings, upsert, remove, toggleActive, toggleDose, logPrn, refill } = useMeds();
  const { memberById, selectedIds, selectMembers, showAll } = useStore();
  const miniApps = useMiniApps();
  const hasShopping = useHasShoppingSink(true);
  const today = useToday();
  const todayKey = dayKey(today);

  const visibleFeatures = useMemo(() => visibleMedFeatures(settings), [settings]);
  const [activeTab, setTab] = useSessionTab<MedFeatureId>(
    'meds',
    defaultMedFeature(settings),
    visibleFeatures,
    initialSlot ? 'today' : undefined,
  );
  const [editing, setEditing] = useState<{ med: Medication; isNew: boolean } | null>(null);
  const [shopAddedIds, setShopAddedIds] = useState<string[]>([]);
  const [selectedPillboxSlot, setSelectedPillboxSlot] = useState<MedSlot | null>(initialSlot ?? null);
  const [doseToast, setDoseToast] = useState<{ medId: string; medName: string; slot: MedSlot; ymd: string; taken: boolean } | null>(null);
  const doseToastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(doseToastTimer.current), []);

  // Carousel refs & state (mirrors Waste horizontal snap carousel)
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const centerIdxRef = useRef(TODAY_INDEX);
  const animRafRef = useRef(0);
  const paintFrameRef = useRef<() => void>(() => {});
  const [activeIdx, setActiveIdx] = useState(TODAY_INDEX);

  const activeMemberIds = useMemo(() => effectiveMiniAppMemberIds(miniApps, 'meds', selectedIds), [miniApps, selectedIds]);
  const participants = miniApps.builtInMembers?.meds;
  const filteredMeds = useMemo(
    () => visibleMedications(medications, participants, activeMemberIds),
    [medications, participants, activeMemberIds],
  );
  // Old unassigned records stay editable under "All", outside the active schedule.
  const unassigned =
    participants?.length && participants.every((id) => activeMemberIds.has(id)) ? medications.filter((m) => !m.memberId) : [];
  const filterKey = JSON.stringify([todayKey, ...Array.from(activeMemberIds).sort()]);
  const [lastFilter, setLastFilter] = useState(filterKey);
  if (lastFilter !== filterKey) {
    setLastFilter(filterKey);
    setSelectedPillboxSlot(null);
    setDoseToast(null);
  }
  const defaultNewMemberId = activeMemberIds.size === 1 ? [...activeMemberIds][0] : undefined;

  const carouselDays = useMemo(() => medCarouselDays(filteredMeds, logs, today, PAST_DAYS, FUTURE_DAYS), [filteredMeds, logs, today]);
  const todayDay = carouselDays[TODAY_INDEX];
  const prnMeds = useMemo(() => filteredMeds.filter((m) => m.active && m.schedule.kind === 'prn'), [filteredMeds]);
  const lowMeds = useMemo(() => lowStockMeds(filteredMeds), [filteredMeds]);

  const takenToday = todayDay?.taken ?? 0;
  const totalToday = todayDay?.total ?? 0;
  const todayPct = totalToday > 0 ? Math.round((takenToday / totalToday) * 100) : 100;
  const ringCircumference = 2 * Math.PI * 34;
  const ringOffset = ringCircumference * (1 - todayPct / 100);

  const carouselDaysRef = useRef(carouselDays);
  useEffect(() => {
    carouselDaysRef.current = carouselDays;
  }, [carouselDays]);

  const cancelCarouselAnim = useCallback(() => {
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = 0;
    }
    const track = trackRef.current;
    if (track && track.style.scrollSnapType === 'none') {
      track.style.scrollSnapType = '';
    }
  }, []);

  const centerCard = useCallback(
    (idx: number, instant = false) => {
      const track = trackRef.current;
      const card = cardRefs.current[idx];
      if (!track || !card) return;
      cancelCarouselAnim();
      const targetLeft = Math.max(0, card.offsetLeft + card.offsetWidth / 2 - track.clientWidth / 2);
      const reduced = instant || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const startLeft = track.scrollLeft;
      const distance = targetLeft - startLeft;

      if (reduced || Math.abs(distance) < 1) {
        track.scrollLeft = targetLeft;
        paintFrameRef.current();
        centerIdxRef.current = idx;
        setActiveIdx(idx);
        return;
      }

      track.style.scrollSnapType = 'none';
      const startTime = performance.now();
      const step = (now: number) => {
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / CAROUSEL_ANIM_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        track.scrollLeft = startLeft + distance * eased;
        paintFrameRef.current();
        if (p < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = 0;
          track.scrollLeft = targetLeft;
          track.style.scrollSnapType = '';
          paintFrameRef.current();
          centerIdxRef.current = idx;
          setActiveIdx(idx);
        }
      };
      animRafRef.current = requestAnimationFrame(step);
    },
    [cancelCarouselAnim],
  );

  const stepCarousel = (dir: -1 | 1) => {
    const next = Math.max(0, Math.min(carouselDays.length - 1, centerIdxRef.current + dir));
    if (next === centerIdxRef.current) return;
    centerCard(next);
    haptic('tap');
  };

  useEffect(() => {
    if (activeTab !== 'today' || filteredMeds.length === 0) return;
    const track = trackRef.current;
    if (!track) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let centers: number[] = [];
    let stepPx = 380;
    let raf = 0;
    let settleTimer: number | undefined;
    let wheelAcc = 0;
    let lastWheelStep = 0;

    const measure = () => {
      const n = carouselDaysRef.current.length;
      centers = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        centers[i] = el ? el.offsetLeft + el.offsetWidth / 2 : 0;
      }
      if (n >= 2 && centers[1] > centers[0]) stepPx = centers[1] - centers[0];
      else if (cardRefs.current[0]) stepPx = Math.max(280, cardRefs.current[0].offsetWidth + 16);
    };

    const paintFrame = () => {
      raf = 0;
      const list = carouselDaysRef.current;
      const n = list.length;
      if (n === 0) return;
      if (centers.length !== n) measure();

      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;

      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const distPx = Math.abs(centers[i] - mid);
        if (distPx < bestDist) {
          bestDist = distPx;
          best = i;
        }
        const isPast = list[i]?.kind === 'past';
        if (reducedMotion) {
          el.style.transform = distPx < stepPx * 0.5 ? 'scale(1)' : 'scale(0.95)';
          const baseOp = distPx < stepPx * 0.5 ? 1 : 0.78;
          el.style.opacity = (isPast && distPx >= stepPx * 0.5 ? baseOp * 0.72 : baseOp).toFixed(3);
        } else {
          const d = Math.min(1.6, distPx / stepPx);
          const near = Math.min(1, d);
          const far = Math.max(0, d - 1);
          const scale = 1 - 0.08 * near - 0.03 * far;
          const baseOp = 1 - 0.24 * near - 0.12 * far;
          el.style.transform = `scale(${scale.toFixed(4)})`;
          el.style.opacity = (isPast && near > 0.35 ? baseOp * 0.78 : baseOp).toFixed(3);
        }
      }

      if (best !== centerIdxRef.current) {
        const prevEl = cardRefs.current[centerIdxRef.current];
        if (prevEl) prevEl.dataset.center = '0';
        const nextEl = cardRefs.current[best];
        if (nextEl) nextEl.dataset.center = '1';
        centerIdxRef.current = best;
      }
    };
    paintFrameRef.current = paintFrame;

    const scheduleSettle = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!animRafRef.current) {
          setActiveIdx((prev) => (prev === centerIdxRef.current ? prev : centerIdxRef.current));
        }
      }, 110);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paintFrame);
      scheduleSettle();
    };

    const onWheel = (ev: WheelEvent) => {
      // Only hijack horizontal wheel gestures so vertical page scrolling down to Plan & Stock stays natural!
      if (Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return;
      if (Math.abs(ev.deltaX) < 1) return;
      ev.preventDefault();
      const now = performance.now();
      if (now - lastWheelStep < WHEEL_COOLDOWN_MS) return;
      wheelAcc += ev.deltaX;
      if (Math.abs(wheelAcc) >= WHEEL_THRESHOLD) {
        const dir: -1 | 1 = wheelAcc > 0 ? 1 : -1;
        wheelAcc = 0;
        lastWheelStep = now;
        const n = carouselDaysRef.current.length;
        const next = Math.max(0, Math.min(n - 1, centerIdxRef.current + dir));
        if (next !== centerIdxRef.current) {
          centerCard(next);
          haptic('tap');
        }
      }
    };

    const onManualTouch = () => {
      if (animRafRef.current) cancelCarouselAnim();
    };

    const onResize = () => {
      measure();
      paintFrame();
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('wheel', onWheel, { passive: false });
    track.addEventListener('touchstart', onManualTouch, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    const initRaf = requestAnimationFrame(() => {
      measure();
      centerIdxRef.current = TODAY_INDEX;
      centerCard(TODAY_INDEX, true);
      const startEl = cardRefs.current[TODAY_INDEX];
      if (startEl) startEl.dataset.center = '1';
      paintFrame();
    });

    return () => {
      cancelAnimationFrame(initRaf);
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      cancelCarouselAnim();
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('wheel', onWheel);
      track.removeEventListener('touchstart', onManualTouch);
      window.removeEventListener('resize', onResize);
    };
  }, [activeTab, filteredMeds.length, todayKey, centerCard, cancelCarouselAnim]);

  const putOnShopping = (med: Medication) => {
    if (!addToShoppingSink(medShoppingItemId(med.id), 1)) return;
    playSound('shopPop');
    haptic('tap');
    setShopAddedIds((cur) => (cur.includes(med.id) ? cur : [...cur, med.id]));
  };

  const tabOptions = useMemo(
    () =>
      visibleFeatures.map((id) => ({
        id,
        label: id === 'today' ? t('meds.tabOverview') : t('meds.tabHistory'),
      })),
    [visibleFeatures],
  );

  const pillboxSlots = useMemo(() => {
    if (!todayDay) return [];
    const base: MedSlot[] = ['morning', 'noon', 'evening'];
    if (todayDay.bySlot.night.length > 0) base.push('night');
    return base;
  }, [todayDay]);

  const nextPendingSlot = useMemo<MedSlot | null>(() => {
    if (!todayDay) return null;
    for (const slot of pillboxSlots) {
      if (todayDay.bySlot[slot].some((d) => !d.log)) return slot;
    }
    return pillboxSlots.find((s) => todayDay.bySlot[s].length > 0) ?? null;
  }, [todayDay, pillboxSlots]);

  const activePillboxSlot: MedSlot | null =
    selectedPillboxSlot && pillboxSlots.includes(selectedPillboxSlot) ? selectedPillboxSlot : nextPendingSlot;

  const confirmPillboxDose = (med: Medication, ymd: string, slot: MedSlot) => {
    // The next person must never inherit the confirmation button on a second tap.
    setSelectedPillboxSlot(slot);
    const taken = toggleDose(med.id, ymd, slot);
    playSound(taken ? 'todoDone' : 'shopPop');
    haptic(taken ? 'match' : 'tap');
    window.clearTimeout(doseToastTimer.current);
    setDoseToast({ medId: med.id, medName: med.name, slot, ymd, taken });
    doseToastTimer.current = window.setTimeout(() => setDoseToast(null), 4200);
  };

  const assignmentCards = (
    <div className="med-plan-grid">
      {unassigned.map((med) => (
        <div key={med.id} className="med-plan-card">
          <strong>{med.name}</strong>
          <button type="button" className="btn" onClick={() => setEditing({ med, isNew: false })}>
            {t('meds.assignPerson')}
          </button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="med-mod">
      <WappToolbar<MedFeatureId>
        tabs={tabOptions}
        value={activeTab}
        ariaLabel={t('titles.meds')}
        onChange={setTab}
        primary={{
          label: t('meds.addBtn'),
          icon: 'wappPlus',
          onClick: () => {
            haptic('tap');
            setEditing({ med: newMedication(defaultNewMemberId), isNew: true });
          },
        }}
      />

      {doseToast &&
        filteredMeds.some((m) => m.id === doseToast.medId) &&
        logs.some((l) => l.medId === doseToast.medId && l.date === doseToast.ymd && l.slot === doseToast.slot) === doseToast.taken && (
          <OverlayToast tone="ok">
            <span>
              {doseToast.medName} · {doseToast.taken ? t('meds.pillboxConfirmed') : t('meds.pillboxUndo')}
            </span>
            <button
              type="button"
              className="link"
              onClick={() => {
                window.clearTimeout(doseToastTimer.current);
                toggleDose(doseToast.medId, doseToast.ymd, doseToast.slot);
                setDoseToast(null);
              }}
            >
              {t('meds.pillboxUndo')}
            </button>
          </OverlayToast>
        )}

      <div className="med-scroll">
        {filteredMeds.length === 0 && unassigned.length > 0 ? (
          assignmentCards
        ) : filteredMeds.length === 0 ? (
          <div className="med-empty">
            <div className="med-empty-orb" aria-hidden>
              💊
            </div>
            <h3>{t('meds.emptyTitle')}</h3>
            <p className="muted">{t('meds.emptyHint')}</p>
          </div>
        ) : activeTab === 'today' ? (
          <>
            {/* Signature Daily Pillbox (DESIGN_SYSTEM §8): compartments open without changing status; conscious confirm closes & ticks */}
            {todayDay && totalToday > 0 && (
              <section className="med-pillbox" aria-label={t('meds.pillboxTitle')}>
                <div className="med-pillbox-head">
                  <div>
                    <span className="med-kicker">{t('meds.pillboxTitle')}</span>
                    <h3>{fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                  </div>
                  <span className="muted small med-pillbox-hint">{t('meds.pillboxOpenHint')}</span>
                </div>

                <div className="med-pillbox-tray" role="tablist" aria-label={t('meds.pillboxTitle')}>
                  {pillboxSlots.map((slot) => {
                    const meta = SLOT_META[slot];
                    const items = todayDay.bySlot[slot];
                    const doneCount = items.filter((x) => Boolean(x.log)).length;
                    const allTaken = items.length > 0 && doneCount === items.length;
                    const isNext = slot === nextPendingSlot && !allTaken;
                    const isOpen = slot === activePillboxSlot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        role="tab"
                        aria-selected={isOpen}
                        className={`med-box-cell ${isOpen ? 'is-open' : ''} ${isNext ? 'is-next' : ''} ${allTaken ? 'is-closed' : ''} ${items.length === 0 ? 'is-empty' : ''}`}
                        onClick={() => {
                          haptic('tap');
                          setSelectedPillboxSlot(slot);
                        }}
                      >
                        <div className="med-box-lid">
                          <span className="med-box-slot-ico" aria-hidden>
                            {meta.icon}
                          </span>
                          <span className="med-box-slot-name">{t(`meds.slots.${slot}`)}</span>
                          {allTaken ? (
                            <span className="med-box-badge ok" aria-label={t('meds.pillboxConfirmed')}>
                              ✓
                            </span>
                          ) : isNext ? (
                            <span className="med-box-badge next">{t('meds.pillboxNext')}</span>
                          ) : items.length > 0 ? (
                            <span className="med-box-badge">
                              {doneCount}/{items.length}
                            </span>
                          ) : null}
                        </div>
                        <div className="med-box-well">
                          {items.length === 0 ? (
                            <span className="muted small">—</span>
                          ) : (
                            items.slice(0, 4).map(({ med, log }) => (
                              <span key={med.id} className={`med-box-pill-plate ${log ? 'taken' : ''}`} title={med.name}>
                                <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={24} />
                              </span>
                            ))
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activePillboxSlot && (
                  <div className="med-box-drawer" role="tabpanel">
                    {todayDay.bySlot[activePillboxSlot].length === 0 ? (
                      <p className="muted small med-box-empty">{t('meds.pillboxEmptySlot')}</p>
                    ) : (
                      <div className="med-box-dose-list">
                        {todayDay.bySlot[activePillboxSlot].map(({ med, time, log }) => {
                          const member = med.memberId ? memberById.get(med.memberId) : undefined;
                          return (
                            <div key={med.id} className={`med-box-dose ${log ? 'is-taken' : ''}`}>
                              <span className="med-box-object-pad" aria-hidden>
                                <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={34} />
                              </span>
                              <div className="med-box-dose-info">
                                <div className="med-box-dose-title">
                                  <strong>{med.name}</strong>
                                  {member && (
                                    <span className="med-box-who">
                                      <Avatar member={member} size={22} ring={false} />
                                      <span>{member.name}</span>
                                    </span>
                                  )}
                                </div>
                                <span className="muted small">
                                  {[med.dosage, log ? `✓ ${fmtTime(new Date(log.takenAt))}` : time].filter(Boolean).join(' · ')}
                                </span>
                              </div>
                              <button
                                type="button"
                                className={`btn ${log ? 'med-box-confirmed-btn' : 'primary'}`}
                                aria-pressed={Boolean(log)}
                                disabled={doseToast?.medId === med.id && doseToast.slot === activePillboxSlot}
                                onClick={() => confirmPillboxDose(med, todayDay.ymd, activePillboxSlot)}
                              >
                                {log ? `✓ ${t('meds.pillboxConfirmed')}` : `✓ ${t('meds.pillboxConfirm')}`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
            {/* Visual Health Cockpit Strip + Low-Stock Warning (ONLY in the first view) */}
            <div className="med-cockpit">
              <div className={`med-ring-card ${totalToday > 0 && takenToday === totalToday ? 'complete' : ''}`}>
                <svg className="med-ring" viewBox="0 0 84 84" aria-hidden>
                  <circle className="med-ring-bg" cx="42" cy="42" r="34" />
                  <circle
                    className="med-ring-fg"
                    cx="42"
                    cy="42"
                    r="34"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                  <text x="42" y="46" textAnchor="middle" className="med-ring-txt">
                    {totalToday > 0 ? `${takenToday}/${totalToday}` : '✓'}
                  </text>
                </svg>
                <div className="med-ring-meta">
                  <span className="med-kicker">{t('meds.tabToday')}</span>
                  <strong>
                    {totalToday === 0
                      ? t('meds.noneToday')
                      : takenToday === totalToday
                        ? t('meds.allTakenToday')
                        : t('meds.pendingCount', { n: totalToday - takenToday })}
                  </strong>
                  <span className="muted small">{fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                </div>
              </div>

              <MedicationHistory medications={filteredMeds} logs={logs} compact />
            </div>

            {lowMeds.length > 0 && (
              <div className="med-low-banner" role="status">
                <div className="med-low-title">⚠️ {t('meds.lowStockBanner', { n: lowMeds.length })}</div>
                <div className="med-low-items">
                  {lowMeds.map((m) => {
                    const onList = shopAddedIds.includes(m.id) || isItemOnShoppingSink(medShoppingItemId(m.id));
                    const mMember = m.memberId ? memberById.get(m.memberId) : undefined;
                    return (
                      <div key={m.id} className="med-low-row">
                        <span className="med-low-name">
                          <span className="med-low-badge">
                            <MedIcon icon={medIconOf(m)} color={medColorOf(m)} design={m.pillDesign} size={22} />
                          </span>
                          {mMember && <Avatar member={mMember} size={22} ring={false} />}
                          <strong>{m.name}</strong>
                          <span className="med-low-rem">{t('meds.remainingCount', { n: m.stock!.remaining })}</span>
                        </span>
                        <div className="med-low-actions">
                          {hasShopping && (
                            <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(m)}>
                              {onList ? `✓ ${t('meds.onShoppingList')}` : `🛒 ${t('meds.addToShopping')}`}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => {
                              refill(m.id, 30);
                              playSound('eventSaved');
                            }}
                          >
                            +30
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Horizontal Day Carousel (3 past days ← Today → next 7 days) */}
            <section className="med-carousel-sec" aria-label={t('meds.dosesSectionTitle')}>
              <div className="med-carousel-bar">
                <h3 className="med-sec-title">{t('meds.dosesSectionTitle')}</h3>
                <div className="med-carousel-ctrl">
                  {activeIdx !== TODAY_INDEX && (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        centerCard(TODAY_INDEX);
                        haptic('tap');
                      }}
                    >
                      {t('common.today')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn med-nav-arrow"
                    disabled={activeIdx <= 0}
                    aria-label={t('meds.prevDay')}
                    onClick={() => stepCarousel(-1)}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="icon-btn med-nav-arrow"
                    disabled={activeIdx >= carouselDays.length - 1}
                    aria-label={t('meds.nextDay')}
                    onClick={() => stepCarousel(1)}
                  >
                    ›
                  </button>
                </div>
              </div>

              <div className="med-hcal-viewport">
                <div ref={trackRef} className="med-hcal-track">
                  {carouselDays.map((day, idx) => {
                    const isPast = day.kind === 'past';
                    const isToday = day.kind === 'today';
                    const isFuture = day.kind === 'future';
                    const allDone = day.total > 0 && day.taken >= day.total;
                    const rel = relativeDayBadge(day.offset);

                    return (
                      <article
                        key={day.ymd}
                        ref={(el) => {
                          cardRefs.current[idx] = el;
                        }}
                        data-center={idx === TODAY_INDEX ? '1' : '0'}
                        className={`med-day-card is-${day.kind} ${allDone ? 'all-done' : ''}`}
                        onClick={() => {
                          if (idx !== centerIdxRef.current) {
                            centerCard(idx);
                            haptic('tap');
                          }
                        }}
                      >
                        <header className="med-day-head">
                          <div className="med-day-title">
                            <span className="med-day-wd">{fmt(day.date, { weekday: 'long' })}</span>
                            <span className="med-day-date">
                              {fmt(day.date, { day: 'numeric', month: 'long' })}
                              {rel && <span className={`med-day-rel ${isToday ? 'today' : ''}`}>· {rel}</span>}
                            </span>
                          </div>
                          <span className={`med-day-badge ${allDone ? 'done' : isToday ? 'today' : ''}`}>
                            {day.total > 0 ? `${day.taken}/${day.total}` : '—'}
                          </span>
                        </header>

                        <div className="med-day-slots">
                          {MED_SLOTS.map((slot) => {
                            const meta = SLOT_META[slot];
                            const list = day.bySlot[slot];
                            const slotDone = list.length > 0 && list.every((x) => Boolean(x.log));
                            return (
                              <div
                                key={slot}
                                className={`med-slot-band ${list.length === 0 ? 'empty' : ''} ${slotDone ? 'done' : ''}`}
                                style={{ '--slot-c': meta.color } as CSSProperties}
                              >
                                <div className="med-slot-label">
                                  <span className="med-slot-mini-orb" aria-hidden>
                                    {meta.icon}
                                  </span>
                                  <span>{t(`meds.slots.${slot}`)}</span>
                                </div>

                                <div className="med-slot-items">
                                  {list.length === 0 ? (
                                    <span className="med-slot-dash" aria-hidden>
                                      —
                                    </span>
                                  ) : (
                                    list.map(({ med, time, log }) => {
                                      const member = med.memberId ? memberById.get(med.memberId) : undefined;
                                      const interactive = !isFuture;
                                      return (
                                        <button
                                          key={`${day.ymd}:${med.id}:${slot}`}
                                          type="button"
                                          className={`med-chip-dose ${log ? 'taken' : ''} ${isFuture ? 'preview' : ''}`}
                                          style={{ '--card-c': member?.color ?? meta.color } as CSSProperties}
                                          aria-pressed={interactive ? Boolean(log) : undefined}
                                          disabled={!interactive}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (idx !== centerIdxRef.current) {
                                              centerCard(idx);
                                              haptic('tap');
                                              return;
                                            }
                                            if (!interactive) return;
                                            const taken = toggleDose(med.id, day.ymd, slot);
                                            playSound(taken ? 'todoDone' : 'shopPop');
                                            haptic('tap');
                                          }}
                                        >
                                          <span className={`med-chip-check ${log ? 'on' : ''}`} aria-hidden>
                                            {log ? (
                                              '✓'
                                            ) : (
                                              <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={22} />
                                            )}
                                          </span>
                                          <span className="med-chip-text">
                                            <strong>{med.name}</strong>
                                            <small>
                                              {[med.dosage, log ? `✓ ${fmtTime(new Date(log.takenAt))}` : time].filter(Boolean).join(' · ')}
                                            </small>
                                          </span>
                                          {member && <Avatar member={member} size={22} ring={false} />}
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {isPast && day.total > 0 && (
                          <div className="med-day-foot muted small">
                            {allDone ? `✓ ${t('meds.allTakenToday')}` : `${day.taken} / ${day.total}`}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* As-needed (PRN) medications */}
            {prnMeds.length > 0 && (
              <section className="med-slot-sec" style={{ '--slot-c': '#10b981' } as CSSProperties}>
                <header className="med-slot-head">
                  <span className="med-slot-orb" aria-hidden>
                    🩹
                  </span>
                  <h3>{t('meds.kindPrn')}</h3>
                </header>
                <div className="med-dose-list">
                  {prnMeds.map((med) => {
                    const todayLogs = logs.filter((l) => l.medId === med.id && l.date === todayKey && l.slot === 'prn');
                    const lastLog = todayLogs[todayLogs.length - 1];
                    const member = med.memberId ? memberById.get(med.memberId) : undefined;
                    return (
                      <div key={med.id} className="med-dose-card prn" style={{ '--card-c': member?.color ?? '#10b981' } as CSSProperties}>
                        <span className="med-card-accent" aria-hidden />
                        <span className="med-check prn-orb" aria-hidden>
                          <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={28} />
                        </span>
                        <div className="med-dose-info">
                          <div className="med-dose-top">
                            <strong>{med.name}</strong>
                            {med.dosage && <span className="med-dosage-pill">{med.dosage}</span>}
                          </div>
                          <div className="med-dose-sub muted">
                            {lastLog
                              ? t('meds.prnLastTaken', { time: fmtTime(new Date(lastLog.takenAt)), n: todayLogs.length })
                              : med.notes || t('meds.prnNoneToday')}
                          </div>
                        </div>
                        <div className="med-dose-right">
                          {member && <Avatar member={member} size={26} ring={false} />}
                          <button
                            type="button"
                            className="btn small primary"
                            onClick={() => {
                              logPrn(med.id, todayKey);
                              playSound('todoDone');
                              haptic('tap');
                            }}
                          >
                            {t('meds.takeNow')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Merged Plan & Stock section */}
            <section className="med-plan-sec" aria-label={t('meds.tabPlan')}>
              <header className="med-sec-head">
                <h3 className="med-sec-title">{t('meds.tabPlan')}</h3>
                <span className="med-slot-pill">{filteredMeds.length + unassigned.length}</span>
              </header>
              {unassigned.length > 0 && assignmentCards}
              <div className="med-plan-grid">
                {filteredMeds.map((med) => {
                  const member = med.memberId ? memberById.get(med.memberId) : undefined;
                  const low = med.stock !== undefined && med.stock.remaining <= med.stock.lowThreshold;
                  const ratio = stockRatio(med);
                  const onList = shopAddedIds.includes(med.id) || isItemOnShoppingSink(medShoppingItemId(med.id));
                  return (
                    <article
                      key={med.id}
                      className={`med-plan-card ${med.active ? '' : 'paused'}`}
                      style={{ '--card-c': member?.color ?? 'var(--accent)' } as CSSProperties}
                    >
                      <div className="med-plan-head">
                        <span className="med-plan-orb" style={{ '--med-c': medColorOf(med) } as CSSProperties} aria-hidden>
                          <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={32} />
                        </span>
                        <div className="med-plan-title">
                          <strong>{med.name}</strong>
                          {med.dosage && <span className="med-dosage-pill">{med.dosage}</span>}
                        </div>
                        {member && <Avatar member={member} size={30} ring={false} />}
                      </div>

                      <div className="med-plan-slots">
                        {med.schedule.kind === 'prn' ? (
                          <span className="med-slot-tag">🩹 {t('meds.kindPrn')}</span>
                        ) : (
                          med.schedule.slots.map((s) => (
                            <span key={s} className="med-slot-tag" style={{ '--slot-c': SLOT_META[s].color } as CSSProperties}>
                              {SLOT_META[s].icon} {slotTimeOf(med, s)}
                            </span>
                          ))
                        )}
                      </div>

                      {med.stock && (
                        <div className={`med-stock-panel ${low ? 'low' : ''}`}>
                          <div className="med-stock-top">
                            <span>📦 {t('meds.remainingCount', { n: med.stock.remaining })}</span>
                            <div className="med-low-actions">
                              {hasShopping && (
                                <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(med)}>
                                  {onList ? '✓ 🛒' : '🛒'}
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn small"
                                onClick={() => {
                                  refill(med.id, 10);
                                  playSound('eventSaved');
                                }}
                              >
                                +10
                              </button>
                              <button
                                type="button"
                                className="btn small"
                                onClick={() => {
                                  refill(med.id, 30);
                                  playSound('eventSaved');
                                }}
                              >
                                +30
                              </button>
                            </div>
                          </div>
                          <span className="med-stock-bar" aria-hidden>
                            <i style={{ width: `${Math.round(ratio * 100)}%` }} />
                          </span>
                        </div>
                      )}

                      <div className="med-plan-foot">
                        <button type="button" className="btn small" onClick={() => toggleActive(med.id)}>
                          {med.active ? t('meds.pause') : t('meds.resume')}
                        </button>
                        <button type="button" className="btn small" onClick={() => setEditing({ med, isNew: false })}>
                          {t('common.edit')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          /* Pure History View (no cockpit strip, no low-stock banner) */
          <MedicationHistory medications={filteredMeds} logs={logs} />
        )}
      </div>

      {editing && (
        <MedEditor
          initial={editing.med}
          isNew={editing.isNew}
          onSave={(m) => {
            upsert(m);
            if (activeMemberIds.size && (!m.memberId || !activeMemberIds.has(m.memberId))) {
              if (m.memberId) selectMembers([m.memberId]);
              else showAll();
            }
            playSound('eventSaved');
            setEditing(null);
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  remove(editing.med.id);
                  setEditing(null);
                }
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
