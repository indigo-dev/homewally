import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { BarcodeScanModal } from '../components/BarcodeScanModal';
import { Modal, useModalClose } from '../components/Modal';
import { GlyphIcon, type IconName } from '../components/Icon';
import { parseBmpXml, type BmpReview } from '../lib/bmp';
import { onMedViewRequest } from '../lib/medsNav';
import { Avatar } from '../components/Avatar';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useMinute, useToday } from '../lib/clock';
import { addDays, dayKey, fmt, fmtTime } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import {
  groupDosesByPerson,
  isMedFeatureEnabled,
  lastPrnLog,
  medHistory,
  defaultMedFeature,
  stockExpiryStatus,
  visibleMedications,
  type MedLog,
  lowStockMeds,
  MED_SLOTS,
  pillboxDay,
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

const SLOT_META: Record<MedSlot, { icon: string; line: IconName; color: string }> = {
  morning: { line: 'dawn', icon: '🌅', color: '#f59e0b' },
  noon: { line: 'midday', icon: '☀️', color: '#0ea5e9' },
  evening: { line: 'dusk', icon: '🌆', color: '#8b5cf6' },
  night: { line: 'moon', icon: '🌙', color: '#6366f1' },
};

const PAST_DAYS = 3;
const FUTURE_DAYS = 7;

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
function MedicationHistory({ medications, logs, onClose }: { medications: Medication[]; logs: MedLog[]; onClose: () => void }) {
  const close = useModalClose(onClose);
  const now = useMinute();
  const { rows: historyDays, summary: adherence } = useMemo(() => medHistory(medications, logs, now), [medications, logs, now]);
  return (
    <div className="modal med-history-dialog">
      <header>
        <h2>{t('meds.tabHistory')}</h2>
        <button className="icon-btn" type="button" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </header>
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
                className={`med-dot-col med-dot-${state}`}
                title={`${fmt(d.date, { day: 'numeric', month: 'short' })}: ${d.taken}/${d.total}`}
              >
                <i />
                <span>{fmt(d.date, { weekday: 'narrow' })}</span>
              </div>
            );
          })}
        </div>
      </div>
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
    </div>
  );
}

const REFILL_PRESETS = [10, 20, 30, 50, 100] as const;

