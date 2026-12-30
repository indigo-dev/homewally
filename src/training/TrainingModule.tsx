import { ModuleHeader } from '../components/Header';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { onTrainingRequest } from '../lib/trainingNav';
import { Avatar } from '../components/Avatar';
import { WappToolbar } from '../components/ViewTabs';
import { locale, t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import {
  CATEGORY_META,
  WORKOUT_CATEGORIES,
  WORKOUT_FEELINGS,
  computeTrainingStats,
  filterTrainingState,
  isTrainingPlanPaused,
  lastMatchingWorkoutLog,
  newPlanItem,
  plannedLog,
  trainingFocus,
  trainingParticipants,
  trainingRollingDays,
  useTraining,
  type StarterTemplateId,
  type TrainingRollingDay,
  type WorkoutCategory,
  type WorkoutFeeling,
  type WorkoutLog,
  type WorkoutPlanItem,
} from '../lib/training';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { ConsistencyHeatmap, WeekProgressRing } from './TrainingCharts';
import { TrainingCarousel } from './TrainingCarousel';
import { WorkoutEditor } from './WorkoutEditor';
import './training.css';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const CAROUSEL_PAST_DAYS = 7;
const CAROUSEL_FUTURE_DAYS = 7;

const FEELING_EMOJI: Record<WorkoutFeeling, string> = {
  great: '🔥',
  good: '🙂',
  tough: '😮‍💨',
};

function parseDistanceInput(raw: string): number | undefined {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return undefined;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0.1 || n > 500) return undefined;
  return Math.round(n * 10) / 10;
}

