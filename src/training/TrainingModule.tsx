import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { onTrainingRequest } from '../lib/trainingNav';
import { Avatar } from '../components/Avatar';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionTab } from '../lib/hooks';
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
  useTraining,
  visibleTrainingFeatures,
  type StarterTemplateId,
  type TrainingFeatureId,
  type WorkoutCategory,
  type WorkoutPlanItem,
  type WorkoutLog,
} from '../lib/training';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { ConsistencyHeatmap, WeekProgressRing } from './TrainingCharts';
import { TrainingWeight } from './TrainingWeight';
import { WorkoutEditor } from './WorkoutEditor';
import './training.css';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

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
  useEffect(
    () =>
      onTrainingRequest((target) => {
        setTab('plan');
        setQuickOpen(false);
        setDetail(target === 'next' && focus.open.length === 1 ? { item: focus.open[0], date: today } : undefined);
      }),
    [setTab, focus, today],
  );
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(undefined), 6000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const pausedPlan = useMemo(() => WEEKDAY_ORDER.flatMap((wd) => scoped.plan.filter((p) => !p.active && p.weekday === wd)), [scoped.plan]);

  const weekStart = useMemo(() => startOfWeek(today, 1), [today]);
  const { weekDays } = stats;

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
  const planContent = (
    <>
      <section className="trn-card trn-focus">
        <span className="trn-kicker">
          {t('common.today')} · {fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
        {focus.open.map((item) => (
          <div className="trn-lead" key={item.id}>
            <div className="trn-lead-copy">
              <h2 className="trn-focus-title">
                {person(item)}
                <span className="trn-title-sep" aria-hidden>
                  ·
                </span>
                <span className="trn-focus-name">{item.title}</span>
              </h2>
              <span className="muted">
                {t('training.minutes', { n: item.durationMin })} · {t('training.open')}
              </span>
            </div>
            <button className="btn primary" onClick={() => setDetail({ item, date: today })}>
              {t('training.openWorkout')} →
            </button>
          </div>
        ))}
        {!focus.open.length && (
          <>
            <h2>{t(focus.planned.length ? 'training.finished' : 'training.restDay')}</h2>
            {focus.next && (
              <span className="trn-next-line">
                <span>{fmt(focus.next.date, { weekday: 'long' })}</span>
                <span className="trn-title-sep" aria-hidden>
                  ·
                </span>
                {person(focus.next.item)}
                <span className="trn-title-sep" aria-hidden>
                  ·
                </span>
                <span>{focus.next.item.title}</span>
              </span>
            )}
          </>
        )}
      </section>
      <div className="trn-layout">
        <section className="trn-card trn-week-grid">
          <h3>{t('training.week')}</h3>
          {weekDays.map((day) => (
            <div className={`trn-day-col ${day.isToday ? 'today' : ''}`} key={day.ymd}>
              <strong>{fmt(day.date, { weekday: 'short', day: 'numeric' })}</strong>
              <div>
                {!day.planned.length && !day.adHoc.length && <span className="muted">{t('training.restDay')}</span>}
                {day.planned.map((item) => {
                  const done = plannedLog(scoped.logs, item, day.ymd);
                  return (
                    <div key={item.id} className="trn-wo-card">
                      <button className="trn-wo-main" onClick={() => setDetail({ item, date: day.date })}>
                        <span>
                          <strong>{item.title}</strong>
                          <small>
                            {person(item)} · {t('training.minutes', { n: item.durationMin })}
                          </small>
                        </span>
                        {done ? (
                          <span className="trn-done" aria-label={t('common.done')}>
                            ✓
                          </span>
                        ) : day.isToday ? (
                          <span className="trn-open">{t('training.open')}</span>
                        ) : null}
                      </button>
                      <button
                        className="icon-btn trn-wo-edit"
                        aria-label={`${t('common.edit')}: ${item.title}`}
                        onClick={() => setEditing({ item, isNew: false })}
                      >
                        ✎
                      </button>
                    </div>
                  );
                })}
                {day.adHoc.map((log) => (
                  <div key={log.id} className="trn-wo-card adhoc">
                    <span className="trn-wo-main">
                      <span>
                        <strong>{log.title}</strong>
                        <small>
                          {person(log)} · {t('training.minutes', { n: log.durationMin })}
                        </small>
                      </span>
                      ✓
                    </span>
                    <button className="icon-btn" aria-label={`${t('common.delete')}: ${log.title}`} onClick={() => setDeleting(log)}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
        <div className="trn-side">
          <section className="trn-card trn-cockpit">
            <h3>{t('training.thisWeek')}</h3>
            <div className="trn-ring-card">
              <WeekProgressRing done={stats.weekPlanned ? stats.weekDone : stats.weekTotalLogged} total={stats.weekPlanned} />
              <div className="trn-kpi-meta">
                <strong>
                  {stats.weekPlanned
                    ? t('training.weekProgress', { done: stats.weekDone, total: stats.weekPlanned })
                    : t('training.loggedCount', { n: stats.weekTotalLogged })}
                </strong>
                <span>
                  {t('training.minutes', { n: stats.weekMinutes })} · {t('training.days', { n: stats.activeDays })}
                </span>
              </div>
            </div>
            <div className="trn-days">
              {weekDays.map((d) => (
                <span key={d.ymd} className={d.isToday ? 'today' : ''}>
                  {fmt(d.date, { weekday: 'short' })}
                  <b>{d.progress}</b>
                </span>
              ))}
            </div>
            {stats.weekStreak > 0 && <span>{t('training.streakWeeks', { n: stats.weekStreak })}</span>}
          </section>
          {pausedPlan.length > 0 && (
            <details className="trn-card">
              <summary>{t('training.pausedSectionTitle', { n: pausedPlan.length })}</summary>
              {pausedPlan.map((item) => (
                <div className="trn-lead" key={item.id}>
                  <span>
                    {person(item)} · {item.title} · {fmt(addDays(weekStart, (item.weekday + 6) % 7), { weekday: 'short' })}
                  </span>
                  <button className="btn" onClick={() => togglePlanActive(item.id)}>
                    {t('meds.resume')}
                  </button>
                  <button className="icon-btn" aria-label={t('common.edit')} onClick={() => setEditing({ item, isNew: false })}>
                    ✎
                  </button>
                </div>
              ))}
            </details>
          )}
        </div>
      </div>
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
              <>
                {planContent}
                <details className="trn-card">
                  <summary>{t('training.history')}</summary>
                  <div className="trn-trends">
                    <section className="trn-card">
                      <h3>🟩 {t('training.heatmapTitle')}</h3>
                      <ConsistencyHeatmap logs={scoped.logs} today={today} />
                    </section>

                    <section className="trn-card">
                      <h3>📊 {t('training.categorySplitTitle')}</h3>
                      {stats.byCategory.length === 0 ? (
                        <p className="muted small">{t('training.trendsEmpty')}</p>
                      ) : (
                        <div className="trn-cat-bars">
                          {stats.byCategory.map((row) => {
                            const meta = CATEGORY_META[row.category];
                            const pct = stats.minutes28d > 0 ? Math.round((row.minutes / stats.minutes28d) * 100) : 0;
                            return (
                              <div key={row.category} className="trn-cat-row">
                                <span>
                                  {meta.icon} {t(`training.categories.${row.category}`)}
                                </span>
                                <span className="trn-bar-track">
                                  <i style={{ width: `${pct}%`, background: meta.color }} />
                                </span>
                                <strong>{row.minutes}m</strong>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                </details>
              </>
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