function MedRefillModal({ med, onRefill, onClose }: { med: Medication; onRefill: (amount: number) => void; onClose: () => void }) {
  const close = useModalClose(onClose);
  const current = med.stock?.remaining ?? 0;
  const [rawAmount, setRawAmount] = useState('30');
  const parsed = Number(rawAmount.replace(',', '.'));
  const amount = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
  const newTotal = Math.round((current + amount) * 100) / 100;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;
    onRefill(amount);
    close();
  };

  return (
    <form className="modal event-editor med-refill-dialog" onSubmit={submit}>
      <div className="event-editor-head">
        <div className="med-ed-head-title">
          <span className="med-ed-preview" style={{ '--med-c': medColorOf(med) } as CSSProperties}>
            <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={30} />
          </span>
          <div className="med-refill-title">
            <h2>{t('meds.refillTitle')}</h2>
            <span className="muted small">
              {med.name} · {t('meds.remainingCount', { n: current })}
            </span>
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </div>

      <div className="event-editor-body">
        <div className="event-field">
          <span>{t('meds.refillQuickLabel')}</span>
          <div className="med-refill-presets" role="group" aria-label={t('meds.refillQuickLabel')}>
            {REFILL_PRESETS.map((n) => {
              const active = amount === n;
              return (
                <button
                  key={n}
                  type="button"
                  className={`chip ${active ? 'on' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    haptic('tap');
                    setRawAmount(String(n));
                  }}
                >
                  +{n}
                </button>
              );
            })}
          </div>
        </div>

        <label className="event-field">
          <span>{t('meds.refillAmountLabel')}</span>
          <input
            type="number"
            inputMode="decimal"
            min={0.5}
            step="any"
            value={rawAmount}
            onChange={(e) => setRawAmount(e.target.value)}
            required
          />
        </label>

        {amount > 0 && (
          <div className="med-refill-preview" role="status">
            <span>📦 {t('meds.refillNewTotal', { n: newTotal })}</span>
          </div>
        )}
      </div>

      <div className="event-editor-foot">
        <div style={{ flex: 1 }} />
        <button type="button" className="btn" onClick={close}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn primary" disabled={amount <= 0}>
          {t('meds.refillBtn')}
        </button>
      </div>
    </form>
  );
}

export function MedsModule({ initialSlot }: { initialSlot?: MedSlot }) {
  useLanguage();
  const { medications, logs, settings, upsert, remove, toggleActive, toggleDose, logPrn, removeLog, refill } = useMeds();
  const { memberById, selectedIds, selectMembers, showAll } = useStore();
  const miniApps = useMiniApps();
  const hasShopping = useHasShoppingSink(true);
  const today = useToday();
  const todayKey = dayKey(today);
  const yesterdayKey = dayKey(addDays(today, -1));

  const visibleFeatures = useMemo(() => visibleMedFeatures(settings), [settings]);
  const [activeTab, setTab] = useSessionTab<MedFeatureId>(
    'meds',
    defaultMedFeature(settings),
    visibleFeatures,
    initialSlot ? 'today' : undefined,
  );
  const [editing, setEditing] = useState<{ med: Medication; isNew: boolean } | null>(null);
  const [refillingId, setRefillingId] = useState<string | null>(null);
  const refillingMed = refillingId ? medications.find((m) => m.id === refillingId) : undefined;
  const [bmpOpen, setBmpOpen] = useState(false);
  const [bmpReview, setBmpReview] = useState<{ items: BmpReview[]; added: number } | null>(null);
  const [bmpError, setBmpError] = useState<string | null>(null);
  const [bmpToast, setBmpToast] = useState<{ message: string; tone: 'info' | 'ok' } | null>(null);
  useEffect(() => {
    if (!bmpToast) return;
    const id = window.setTimeout(() => setBmpToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [bmpToast]);
  const [shopAddedIds, setShopAddedIds] = useState<string[]>([]);
  const [selectedPillboxSlot, setSelectedPillboxSlot] = useState<MedSlot | null>(initialSlot ?? null);
  const [doseToast, setDoseToast] = useState<
    | { kind: 'scheduled'; medId: string; medName: string; slot: MedSlot; ymd: string; taken: boolean }
    | { kind: 'prn'; logId: string; medId: string; medName: string }
    | null
  >(null);
  const doseToastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(doseToastTimer.current), []);

  const [historyOpen, setHistoryOpen] = useState(false);
  const historyEnabled = isMedFeatureEnabled(settings, 'history');
  const [dayOffset, setDayOffset] = useSessionState('meds:dayOffset', 0, initialSlot ? 0 : undefined);
  const scrollRef = useSessionScroll<HTMLDivElement>(`meds:scroll:${activeTab}`);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const goDay = (offset: number) => {
    if (offset < -PAST_DAYS || offset > FUTURE_DAYS || offset === dayOffset) return;
    setDayOffset(offset);
    setSelectedPillboxSlot(null);
    setDoseToast(null);
    haptic('tap');
  };
  useEffect(
    () =>
      onMedViewRequest((view) => {
        if (view === 'history') {
          if (historyEnabled) setHistoryOpen(true);
          return;
        }
        setHistoryOpen(false);
        setTab(view);
        setDayOffset(0);
        setSelectedPillboxSlot(null);
      }),
    [historyEnabled, setDayOffset, setTab],
  );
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
    setDayOffset(0);
    setSelectedPillboxSlot(null);
    setDoseToast(null);
  }
  const defaultNewMemberId = activeMemberIds.size === 1 ? [...activeMemberIds][0] : undefined;
  const needsBmpPerson = !defaultNewMemberId && (!!participants?.length || activeMemberIds.size > 1);

  const day = useMemo(() => pillboxDay(filteredMeds, logs, today, dayOffset), [filteredMeds, logs, today, dayOffset]);
  const prnMeds = useMemo(() => filteredMeds.filter((m) => m.active && m.schedule.kind === 'prn'), [filteredMeds]);
  const lowMeds = useMemo(() => lowStockMeds(filteredMeds), [filteredMeds]);
  const putOnShopping = (med: Medication) => {
    if (!addToShoppingSink(medShoppingItemId(med.id), 1)) return;
    playSound('shopPop');
    haptic('tap');
    setShopAddedIds((cur) => (cur.includes(med.id) ? cur : [...cur, med.id]));
  };

  const tabOptions = visibleFeatures.map((id) => ({
    id,
    label: id === 'today' ? t('meds.tabToday') : t('meds.tabPlan'),
  }));

  const nextPendingSlot = MED_SLOTS.find((slot) => day.bySlot[slot].some((d) => !d.log));
  const activePillboxSlot = selectedPillboxSlot ?? nextPendingSlot ?? MED_SLOTS.find((slot) => day.bySlot[slot].length) ?? 'morning';
  const groups = useMemo(() => groupDosesByPerson(day.bySlot[activePillboxSlot]), [day, activePillboxSlot]);
  const confirmPillboxDose = (med: Medication, ymd: string, slot: MedSlot) => {
    // The next person must never inherit the confirmation button on a second tap.
    setSelectedPillboxSlot(slot);
    const taken = toggleDose(med.id, ymd, slot);
    playSound(taken ? 'todoDone' : 'shopPop');
    haptic(taken ? 'match' : 'tap');
    window.clearTimeout(doseToastTimer.current);
    setDoseToast({ kind: 'scheduled', medId: med.id, medName: med.name, slot, ymd, taken });
    doseToastTimer.current = window.setTimeout(() => setDoseToast(null), 4200);
  };

  const confirmPrnDose = (med: Medication) => {
    const entry = logPrn(med.id, todayKey);
    if (!entry) return;
    playSound('todoDone');
    haptic('tap');
    window.clearTimeout(doseToastTimer.current);
    setDoseToast({ kind: 'prn', logId: entry.id, medId: med.id, medName: med.name });
    doseToastTimer.current = window.setTimeout(() => setDoseToast(null), 5000);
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
        onChange={(tab) => {
          setTab(tab);
          if (tab === 'today') goDay(0);
        }}
        secondary={
          (historyEnabled || activeTab === 'plan') && (
            <>
              {activeTab === 'plan' && (
                <button
                  type="button"
                  className="btn med-bmp-trigger"
                  aria-haspopup="dialog"
                  onClick={() => {
                    haptic('tap');
                    if (needsBmpPerson) {
                      setBmpToast({ message: t('meds.bmpPerson'), tone: 'info' });
                      return;
                    }
                    setBmpToast(null);
                    setBmpError(null);
                    setBmpOpen(true);
                  }}
                >
                  {t('meds.bmpScanBtn')}
                </button>
              )}
              {historyEnabled && (
                <button
                  type="button"
                  className="btn med-history-trigger"
                  aria-label={t('meds.tabHistory')}
                  title={t('meds.tabHistory')}
                  aria-haspopup="dialog"
                  onClick={() => setHistoryOpen(true)}
                >
                  <GlyphIcon name="history" glyph="◷" />
                  <span className="med-history-label">{t('meds.tabHistory')}</span>
                </button>
              )}
            </>
          )
        }
        primary={{
          label: t('meds.addBtn'),
          icon: 'wappPlus',
          onClick: () => {
            haptic('tap');
            setEditing({ med: newMedication(defaultNewMemberId), isNew: true });
          },
        }}
      />

      {bmpToast && (
        <OverlayToast tone={bmpToast.tone} onClose={() => setBmpToast(null)}>
          {bmpToast.message}
        </OverlayToast>
      )}

      {doseToast &&
        filteredMeds.some((m) => m.id === doseToast.medId) &&
        (doseToast.kind === 'prn'
          ? logs.some((l) => l.id === doseToast.logId)
          : logs.some((l) => l.medId === doseToast.medId && l.date === doseToast.ymd && l.slot === doseToast.slot) === doseToast.taken) && (
          <OverlayToast tone="ok">
            <span>
              {doseToast.medName} · {doseToast.kind === 'prn' || doseToast.taken ? t('meds.pillboxConfirmed') : t('meds.pillboxUndo')}
            </span>
            <button
              type="button"
              className="link"
              onClick={() => {
                window.clearTimeout(doseToastTimer.current);
                if (doseToast.kind === 'prn') removeLog(doseToast.logId);
                else toggleDose(doseToast.medId, doseToast.ymd, doseToast.slot);
                setDoseToast(null);
              }}
            >
              {t('meds.pillboxUndo')}
            </button>
          </OverlayToast>
        )}

      <div className="med-scroll" ref={scrollRef} key={activeTab}>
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
            <section
              className="med-pillbox"
              aria-label={t('meds.pillboxTitle')}
              onTouchStart={(e) => {
                const touch = e.touches[0];
                swipe.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
              }}
              onTouchCancel={() => {
                swipe.current = null;
              }}
              onTouchEnd={(e) => {
                const start = swipe.current;
                swipe.current = null;
                if (!start || e.touches.length) return;
                const touch = e.changedTouches[0];
                const dx = touch.clientX - start.x;
                if (Math.abs(dx) >= 54 && Math.abs(dx) > Math.abs(touch.clientY - start.y) * 1.6) {
                  if (e.cancelable) e.preventDefault();
                  goDay(dayOffset + (dx < 0 ? 1 : -1));
                }
              }}
            >
              <header className="med-pillbox-head">
                <div className="med-date">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('meds.prevDay')}
                    disabled={dayOffset === -PAST_DAYS}
                    onClick={() => goDay(dayOffset - 1)}
                  >
                    <GlyphIcon name="back" glyph="‹" />
                  </button>
                  <div aria-live="polite">
                    <span className="med-kicker">{day.kind === 'today' ? t('meds.pillboxTitle') : relativeDayBadge(day.offset)}</span>
                    <h3>{fmt(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('meds.nextDay')}
                    disabled={dayOffset === FUTURE_DAYS}
                    onClick={() => goDay(dayOffset + 1)}
                  >
                    <GlyphIcon name="forward" glyph="›" />
                  </button>
                </div>
                {day.kind !== 'today' && (
                  <button type="button" className="btn med-return" onClick={() => goDay(0)}>
                    {t('common.today')}
                  </button>
                )}
                {day.total > 0 && (
                  <div className="med-progress" aria-live="polite">
                    <strong>{t('meds.dailyCount', { taken: day.taken, total: day.total })}</strong>
                    <span aria-hidden>
                      <i style={{ width: (day.taken / day.total) * 100 + '%' }} />
                    </span>
                  </div>
                )}
              </header>
              <div key={day.ymd} className="med-day-content">
                {day.total === 0 ? (
                  <p className="muted med-none">{t('meds.noneDay')}</p>
                ) : (
                  <>
                    <div className="med-pillbox-tray" role="group" aria-label={t('meds.slotsLabel')}>
                      {MED_SLOTS.map((slot) => {
                        const meta = SLOT_META[slot];
                        const items = day.bySlot[slot];
                        const done = items.filter((d) => d.log).length;
                        const complete = items.length > 0 && done === items.length;
                        const next = slot === nextPendingSlot && day.kind === 'today';
                        const open = slot === activePillboxSlot;
                        return (
                          <button
                            type="button"
                            key={slot}
                            aria-pressed={open}
                            aria-controls="med-compartment"
                            className={`med-box-cell${next ? ' is-next' : ''}${open ? ' is-open' : ''}${complete ? ' is-closed' : ''}${!items.length ? ' is-empty' : ''}`}
                            onClick={() => {
                              haptic('tap');
                              setSelectedPillboxSlot(slot);
                            }}
                          >
                            <span className="med-box-lid">
                              <GlyphIcon glyph={meta.icon} name={meta.line} />
                              <strong>{t(`meds.slots.${slot}`)}</strong>
                            </span>
                            <span className="med-box-well" aria-hidden>
                              {items.slice(0, 3).map(({ med, log }) => (
                                <span key={med.id} className={`med-box-pill-plate${log ? ' taken' : ''}`}>
                                  <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={26} />
                                </span>
                              ))}
                              {items.length > 3 && <small>+{items.length - 3}</small>}
                            </span>
                            <span className="med-box-status">
                              {complete ? (
                                <>
                                  <GlyphIcon glyph="✓" name="wappCheck" />
                                  {t('meds.pillboxConfirmed')}
                                </>
                              ) : next ? (
                                t('meds.pillboxNext')
                              ) : items.length ? (
                                done + '/' + items.length
                              ) : (
                                '—'
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="med-box-drawer" id="med-compartment" key={activePillboxSlot}>
                      {!groups.length && <p className="muted med-box-empty">{t('meds.pillboxEmptySlot')}</p>}
                      {groups.map(({ memberId, items }) => {
                        const member = memberId ? memberById.get(memberId) : undefined;
                        const person = member?.name ?? t('meds.personNone');
                        return (
                          <section className="med-person" aria-label={person} key={memberId ?? ''}>
                            {(member || groups.length > 1) && (
                              <h4>
                                {member && <Avatar member={member} size={30} ring={false} />}
                                {person}
                              </h4>
                            )}
                            {items.map(({ med, slot, time, log }) => (
                              <div key={med.id} className={`med-box-dose${log ? ' is-taken' : ''}`}>
                                <span className="med-box-object-pad" aria-hidden>
                                  <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={42} />
                                </span>
                                <div className="med-box-dose-info">
                                  <strong className="med-box-dose-title">{med.name}</strong>
                                  <span>
                                    {[med.dosage, time].filter(Boolean).join(' · ')}
                                    {log && <span className="muted"> · ✓ {fmtTime(new Date(log.takenAt))}</span>}
                                  </span>
                                  {med.notes && <small className="muted">{med.notes}</small>}
                                </div>
                                {day.kind === 'future' ? (
                                  <span className="med-preview muted">{t('meds.preview')}</span>
                                ) : (
                                  <button
                                    type="button"
                                    className={`btn ${log ? 'med-box-confirmed-btn' : 'primary'}`}
                                    aria-label={[
                                      log ? t('meds.pillboxUndo') : day.kind === 'past' ? t('meds.recordPast') : t('meds.pillboxConfirm'),
                                      med.name,
                                      person,
                                      time,
                                      fmt(day.date, { day: 'numeric', month: 'long' }),
                                    ].join(' · ')}
                                    disabled={
                                      doseToast?.kind === 'scheduled' &&
                                      doseToast.medId === med.id &&
                                      doseToast.slot === slot &&
                                      doseToast.ymd === day.ymd
                                    }
                                    onClick={() => confirmPillboxDose(med, day.ymd, slot)}
                                  >
                                    {!log && <GlyphIcon name="wappCheck" glyph="✓" />}
                                    {log ? t('meds.pillboxUndo') : day.kind === 'past' ? t('meds.recordPast') : t('meds.pillboxConfirm')}
                                  </button>
                                )}
                              </div>
                            ))}
                          </section>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </section>
            {day.kind === 'today' && (prnMeds.length > 0 || lowMeds.length > 0) && (
              <div className="med-support">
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
                        const lastToday = todayLogs[todayLogs.length - 1];
                        const lastAny = lastToday ?? lastPrnLog(logs, med.id);
                        const lastLabel = lastToday
                          ? t('meds.prnLastTaken', { time: fmtTime(new Date(lastToday.takenAt)), n: todayLogs.length })
                          : lastAny
                            ? t('meds.prnLastOtherDay', {
                                day:
                                  lastAny.date === yesterdayKey
                                    ? t('meds.yesterday')
                                    : fmt(new Date(lastAny.takenAt), { day: 'numeric', month: 'short' }),
                                time: fmtTime(new Date(lastAny.takenAt)),
                              })
                            : t('meds.prnNoneToday');
                        const member = med.memberId ? memberById.get(med.memberId) : undefined;
                        return (
                          <div
                            key={med.id}
                            className="med-dose-card prn"
                            style={{ '--card-c': member?.color ?? '#10b981' } as CSSProperties}
                          >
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
                                <span>{lastLabel}</span>
                                {med.notes && <span>· {med.notes}</span>}
                              </div>
                            </div>
                            <div className="med-dose-right">
                              {member && <Avatar member={member} size={26} ring={false} />}
                              <button
                                type="button"
                                className="btn small primary"
                                disabled={doseToast?.kind === 'prn' && doseToast.medId === med.id}
                                onClick={() => confirmPrnDose(med)}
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
                                  haptic('tap');
                                  setRefillingId(m.id);
                                }}
                              >
                                {t('meds.refillBtn')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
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
                const expiry = stockExpiryStatus(med.stock, today);
                const courseEnded = Boolean(med.schedule.endDate && med.schedule.endDate < todayKey);
                const ratio = stockRatio(med);
                const onList = shopAddedIds.includes(med.id) || isItemOnShoppingSink(medShoppingItemId(med.id));
                const formatYmdShort = (ymd: string) => {
                  const [y, m, d] = ymd.split('-').map(Number);
                  return fmt(new Date(y, m - 1, d), { day: 'numeric', month: 'short', year: 'numeric' });
                };
                return (
                  <article
                    key={med.id}
                    className={`med-plan-card ${med.active && !courseEnded ? '' : 'paused'}`}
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
                      {member && (
                        <span className="med-plan-person">
                          <Avatar member={member} size={26} ring={false} />
                          {member.name}
                        </span>
                      )}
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
                      {med.schedule.endDate && (
                        <span className={`med-slot-tag ${courseEnded ? 'med-tag-ended' : ''}`}>
                          {courseEnded
                            ? t('meds.courseEnded', { date: formatYmdShort(med.schedule.endDate) })
                            : t('meds.courseUntil', { date: formatYmdShort(med.schedule.endDate) })}
                        </span>
                      )}
                    </div>

                    {med.schedule.kind === 'daily' && !!med.schedule.days?.length && (
                      <span className="muted small">
                        {([1, 2, 3, 4, 5, 6, 0] as const)
                          .filter((d) => med.schedule.days?.includes(d))
                          .map((d) => t(`meds.weekdays.d${d}`))
                          .join(' · ')}
                      </span>
                    )}
                    {med.stock && (
                      <div className={`med-stock-panel ${low || expiry === 'soon' ? 'low' : ''} ${expiry === 'expired' ? 'expired' : ''}`}>
                        <div className="med-stock-top">
                          <span>📦 {t('meds.remainingCount', { n: med.stock.remaining })}</span>
                          <div className="med-low-actions">
                            {hasShopping && (
                              <button
                                type="button"
                                className="btn small"
                                aria-label={onList ? t('meds.onShoppingList') : t('meds.addToShopping')}
                                disabled={onList}
                                onClick={() => putOnShopping(med)}
                              >
                                {onList ? '✓ 🛒' : '🛒'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn small"
                              onClick={() => {
                                haptic('tap');
                                setRefillingId(med.id);
                              }}
                            >
                              {t('meds.refillBtn')}
                            </button>
                          </div>
                        </div>
                        <span className="med-stock-bar" aria-hidden>
                          <i style={{ width: `${Math.round(ratio * 100)}%` }} />
                        </span>
                        {med.stock.expiresAt && (
                          <span
                            className={`med-expiry-note ${expiry === 'expired' ? 'is-expired' : expiry === 'soon' ? 'is-soon' : 'muted'}`}
                          >
                            {expiry === 'expired'
                              ? t('meds.expiredOn', { date: formatYmdShort(med.stock.expiresAt) })
                              : t('meds.expiresOn', { date: formatYmdShort(med.stock.expiresAt) })}
                          </span>
                        )}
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
        )}
      </div>

      {historyOpen && historyEnabled && (
        <Modal label={t('meds.tabHistory')} onClose={() => setHistoryOpen(false)}>
          <MedicationHistory medications={filteredMeds} logs={logs} onClose={() => setHistoryOpen(false)} />
        </Modal>
      )}
      {bmpOpen && (
        <BarcodeScanModal
          mode="bmp"
          title={t('meds.bmpScanTitle')}
          hint={t('meds.bmpScanHint')}
          manualLabel={t('meds.bmpXmlLabel')}
          manualPlaceholder='<MP v="025">…</MP>'
          confirmLabel={t('meds.bmpImportBtn')}
          error={bmpError}
          onDetected={(raw) => {
            if (needsBmpPerson) {
              setBmpError(t('meds.bmpPerson'));
              return;
            }
            const { meds: parsed, review } = parseBmpXml(raw, defaultNewMemberId);
            if (!parsed.length && !review.length) {
              setBmpError(t('meds.bmpInvalid'));
              return;
            }
            const existingNames = new Set(
              medications.filter((m) => m.memberId === defaultNewMemberId).map((m) => m.name.trim().toLowerCase()),
            );
            let added = 0;
            for (const med of parsed) {
              if (existingNames.has(med.name.trim().toLowerCase())) continue;
              existingNames.add(med.name.trim().toLowerCase());
              upsert(med);
              added += 1;
            }
            setBmpOpen(false);
            setBmpError(null);
            if (added) playSound('eventSaved');
            haptic('tap');
            if (review.length) {
              setBmpReview({ items: review, added });
              return;
            }
            setBmpToast(
              added ? { message: t('meds.bmpImported', { n: added }), tone: 'ok' } : { message: t('meds.bmpNoChanges'), tone: 'info' },
            );
          }}
          onClose={() => {
            setBmpOpen(false);
            setBmpError(null);
          }}
        />
      )}

      {bmpReview && (
        <Modal label={t('meds.bmpReview')} onClose={() => setBmpReview(null)}>
          <div className="modal confirm-dialog">
            <h2>{t('meds.bmpReview')}</h2>
            <p>{t('meds.bmpSkipped', { n: bmpReview.items.length, added: bmpReview.added })}</p>
            <ul style={{ overflowWrap: 'anywhere' }}>
              {bmpReview.items.map(({ name, doses }, i) => (
                <li key={i}>
                  <strong>{name}</strong> · {doses.map(({ slot, amount }) => `${t(`meds.slots.${slot}`)}: ${amount}`).join(' · ')}
                </li>
              ))}
            </ul>
            <div className="modal-actions">
              <button className="btn" onClick={() => setBmpReview(null)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {refillingMed && (
        <Modal label={t('meds.refillTitle')} onClose={() => setRefillingId(null)}>
          <MedRefillModal
            med={refillingMed}
            onRefill={(amount) => {
              const nextTotal = Math.round(((refillingMed.stock?.remaining ?? 0) + amount) * 100) / 100;
              refill(refillingMed.id, amount);
              playSound('eventSaved');
              haptic('tap');
              setBmpToast({
                message: t('meds.refillDone', { name: refillingMed.name, amount, total: nextTotal }),
                tone: 'ok',
              });
            }}
            onClose={() => setRefillingId(null)}
          />
        </Modal>
      )}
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