export function TrainingModule({ onSettings }: { onSettings: () => void }) {
  const {
    state,
    settings,
    upsertPlanItem,
    removePlanItem,
    togglePlanActive,
    applyTemplate,
    completeWorkout,
    addQuickLog,
    removeLog,
    setPlanPaused,
  } = useTraining();
  const { members: allMembers, memberById, selectedIds } = useStore();
  const miniApps = useMiniApps();
  const members = useMemo(() => trainingParticipants(allMembers, miniApps.builtInMembers?.training), [miniApps, allMembers]);
  const today = useToday();
  const todayKey = dayKey(today);

  const scrollRef = useSessionScroll<HTMLDivElement>('training:scroll:plan');

  const [editing, setEditing] = useState<{ item: WorkoutPlanItem; isNew: boolean } | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCat, setQuickCat] = useState<WorkoutCategory>('cardio');
  const [quickDate, setQuickDate] = useState(todayKey);
  const [quickMin, setQuickMin] = useState('30');
  const [quickDist, setQuickDist] = useState('');
  const [quickFeeling, setQuickFeeling] = useState<WorkoutFeeling>('good');
  const [quickNotes, setQuickNotes] = useState('');
  const [choice, setChoice] = useState<string | null>('');
  const [detail, setDetail] = useState<{ item: WorkoutPlanItem; date: Date }>();
  const [detailMin, setDetailMin] = useState('');
  const [detailDist, setDetailDist] = useState('');
  const [detailFeeling, setDetailFeeling] = useState<WorkoutFeeling>('good');
  const [detailNotes, setDetailNotes] = useState('');
  const [deleting, setDeleting] = useState<WorkoutLog>();
  const [undo, setUndo] = useState<WorkoutLog>();
  const [error, setError] = useState(false);
  const [dayOffset, setDayOffset] = useSessionState('training:dayOffset', 0);
  const [justCheckedKey, setJustCheckedKey] = useState<string | null>(null);
  const checkTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(checkTimer.current), []);

  const activeMemberIds = useMemo(() => effectiveMiniAppMemberIds(miniApps, 'training', selectedIds), [miniApps, selectedIds]);
  const defaultMemberId = activeMemberIds.size === 1 ? [...activeMemberIds][0] : undefined;
  const allowGeneral = !miniApps.builtInMembers?.training?.length;
  const selected = members.filter((m) => !activeMemberIds.size || activeMemberIds.has(m.id));
  const assignee = defaultMemberId ?? (members.length ? choice : null);
  const assigned = assignee === null ? allowGeneral : selected.some((m) => m.id === assignee);
  const picker = !defaultMemberId && members.length > 0 && (
    <PersonPicker
      mode="single"
      label={t('training.personLabel')}
      members={selected}
      value={choice}
      onChange={setChoice}
      allOption={allowGeneral ? { label: t('training.personNone') } : undefined}
    />
  );
  const scoped = useMemo(() => filterTrainingState(state, activeMemberIds), [state, activeMemberIds]);
  const stats = useMemo(() => computeTrainingStats(scoped, today, settings), [scoped, today, settings]);
  const focus = useMemo(() => trainingFocus(scoped, today, settings), [scoped, today, settings]);
  const rollingDays = useMemo(
    () => trainingRollingDays(scoped, today, CAROUSEL_PAST_DAYS, CAROUSEL_FUTURE_DAYS, settings),
    [scoped, today, settings],
  );
  const activeDayIndex = Math.max(0, Math.min(rollingDays.length - 1, CAROUSEL_PAST_DAYS + dayOffset));

  // Determine plan pause target: single selected person or 'all' (for general plans)
  const pauseTargetId = defaultMemberId;
  const canTogglePlanPause = Boolean(scoped.plan.some((p) => p.active && (pauseTargetId ? p.memberId === pauseTargetId : !p.memberId)));
  const isCurrentPlanPaused = isTrainingPlanPaused(settings, pauseTargetId);
  const pausedMemberNames = useMemo(() => {
    const out: { id: string | undefined; label: string }[] = [];
    const entries = Object.entries(settings.pausedMembers ?? {}).filter(([, paused]) => paused);
    for (const [id] of entries) {
      if (id === 'all') {
        if (!activeMemberIds.size) out.push({ id: undefined, label: t('training.personNone') });
      } else if (!activeMemberIds.size || activeMemberIds.has(id)) {
        const m = memberById.get(id);
        if (m) out.push({ id, label: m.name });
      }
    }
    return out;
  }, [settings.pausedMembers, activeMemberIds, memberById]);

  const handleSelectDayIndex = useCallback(
    (nextIdx: number) => {
      setDayOffset(nextIdx - CAROUSEL_PAST_DAYS);
    },
    [setDayOffset],
  );
  const openDetailModal = useCallback((item: WorkoutPlanItem, date: Date) => {
    setDetailMin(String(item.durationMin));
    setDetailDist('');
    setDetailFeeling('good');
    setDetailNotes('');
    setDetail({ item, date });
  }, []);

  useEffect(
    () =>
      onTrainingRequest((target) => {
        setQuickOpen(false);
        setDayOffset(0);
        if (target === 'next' && focus.open.length === 1) {
          openDetailModal(focus.open[0], today);
        } else {
          setDetail(undefined);
        }
      }),
    [setDayOffset, focus, today, openDetailModal],
  );
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(undefined), 6000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const pausedPlan = useMemo(() => WEEKDAY_ORDER.flatMap((wd) => scoped.plan.filter((p) => !p.active && p.weekday === wd)), [scoped.plan]);
  const weekStart = useMemo(() => startOfWeek(today, 1), [today]);

  const togglePlannedWorkout = useCallback(
    (item: WorkoutPlanItem, day: TrainingRollingDay, recorded?: WorkoutLog) => {
      if (day.isFuture) return;
      if (recorded) {
        removeLog(recorded.id);
        setUndo(undefined);
        setJustCheckedKey(null);
        haptic('tap');
        playSound('shopPop');
        return;
      }
      const log = completeWorkout(item, day.ymd);
      if (!log) {
        setError(true);
        return;
      }
      const key = `${day.ymd}:${item.id}`;
      window.clearTimeout(checkTimer.current);
      setJustCheckedKey(key);
      checkTimer.current = window.setTimeout(() => setJustCheckedKey((cur) => (cur === key ? null : cur)), 520);
      setUndo(log);
      haptic('match');
      playSound('todoDone');
    },
    [completeWorkout, removeLog],
  );

  const submitQuickWorkout = (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !assigned) return;
    const date = quickDate && quickDate <= todayKey ? quickDate : todayKey;
    const saved = addQuickLog({
      date,
      title: quickTitle.trim(),
      category: quickCat,
      durationMin: Math.max(5, Math.min(360, Math.round(Number(quickMin) || 30))),
      distanceKm: parseDistanceInput(quickDist),
      feeling: quickFeeling,
      notes: quickNotes.trim() || undefined,
      memberId: assignee ?? undefined,
    });
    if (saved) setUndo(saved);
    playSound('todoDone');
    haptic('tap');
    setQuickTitle('');
    setQuickDist('');
    setQuickNotes('');
    setQuickDate(todayKey);
    setQuickFeeling('good');
    setQuickOpen(false);
  };

  const applyQuickTemplate = (tpl: StarterTemplateId) => {
    if (!assigned) return;
    applyTemplate(tpl, assignee ?? undefined);
    playSound('eventSaved');
    haptic('tap');
  };

  const person = (item: WorkoutPlanItem | WorkoutLog) => {
    const m = item.memberId ? memberById.get(item.memberId) : undefined;
    return m ? (
      <span className="trn-person">
        <Avatar member={m} size={22} ring={false} />
        {m.name}
      </span>
    ) : (
      t('training.personNone')
    );
  };
  const current = detail && scoped.plan.includes(detail.item) ? detail : undefined;
  const currentYmd = current ? dayKey(current.date) : '';
  const recorded = current && plannedLog(scoped.logs, current.item, currentYmd);
  const lastTime = current ? lastMatchingWorkoutLog(scoped.logs, current.item, currentYmd) : undefined;
  const maxWeekCatMinutes = Math.max(1, ...stats.weekByCategory.map((r) => r.totalMinutes));
  const hours12w = (stats.consistency12w.minutes / 60).toLocaleString(locale(), {
    minimumFractionDigits: stats.consistency12w.minutes % 60 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  });
  const avgDays12w = stats.consistency12w.avgDaysPerWeek.toLocaleString(locale(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const planContent = (
    <>
      {pausedMemberNames.length > 0 && (
        <div className="trn-card trn-pause-banner" role="status">
          <div className="trn-pause-copy">
            <strong>⏸ {t('training.planPausedBanner', { names: pausedMemberNames.map((p) => p.label).join(', ') })}</strong>
            <span className="muted small">{t('training.planPausedHint')}</span>
          </div>
          <div className="trn-pause-actions">
            {pausedMemberNames.map((entry) => (
              <button
                key={entry.id ?? 'all'}
                type="button"
                className="btn primary"
                onClick={() => {
                  setPlanPaused(entry.id, false);
                  haptic('tap');
                }}
              >
                ▶ {pausedMemberNames.length > 1 ? `${t('training.resumePlanBtn')} (${entry.label})` : t('training.resumePlanBtn')}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 1. Top full-width Floating Day Carousel (Anordnung A) */}
      <TrainingCarousel
        days={rollingDays}
        todayIndex={CAROUSEL_PAST_DAYS}
        index={activeDayIndex}
        logs={scoped.logs}
        justCheckedKey={justCheckedKey}
        onSelectIndex={handleSelectDayIndex}
        onTogglePlanned={togglePlannedWorkout}
        onOpenDetail={openDetailModal}
        onDeleteAdHoc={(log) => setDeleting(log)}
        renderPerson={person}
      />

      {/* 2. Bottom 2-column Analysis Deck: Diese Woche (left) + Konsistenz 12 Wochen (right) */}
      <div className="trn-deck">
        <section className="trn-card trn-week-card">
          <div className="trn-card-head">
            <h3>{t('training.thisWeek')}</h3>
            {stats.weekStreak > 0 && <span className="trn-streak-pill">🔥 {t('training.streakWeeks', { n: stats.weekStreak })}</span>}
          </div>

          <div className="trn-week-hero">
            <WeekProgressRing done={stats.weekPlanned ? stats.weekDone : stats.weekTotalLogged} total={stats.weekPlanned} />
            <div className="trn-kpi-pair">
              <div className="trn-kpi-box">
                <span className="trn-kpi-lbl">{t('training.weekTime')}</span>
                <div className="trn-kpi-num">
                  <strong>{stats.weekMinutes}</strong>
                  <span>{t('training.minShort')}</span>
                </div>
                {stats.weekPlannedMinutes > 0 && (
                  <span className="trn-kpi-sub">{t('training.planTarget', { n: stats.weekPlannedMinutes })}</span>
                )}
              </div>
              <div className="trn-kpi-box">
                <span className="trn-kpi-lbl">{t('training.activeDaysLabel')}</span>
                <div className="trn-kpi-num">
                  <strong>{stats.activeDays}</strong>
                  <span>/ 7</span>
                </div>
                <span className="trn-kpi-sub">{t('training.monToSun')}</span>
              </div>
            </div>
          </div>

          <div className="trn-week-cats">
            <div className="trn-week-cats-head">
              <span>{t('training.weekCategoriesTitle')}</span>
              <span className="muted">{t('training.doneVsPlan')}</span>
            </div>
            {stats.weekByCategory.length === 0 ? (
              <p className="muted small">{t('training.trendsEmpty')}</p>
            ) : (
              <div className="trn-wcat-grid">
                {stats.weekByCategory.map((row) => {
                  const meta = CATEGORY_META[row.category];
                  const planPct = Math.round((row.totalMinutes / maxWeekCatMinutes) * 100);
                  const donePct = Math.round((row.doneMinutes / maxWeekCatMinutes) * 100);
                  return (
                    <div key={row.category} className="trn-wcat-row">
                      <div className="trn-wcat-top">
                        <span className="trn-wcat-name">
                          <span className="trn-wcat-ico" aria-hidden>
                            {meta.icon}
                          </span>
                          <span>{t(`training.categories.${row.category}`)}</span>
                          <span className="trn-wcat-count">
                            {row.doneCount}/{row.totalCount}×
                          </span>
                        </span>
                        <span className="trn-wcat-min">
                          <b>{row.doneMinutes}</b>
                          <span> / {t('training.minutes', { n: row.totalMinutes })}</span>
                        </span>
                      </div>
                      <div className="trn-bar-track">
                        <i className="trn-bar-plan" style={{ width: `${planPct}%` }} />
                        <i className="trn-bar-done" style={{ width: `${donePct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="trn-card trn-consistency-card">
          <div className="trn-consistency-head">
            <div className="trn-card-head">
              <h3>{t('training.heatmapTitle')}</h3>
              <span className="muted small trn-consistency-summary">
                {t('training.consistencySummary', {
                  sessions: stats.consistency12w.sessions,
                  hours: hours12w,
                  avg: avgDays12w,
                })}
              </span>
            </div>
            <p className="muted small trn-consistency-desc">{t('training.consistencyExplain')}</p>
          </div>
          <ConsistencyHeatmap logs={scoped.logs} today={today} />
        </section>
      </div>

      {pausedPlan.length > 0 && (
        <details className="trn-card trn-paused">
          <summary>{t('training.pausedSectionTitle', { n: pausedPlan.length })}</summary>
          {pausedPlan.map((item) => (
            <div className="trn-lead" key={item.id}>
              <span>
                {CATEGORY_META[item.category].icon} {person(item)} · {item.title} ·{' '}
                {fmt(addDays(weekStart, (item.weekday + 6) % 7), { weekday: 'short' })}
              </span>
              <div className="trn-paused-actions">
                <button className="btn" onClick={() => togglePlanActive(item.id)}>
                  {t('meds.resume')}
                </button>
                <button className="icon-btn" aria-label={t('common.edit')} onClick={() => setEditing({ item, isNew: false })}>
                  ✎
                </button>
              </div>
            </div>
          ))}
        </details>
      )}
    </>
  );

  return (
    <>
      <ModuleHeader
        title={t('titles.training')}
        onSettings={onSettings}
        memberScope={{ mode: 'participants', allowedIds: miniApps.builtInMembers?.training }}
        actions={
          <WappToolbar
            inHeader
            secondary={
              <>
                {canTogglePlanPause && !isCurrentPlanPaused && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setPlanPaused(pauseTargetId, true);
                      haptic('tap');
                    }}
                  >
                    ⏸ {t('training.pausePlanBtn')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  aria-expanded={quickOpen}
                  onClick={() => {
                    setQuickOpen((o) => {
                      if (!o)
                        setQuickDate(rollingDays[activeDayIndex]?.isFuture ? todayKey : (rollingDays[activeDayIndex]?.ymd ?? todayKey));
                      return !o;
                    });
                  }}
                >
                  ⚡ {t('training.logAdHocBtn')}
                </button>
              </>
            }
            primary={{
              label: t('training.addPlanBtn'),
              icon: 'wappPlus',
              onClick: () => {
                haptic('tap');
                setEditing({ item: newPlanItem(today.getDay(), defaultMemberId), isNew: true });
              },
            }}
          />
        }
      />
      <div className="trn-mod">
        <div className="trn-scroll" ref={scrollRef}>
          {quickOpen && (
            <form className="trn-card trn-quick-form" onSubmit={submitQuickWorkout}>
              {picker}
              <div className="trn-cat-pills">
                {WORKOUT_CATEGORIES.map((c) => (
                  <button key={c} type="button" className={`chip small ${quickCat === c ? 'on' : ''}`} onClick={() => setQuickCat(c)}>
                    {CATEGORY_META[c].icon} {t(`training.categories.${c}`)}
                  </button>
                ))}
              </div>
              <div className="trn-quick-inputs">
                <input
                  type="text"
                  aria-label={t('training.titleLabel')}
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder={t('training.adHocPlaceholder')}
                  autoFocus
                />
                <input
                  type="date"
                  aria-label={t('training.dateLabel')}
                  className="trn-date-input"
                  max={todayKey}
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                />
                <input
                  type="number"
                  aria-label={t('training.durationLabel')}
                  className="trn-dur-input"
                  min={5}
                  max={360}
                  step={5}
                  value={quickMin}
                  onChange={(e) => setQuickMin(e.target.value)}
                />
                <input
                  type="number"
                  aria-label={t('training.distanceLabel')}
                  className="trn-dist-input"
                  min={0.1}
                  max={500}
                  step={0.1}
                  placeholder={t('training.distancePlaceholder')}
                  value={quickDist}
                  onChange={(e) => setQuickDist(e.target.value)}
                />
              </div>
              <div className="trn-quick-extra">
                <div className="trn-feeling-row" role="group" aria-label={t('training.feelingLabel')}>
                  {WORKOUT_FEELINGS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip small ${quickFeeling === f ? 'on' : ''}`}
                      aria-pressed={quickFeeling === f}
                      onClick={() => setQuickFeeling(f)}
                    >
                      {FEELING_EMOJI[f]} {t(`training.feelings.${f}`)}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  aria-label={t('training.notesLabel')}
                  className="trn-note-input"
                  maxLength={240}
                  placeholder={t('training.logNotesPlaceholder')}
                  value={quickNotes}
                  onChange={(e) => setQuickNotes(e.target.value)}
                />
                <button type="submit" className="btn primary" disabled={!quickTitle.trim() || !assigned}>
                  ✓ {t('training.logBtn')}
                </button>
              </div>
            </form>
          )}

          {scoped.plan.length === 0 && scoped.logs.length === 0 ? (
            <section className="trn-card trn-starter">
              <h3>🚀 {t('training.starterTitle')}</h3>
              <p className="muted">{t('training.starterHint')}</p>
              {!quickOpen && picker}
              <div className="trn-starter-grid">
                {(['fullbody', 'runStrength', 'mobilityMix'] as const).map((tpl) => (
                  <button key={tpl} type="button" disabled={!assigned} className="trn-starter-card" onClick={() => applyQuickTemplate(tpl)}>
                    <span className="trn-starter-icon" aria-hidden>
                      {tpl === 'fullbody' ? '🏋️' : tpl === 'runStrength' ? '🏃' : '🧘'}
                    </span>
                    <strong>{t(`training.starterCards.${tpl}.title`)}</strong>
                    <span className="muted small">{t(`training.starterCards.${tpl}.desc`)}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            planContent
          )}
        </div>

        {current && (
          <Modal onClose={() => setDetail(undefined)} label={current.item.title}>
            <div className="modal trn-detail">
              <h2>
                {CATEGORY_META[current.item.category].icon} {current.item.title}
              </h2>
              <p className="trn-detail-meta">
                {person(current.item)}
                <span className="trn-title-sep" aria-hidden>
                  ·
                </span>
                <span>{fmt(current.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                <span className="trn-title-sep" aria-hidden>
                  ·
                </span>
                <span>{t('training.minutes', { n: recorded ? recorded.durationMin : current.item.durationMin })}</span>
                {recorded?.distanceKm !== undefined && (
                  <>
                    <span className="trn-title-sep" aria-hidden>
                      ·
                    </span>
                    <span>
                      {recorded.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 })} {t('training.distanceUnit')}
                    </span>
                  </>
                )}
                {recorded?.feeling && (
                  <>
                    <span className="trn-title-sep" aria-hidden>
                      ·
                    </span>
                    <span>
                      {FEELING_EMOJI[recorded.feeling]} {t(`training.feelings.${recorded.feeling}`)}
                    </span>
                  </>
                )}
              </p>
              {current.item.notes && <p>{current.item.notes}</p>}
              {recorded?.notes && (
                <div className="trn-last-time">
                  <span className="trn-kicker">{t('training.notesLabel')}</span>
                  <p>{recorded.notes}</p>
                </div>
              )}
              {lastTime && (
                <div className="trn-last-time">
                  <span className="trn-kicker">
                    {t('training.lastTimeTitle')} · {fmt(new Date(`${lastTime.date}T12:00:00`), { day: 'numeric', month: 'short' })}
                  </span>
                  <div className="trn-last-time-meta">
                    <span>{t('training.minutes', { n: lastTime.durationMin })}</span>
                    {lastTime.distanceKm !== undefined && (
                      <span>
                        · {lastTime.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 })} {t('training.distanceUnit')}
                      </span>
                    )}
                    {lastTime.feeling && (
                      <span>
                        · {FEELING_EMOJI[lastTime.feeling]} {t(`training.feelings.${lastTime.feeling}`)}
                      </span>
                    )}
                  </div>
                  {lastTime.notes && <p className="muted small">{lastTime.notes}</p>}
                </div>
              )}
              {!recorded && currentYmd <= todayKey && (
                <div className="trn-detail-form">
                  <div className="trn-quick-inputs">
                    <label className="trn-field">
                      <span>{t('training.durationLabel')}</span>
                      <input type="number" min={5} max={360} step={5} value={detailMin} onChange={(e) => setDetailMin(e.target.value)} />
                    </label>
                    <label className="trn-field">
                      <span>{t('training.distanceLabel')}</span>
                      <input
                        type="number"
                        min={0.1}
                        max={500}
                        step={0.1}
                        placeholder={t('training.distancePlaceholder')}
                        value={detailDist}
                        onChange={(e) => setDetailDist(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="trn-feeling-row" role="group" aria-label={t('training.feelingLabel')}>
                    {WORKOUT_FEELINGS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={`chip small ${detailFeeling === f ? 'on' : ''}`}
                        aria-pressed={detailFeeling === f}
                        onClick={() => setDetailFeeling(f)}
                      >
                        {FEELING_EMOJI[f]} {t(`training.feelings.${f}`)}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    aria-label={t('training.notesLabel')}
                    className="trn-note-input"
                    maxLength={240}
                    placeholder={t('training.logNotesPlaceholder')}
                    value={detailNotes}
                    onChange={(e) => setDetailNotes(e.target.value)}
                  />
                </div>
              )}
              <div className="modal-actions">
                <button className="btn" onClick={() => setDetail(undefined)}>
                  {t('common.back')}
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setEditing({ item: current.item, isNew: false });
                    setDetail(undefined);
                  }}
                >
                  {t('common.edit')}
                </button>
                {recorded ? (
                  <button
                    className="btn"
                    onClick={() => {
                      setDeleting(recorded);
                      setDetail(undefined);
                    }}
                  >
                    {t('common.undo')}
                  </button>
                ) : (
                  currentYmd <= todayKey && (
                    <button
                      className="btn primary"
                      onClick={() => {
                        const log = completeWorkout(current.item, currentYmd, {
                          durationMin: Number(detailMin) || current.item.durationMin,
                          distanceKm: parseDistanceInput(detailDist),
                          feeling: detailFeeling,
                          notes: detailNotes,
                        });
                        setDetail(undefined);
                        if (!log) {
                          setError(true);
                          return;
                        }
                        setUndo(log);
                        playSound('todoDone');
                        haptic('tap');
                      }}
                    >
                      {t('training.markDoneBtn')}
                    </button>
                  )
                )}
              </div>
            </div>
          </Modal>
        )}
        {deleting && scoped.logs.includes(deleting) && (
          <ConfirmDialog
            title={t('training.deleteLog')}
            confirmLabel={t('common.delete')}
            onClose={() => setDeleting(undefined)}
            onConfirm={() => {
              removeLog(deleting.id);
              setDeleting(undefined);
            }}
          >
            {person(deleting)} · {deleting.title} · {deleting.date}
          </ConfirmDialog>
        )}
        {undo && scoped.logs.includes(undo) && (
          <OverlayToast
            onClose={() => setUndo(undefined)}
            action={
              <button
                className="btn"
                onClick={() => {
                  removeLog(undo.id);
                  setUndo(undefined);
                }}
              >
                {t('common.undo')}
              </button>
            }
          >
            {undo.title} · {t('common.done')}
          </OverlayToast>
        )}
        {error && (
          <OverlayToast tone="warn" onClose={() => setError(false)}>
            {t('training.changed')}
          </OverlayToast>
        )}
        {editing && (editing.isNew || scoped.plan.includes(editing.item)) && (
          <WorkoutEditor
            initial={editing.item}
            isNew={editing.isNew}
            onSave={(item) => {
              upsertPlanItem(item);
              playSound('eventSaved');
              haptic('tap');
              setEditing(null);
            }}
            onDelete={
              editing.isNew
                ? undefined
                : () => {
                    removePlanItem(editing.item.id);
                    setEditing(null);
                  }
            }
            onClose={() => setEditing(null)}
          />
        )}
      </div>
    </>
  );
}
