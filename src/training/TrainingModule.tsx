import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import {
  CATEGORY_META,
  WORKOUT_CATEGORIES,
  computeTrainingStats,
  defaultTrainingFeature,
  filterTrainingState,
  newPlanItem,
  useTraining,
  visibleTrainingFeatures,
  type StarterTemplateId,
  type TrainingFeatureId,
  type WorkoutCategory,
  type WorkoutPlanItem,
} from '../lib/training';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, scopedMiniAppMembers, useMiniApps } from '../modules/miniAppsStore';
import { BodyFatTrendSvg, ConsistencyHeatmap, WeekProgressRing, WeightTrendSvg } from './TrainingCharts';
import { WorkoutEditor } from './WorkoutEditor';
import './training.css';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

function fmtYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return fmt(new Date(y, m - 1, d), { day: 'numeric', month: 'short' });
}

export function TrainingModule() {
  const {
    state,
    settings,
    upsertPlanItem,
    removePlanItem,
    togglePlanActive,
    applyTemplate,
    togglePlannedDone,
    addQuickLog,
    removeLog,
    upsertWeight,
    removeWeight,
  } = useTraining();
  const { members: allMembers, memberById, selectedIds } = useStore();
  const miniApps = useMiniApps();
  const members = useMemo(() => scopedMiniAppMembers(miniApps, 'training', allMembers), [miniApps, allMembers]);
  const today = useToday();
  const todayKey = dayKey(today);

  const visibleTabs = useMemo(() => visibleTrainingFeatures(settings), [settings]);
  const [tab, setTab] = useState<TrainingFeatureId>(() => defaultTrainingFeature(settings));
  const activeTab: TrainingFeatureId = visibleTabs.includes(tab) ? tab : visibleTabs[0];

  const [editing, setEditing] = useState<{ item: WorkoutPlanItem; isNew: boolean } | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCat, setQuickCat] = useState<WorkoutCategory>('cardio');
  const [quickMin, setQuickMin] = useState('30');

  // Weight & optional body fat quick entry
  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [weightDate, setWeightDate] = useState(todayKey);
  const [weightMemberId, setWeightMemberId] = useState('');

  const activeMemberIds = useMemo(() => effectiveMiniAppMemberIds(miniApps, 'training', selectedIds), [miniApps, selectedIds]);
  const defaultMemberId = activeMemberIds.size === 1 ? [...activeMemberIds][0] : undefined;
  const effectiveWeightMember = defaultMemberId ?? (weightMemberId || undefined);

  const scoped = useMemo(() => filterTrainingState(state, activeMemberIds), [state, activeMemberIds]);
  const stats = useMemo(() => computeTrainingStats(scoped, today), [scoped, today]);

  const pausedPlan = useMemo(() => WEEKDAY_ORDER.flatMap((wd) => scoped.plan.filter((p) => !p.active && p.weekday === wd)), [scoped.plan]);

  const weekStart = useMemo(() => startOfWeek(today, 1), [today]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(weekStart, i);
        const ymd = dayKey(date);
        const planned = scoped.plan.filter((p) => p.active && p.weekday === date.getDay());
        const adHoc = scoped.logs.filter((l) => l.date === ymd && !planned.some((p) => p.id === l.planId));
        return { date, ymd, isToday: ymd === todayKey, planned, adHoc };
      }),
    [weekStart, scoped.plan, scoped.logs, todayKey],
  );

  const submitQuickWorkout = (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    addQuickLog({
      date: todayKey,
      title: quickTitle.trim(),
      category: quickCat,
      durationMin: Math.max(5, Math.min(300, Math.round(Number(quickMin) || 30))),
      feeling: 'good',
      memberId: defaultMemberId,
    });
    playSound('todoDone');
    haptic('tap');
    setQuickTitle('');
    setQuickOpen(false);
  };

  const submitWeight = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(weightKg.replace(',', '.'));
    if (!Number.isFinite(num) || num < 20 || num > 300) return;
    const bfRaw = settings.trackBodyFat && bodyFatPct.trim() ? Number(bodyFatPct.replace(',', '.')) : undefined;
    const bf = bfRaw !== undefined && Number.isFinite(bfRaw) && bfRaw >= 3 && bfRaw <= 65 ? bfRaw : undefined;
    upsertWeight({
      date: weightDate,
      kg: num,
      ...(bf !== undefined ? { bodyFatPct: bf } : {}),
      memberId: effectiveWeightMember,
    });
    playSound('eventSaved');
    haptic('tap');
    setWeightKg('');
    setBodyFatPct('');
  };

  const applyQuickTemplate = (tpl: StarterTemplateId) => {
    applyTemplate(tpl, defaultMemberId);
    playSound('eventSaved');
    haptic('tap');
  };

  const hasToolbar = visibleTabs.length > 1 || activeTab === 'plan';

  return (
    <div className="trn-mod">
      {hasToolbar && (
        <div className="trn-toolbar">
          {visibleTabs.length > 1 && (
            <div className="segmented" role="tablist">
              {visibleTabs.map((tb) => (
                <button
                  key={tb}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tb}
                  className={activeTab === tb ? 'active' : ''}
                  onClick={() => setTab(tb)}
                >
                  {t(`training.tabs.${tb}`)}
                </button>
              ))}
            </div>
          )}

          <div style={{ flex: 1 }} />

          {activeTab === 'plan' && (
            <>
              <button type="button" className="btn" aria-expanded={quickOpen} onClick={() => setQuickOpen((o) => !o)}>
                ⚡ {t('training.logAdHocBtn')}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  haptic('tap');
                  setEditing({ item: newPlanItem(today.getDay(), defaultMemberId), isNew: true });
                }}
              >
                {t('training.addPlanBtn')}
              </button>
            </>
          )}
        </div>
      )}

      <div className="trn-scroll">
        {/* ================= UNIFIED PLAN VIEW (Week + Plan + Trends) ================= */}
        {activeTab === 'plan' && (
          <>
            {/* Compact Training Summary */}
            <div className="trn-cockpit">
              <div className="trn-kpi-card trn-ring-card">
                <WeekProgressRing done={stats.weekDone} total={stats.weekPlanned} />
                <div className="trn-kpi-meta">
                  <span className="trn-kicker">{t('training.thisWeek')}</span>
                  <strong>
                    {stats.weekPlanned > 0
                      ? t('training.weekProgress', { done: stats.weekDone, total: stats.weekPlanned })
                      : t('training.loggedCount', { n: stats.weekTotalLogged })}
                  </strong>
                  <span className="muted small">🔥 {t('training.streakWeeks', { n: stats.weekStreak })}</span>
                </div>
              </div>

              <div className="trn-kpi-card">
                <span className="trn-kicker">{t('training.adherence28d')}</span>
                <div className="trn-big-row">
                  <strong>{stats.adherencePlanned > 0 ? `${stats.adherencePct} %` : '–'}</strong>
                  <span className="muted small">
                    {stats.adherenceDone}/{stats.adherencePlanned}
                  </span>
                </div>
                <div className="trn-bar-track" aria-hidden>
                  <i style={{ width: `${stats.adherencePct}%` }} />
                </div>
                <span className="muted small">{t('training.minutes28d', { n: stats.minutes28d })}</span>
              </div>
            </div>

            {/* Optional quick ad-hoc workout logger */}
            {quickOpen && (
              <form className="trn-card trn-quick-form" onSubmit={submitQuickWorkout}>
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
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder={t('training.adHocPlaceholder')}
                    autoFocus
                  />
                  <input
                    type="number"
                    className="trn-dur-input"
                    min={5}
                    max={300}
                    step={5}
                    value={quickMin}
                    onChange={(e) => setQuickMin(e.target.value)}
                  />
                  <button type="submit" className="btn primary" disabled={!quickTitle.trim()}>
                    ✓ {t('training.logBtn')}
                  </button>
                </div>
              </form>
            )}

            {/* Central Weekly Training Plan */}
            {scoped.plan.length === 0 && scoped.logs.length === 0 ? (
              <section className="trn-card trn-starter">
                <h3>🚀 {t('training.starterTitle')}</h3>
                <p className="muted">{t('training.starterHint')}</p>
                <div className="trn-starter-grid">
                  {(['fullbody', 'runStrength', 'mobilityMix'] as const).map((tpl) => (
                    <button key={tpl} type="button" className="trn-starter-card" onClick={() => applyQuickTemplate(tpl)}>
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
                <div className="trn-week-grid">
                  {weekDays.map((day) => (
                    <section key={day.ymd} className={`trn-day-col ${day.isToday ? 'today' : ''}`}>
                      <header className="trn-day-head">
                        <span className="trn-day-wd">{fmt(day.date, { weekday: 'short' })}</span>
                        <strong>{day.date.getDate()}.</strong>
                      </header>

                      <div className="trn-day-list">
                        {day.planned.map((item) => {
                          const log = scoped.logs.find((l) => l.date === day.ymd && l.planId === item.id);
                          const done = Boolean(log);
                          const member = item.memberId ? memberById.get(item.memberId) : undefined;
                          const meta = CATEGORY_META[item.category];
                          return (
                            <div
                              key={item.id}
                              className={`trn-wo-card ${done ? 'done' : ''}`}
                              style={{ '--wo-c': meta.color } as CSSProperties}
                            >
                              <button
                                type="button"
                                className="trn-wo-main"
                                aria-pressed={done}
                                onClick={() => {
                                  const nowDone = togglePlannedDone(item, day.ymd);
                                  playSound(nowDone ? 'todoDone' : 'shopPop');
                                  haptic('tap');
                                }}
                              >
                                <span className={`trn-wo-check ${done ? 'on' : ''}`} aria-hidden>
                                  {done ? '✓' : meta.icon}
                                </span>
                                <div className="trn-wo-info">
                                  <strong>{item.title}</strong>
                                  <span className="muted small">⏱ {item.durationMin} min</span>
                                </div>
                                {member && <Avatar member={member} size={22} ring={false} />}
                              </button>
                              <button
                                type="button"
                                className="icon-btn trn-wo-edit"
                                title={t('common.edit')}
                                aria-label={`${item.title}: ${t('common.edit')}`}
                                onClick={() => {
                                  haptic('tap');
                                  setEditing({ item, isNew: false });
                                }}
                              >
                                ✎
                              </button>
                            </div>
                          );
                        })}

                        {day.adHoc.map((log) => {
                          const meta = CATEGORY_META[log.category];
                          const member = log.memberId ? memberById.get(log.memberId) : undefined;
                          return (
                            <div key={log.id} className="trn-wo-card done adhoc" style={{ '--wo-c': meta.color } as CSSProperties}>
                              <div className="trn-wo-main">
                                <span className="trn-wo-check on" aria-hidden>
                                  ✓
                                </span>
                                <div className="trn-wo-info">
                                  <strong>{log.title}</strong>
                                  <span className="muted small">⏱ {log.durationMin} min</span>
                                </div>
                                {member && <Avatar member={member} size={20} ring={false} />}
                              </div>
                              <button
                                type="button"
                                className="icon-btn trn-wo-edit"
                                aria-label={t('common.delete')}
                                onClick={() => removeLog(log.id)}
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}

                        {day.planned.length === 0 && day.adHoc.length === 0 && (
                          <span className="trn-rest-day muted small">{t('training.restDay')}</span>
                        )}
                      </div>
                    </section>
                  ))}
                </div>

                {/* Paused plan items (only shown when any exist) */}
                {pausedPlan.length > 0 && (
                  <section className="trn-card trn-paused-section">
                    <div className="trn-paused-head">
                      <span className="trn-kicker">{t('training.pausedSectionTitle', { n: pausedPlan.length })}</span>
                    </div>
                    <div className="trn-paused-list">
                      {pausedPlan.map((item) => {
                        const meta = CATEGORY_META[item.category];
                        const member = item.memberId ? memberById.get(item.memberId) : undefined;
                        const wdKey = (['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const)[item.weekday] ?? 'd1';
                        return (
                          <div key={item.id} className="trn-paused-pill" style={{ '--wo-c': meta.color } as CSSProperties}>
                            <span aria-hidden>{meta.icon}</span>
                            <div className="trn-paused-info">
                              <strong>{item.title}</strong>
                              <span className="muted small">
                                {t(`meds.weekdays.${wdKey}`)} · {item.durationMin} min
                              </span>
                            </div>
                            {member && <Avatar member={member} size={22} ring={false} />}
                            <button type="button" className="btn small" onClick={() => togglePlanActive(item.id)}>
                              {t('meds.resume')}
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={t('common.edit')}
                              onClick={() => setEditing({ item, isNew: false })}
                            >
                              ✎
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Trends directly integrated below the Plan */}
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
          </>
        )}

        {/* ================= OPTIONAL WEIGHT (& BODY FAT) VIEW ================= */}
        {activeTab === 'weight' && (
          <>
            <div className="trn-cockpit">
              <div className="trn-kpi-card">
                <span className="trn-kicker">{t('training.currentWeight')}</span>
                <div className="trn-big-row">
                  <strong>{stats.latestWeight ? `${stats.latestWeight.kg.toFixed(1)} kg` : '–'}</strong>
                  {stats.weightDelta30d !== null && (
                    <span className={`trn-delta ${stats.weightDelta30d <= 0 ? 'down' : 'up'}`}>
                      {stats.weightDelta30d > 0 ? `+${stats.weightDelta30d}` : stats.weightDelta30d} kg
                    </span>
                  )}
                </div>
                <span className="muted small">
                  {settings.goalWeightKg
                    ? `🎯 ${t('training.goalLabel', { kg: settings.goalWeightKg })}`
                    : stats.latestWeight
                      ? fmtYmd(stats.latestWeight.date)
                      : t('training.noWeightYet')}
                </span>
              </div>

              {settings.trackBodyFat && (
                <div className="trn-kpi-card">
                  <span className="trn-kicker">{t('training.currentBodyFat')}</span>
                  <div className="trn-big-row">
                    <strong>{stats.latestBodyFat ? `${stats.latestBodyFat.pct.toFixed(1)} %` : '–'}</strong>
                    {stats.bodyFatDelta30d !== null && (
                      <span className={`trn-delta ${stats.bodyFatDelta30d <= 0 ? 'down' : 'up'}`}>
                        {stats.bodyFatDelta30d > 0 ? `+${stats.bodyFatDelta30d}` : stats.bodyFatDelta30d} %
                      </span>
                    )}
                  </div>
                  <span className="muted small">
                    {settings.goalBodyFatPct
                      ? `🎯 ${t('training.goalBodyFatLabel', { pct: settings.goalBodyFatPct })}`
                      : stats.latestBodyFat
                        ? fmtYmd(stats.latestBodyFat.date)
                        : t('training.noBodyFatYet')}
                  </span>
                </div>
              )}
            </div>

            <div className="trn-weight-layout">
              <div className="trn-weight-charts">
                <section className="trn-card">
                  <h3>📈 {t('training.weightChartTitle')}</h3>
                  <WeightTrendSvg weights={scoped.weights} goalKg={settings.goalWeightKg} />
                </section>

                {settings.trackBodyFat && (
                  <section className="trn-card">
                    <h3>🔥 {t('training.bodyFatChartTitle')}</h3>
                    <BodyFatTrendSvg weights={scoped.weights} goalPct={settings.goalBodyFatPct} />
                  </section>
                )}
              </div>

              <section className="trn-card">
                <h3>⚖️ {settings.trackBodyFat ? t('training.addWeightAndFatTitle') : t('training.addWeightTitle')}</h3>
                <form className="trn-weight-form" onSubmit={submitWeight}>
                  {members.length > 0 && selectedIds.size !== 1 && (
                    <div className="trn-member-pills">
                      <button
                        type="button"
                        className={`chip small ${weightMemberId === '' ? 'on' : 'off'}`}
                        onClick={() => setWeightMemberId('')}
                      >
                        {t('training.personNone')}
                      </button>
                      {members.map((m) => {
                        const on = weightMemberId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`chip small ${on ? 'on' : 'off'}`}
                            style={{
                              borderColor: on ? m.color : undefined,
                              background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                            }}
                            onClick={() => setWeightMemberId(m.id)}
                          >
                            <Avatar member={m} size={20} ring={false} />
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="trn-weight-inputs">
                    <input
                      type="number"
                      step="0.1"
                      min="20"
                      max="300"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="75.5 kg"
                    />
                    {settings.trackBodyFat && (
                      <input
                        type="number"
                        step="0.1"
                        min="3"
                        max="65"
                        value={bodyFatPct}
                        onChange={(e) => setBodyFatPct(e.target.value)}
                        placeholder={t('training.bodyFatPlaceholder')}
                      />
                    )}
                    <input type="date" value={weightDate} onChange={(e) => setWeightDate(e.target.value)} />
                    <button type="submit" className="btn primary" disabled={!weightKg.trim()}>
                      {t('common.save')}
                    </button>
                  </div>
                </form>

                {scoped.weights.length > 0 && (
                  <div className="trn-weight-list">
                    {[...scoped.weights]
                      .reverse()
                      .slice(0, 12)
                      .map((w) => {
                        const m = w.memberId ? memberById.get(w.memberId) : undefined;
                        return (
                          <div key={`${w.date}:${w.memberId ?? ''}`} className="trn-weight-row">
                            <span>{fmtYmd(w.date)}</span>
                            {m && <Avatar member={m} size={18} ring={false} />}
                            <div className="trn-weight-vals">
                              <strong>{w.kg.toFixed(1)} kg</strong>
                              {settings.trackBodyFat && typeof w.bodyFatPct === 'number' && (
                                <span className="trn-bf-tag">{w.bodyFatPct.toFixed(1)} %</span>
                              )}
                            </div>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={t('common.delete')}
                              onClick={() => removeWeight(w.date, w.memberId)}
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      {editing && (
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
