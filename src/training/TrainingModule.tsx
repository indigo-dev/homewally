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
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import {
  CATEGORY_META,
  WORKOUT_CATEGORIES,
  computeTrainingStats,
  defaultTrainingFeature,
  filterTrainingState,
  newPlanItem,
  plannedLog,
  trainingFocus,
  trainingParticipants,
  trainingRollingDays,
  useTraining,
  visibleTrainingFeatures,
  type StarterTemplateId,
  type TrainingFeatureId,
  type TrainingRollingDay,
  type WorkoutCategory,
  type WorkoutPlanItem,
  type WorkoutLog,
} from '../lib/training';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { ConsistencyHeatmap, WeekProgressRing } from './TrainingCharts';
import { TrainingCarousel } from './TrainingCarousel';
import { TrainingWeight } from './TrainingWeight';
import { WorkoutEditor } from './WorkoutEditor';
import './training.css';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const CAROUSEL_PAST_DAYS = 7;
const CAROUSEL_FUTURE_DAYS = 7;

export function TrainingModule() {
  const { state, settings, upsertPlanItem, removePlanItem, togglePlanActive, applyTemplate, completeWorkout, addQuickLog, removeLog } =
    useTraining();
  const { members: allMembers, memberById, selectedIds } = useStore();
  const miniApps = useMiniApps();
  const members = useMemo(() => trainingParticipants(allMembers, miniApps.builtInMembers?.training), [miniApps, allMembers]);
  const today = useToday();
  const todayKey = dayKey(today);

  const visibleTabs = useMemo(() => visibleTrainingFeatures(settings), [settings]);
  const [activeTab, setTab] = useSessionTab<TrainingFeatureId>('training', defaultTrainingFeature(settings), visibleTabs);
  const scrollRef = useSessionScroll<HTMLDivElement>(`training:scroll:${activeTab}`);

  const [editing, setEditing] = useState<{ item: WorkoutPlanItem; isNew: boolean } | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCat, setQuickCat] = useState<WorkoutCategory>('cardio');
  const [quickMin, setQuickMin] = useState('30');
  const [choice, setChoice] = useState<string | null>('');
  const [detail, setDetail] = useState<{ item: WorkoutPlanItem; date: Date }>();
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
  const stats = useMemo(() => computeTrainingStats({ ...scoped, weights: [] }, today), [scoped, today]);
  const focus = useMemo(() => trainingFocus(scoped, today), [scoped, today]);
  const rollingDays = useMemo(() => trainingRollingDays(scoped, today, CAROUSEL_PAST_DAYS, CAROUSEL_FUTURE_DAYS), [scoped, today]);
  const activeDayIndex = Math.max(0, Math.min(rollingDays.length - 1, CAROUSEL_PAST_DAYS + dayOffset));
  const handleSelectDayIndex = useCallback(
    (nextIdx: number) => {
      setDayOffset(nextIdx - CAROUSEL_PAST_DAYS);
    },
    [setDayOffset],
  );
  useEffect(
    () =>
      onTrainingRequest((target) => {
        setTab('plan');
        setQuickOpen(false);
        setDayOffset(0);
        setDetail(target === 'next' && focus.open.length === 1 ? { item: focus.open[0], date: today } : undefined);
      }),
    [setDayOffset, setTab, focus, today],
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
    addQuickLog({
      date: todayKey,
      title: quickTitle.trim(),
      category: quickCat,
      durationMin: Math.max(5, Math.min(300, Math.round(Number(quickMin) || 30))),
      feeling: 'good',
      memberId: assignee ?? undefined,
    });
    playSound('todoDone');
    haptic('tap');
    setQuickTitle('');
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
  const recorded = current && plannedLog(scoped.logs, current.item, dayKey(current.date));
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
      {/* 1. Top full-width Floating Day Carousel (Anordnung A) */}
      <TrainingCarousel
        days={rollingDays}
        todayIndex={CAROUSEL_PAST_DAYS}
        index={activeDayIndex}
        logs={scoped.logs}
        justCheckedKey={justCheckedKey}
        onSelectIndex={handleSelectDayIndex}
        onTogglePlanned={togglePlannedWorkout}
        onOpenDetail={(item, date) => setDetail({ item, date })}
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
              <div className="trn-cat-grid">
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
    <div className="trn-mod">
      <WappToolbar
        tabs={visibleTabs.map((tb) => ({ id: tb, label: t(`training.tabs.${tb}`) }))}
        value={activeTab}
        ariaLabel={t('titles.training')}
        onChange={setTab}
        secondary={
          activeTab === 'plan' ? (
            <button type="button" className="btn" aria-expanded={quickOpen} onClick={() => setQuickOpen((o) => !o)}>
              ⚡ {t('training.logAdHocBtn')}
            </button>
          ) : undefined
        }
        primary={
          activeTab === 'plan'
            ? {
                label: t('training.addPlanBtn'),
                icon: 'wappPlus',
                onClick: () => {
                  haptic('tap');
                  setEditing({ item: newPlanItem(today.getDay(), defaultMemberId), isNew: true });
                },
              }
            : null
        }
      />

      <div className="trn-scroll" ref={scrollRef}>
        {activeTab === 'plan' ? (
          <>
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
                    type="number"
                    aria-label={t('training.durationLabel')}
                    className="trn-dur-input"
                    min={5}
                    max={300}
                    step={5}
                    value={quickMin}
                    onChange={(e) => setQuickMin(e.target.value)}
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
                    <button
                      key={tpl}
                      type="button"
                      disabled={!assigned}
                      className="trn-starter-card"
                      onClick={() => applyQuickTemplate(tpl)}
                    >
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
          </>
        ) : (
          <TrainingWeight
            key={JSON.stringify([...activeMemberIds])}
            members={selected}
            memberId={defaultMemberId}
            today={today}
            allowLegacy={!activeMemberIds.size}
          />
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
              <span>{t('training.minutes', { n: current.item.durationMin })}</span>
            </p>
            {current.item.notes && <p>{current.item.notes}</p>}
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
                dayKey(current.date) <= todayKey && (
                  <button
                    className="btn primary"
                    onClick={() => {
                      const log = completeWorkout(current.item, dayKey(current.date));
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
  );
}
