import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import {
  computeCleaningMetrics,
  computeFairness,
  daysUntilDue,
  newCleaningTask,
  parseYmd,
  seedCleaningStarter,
  supportsWeekday,
  useCleaning,
  type CleaningTask,
} from '../lib/cleaning';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import type { Member } from '../types';
import { CleaningIcon } from './CleaningIcon';
import { CleaningTaskEditor } from './CleaningTaskEditor';
import './cleaning.css';

type CleaningView = 'upcoming' | 'people';
const OPEN_LANE_ID = '__open__';

interface ToastState {
  message: string;
  undoLogId?: string;
}

export function CleaningModule() {
  const lang = useLanguage();
  const today = useToday();
  const { members, memberById, deviceMemberId } = useStore();
  const miniApps = useMiniApps();
  const { state, settings, upsertTask, removeTask, toggleStep, completeTask, undoLog, reassignTask, snoozeTask } = useCleaning();

  // Respect Wapp member scoping (`builtInMembers.cleaning`)
  const scopedMembers = useMemo(() => {
    const allowed = miniApps.builtInMembers?.cleaning;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.cleaning]);

  const memberIds = useMemo(() => scopedMembers.map((m) => m.id), [scopedMembers]);
  const defaultFilter = deviceMemberId && memberIds.includes(deviceMemberId) ? deviceMemberId : 'all';

  const [view, setView] = useState<CleaningView>('upcoming');
  const [filterMemberId, setFilterMemberId] = useState<string>(() => defaultFilter);
  const effectiveFilter = filterMemberId === 'all' || memberIds.includes(filterMemberId) ? filterMemberId : 'all';

  const [editing, setEditing] = useState<{ task: CleaningTask; isNew: boolean } | null>(null);
  const [swapTask, setSwapTask] = useState<CleaningTask | null>(null);
  const [whoDidTask, setWhoDidTask] = useState<CleaningTask | null>(null);
  const [showFairnessModal, setShowFairnessModal] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverLane, setDragOverLane] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, undoLogId?: string) => {
    setToast({ message, undoLogId });
    window.setTimeout(() => setToast((cur) => (cur?.message === message ? null : cur)), 4500);
  };

  const fairness = useMemo(
    () => computeFairness(state.logs, memberIds, settings.fairnessWindowDays, today),
    [state.logs, memberIds, settings.fairnessWindowDays, today],
  );
  const fairnessByMember = useMemo(() => new Map(fairness.rows.map((r) => [r.memberId, r])), [fairness.rows]);
  const metrics = useMemo(() => computeCleaningMetrics(state.tasks, memberIds, today), [state.tasks, memberIds, today]);

  const activeTasks = useMemo(
    () =>
      state.tasks
        .filter((task) => task.active)
        .map((task) => ({ task, days: daysUntilDue(task.dueDate, today) }))
        .sort((a, b) => a.days - b.days || a.task.title.localeCompare(b.task.title)),
    [state.tasks, today],
  );

  const filteredTasks = useMemo(() => {
    if (effectiveFilter === 'all') return activeTasks;
    return activeTasks.filter(({ task }) => task.assigneeId === effectiveFilter || task.taskAssign === 'open' || !task.assigneeId);
  }, [activeTasks, effectiveFilter]);

  const grouped = useMemo(() => {
    const now: typeof filteredTasks = [];
    const week: typeof filteredTasks = [];
    const later: typeof filteredTasks = [];
    for (const item of filteredTasks) {
      if (item.days <= 0) now.push(item);
      else if (item.days <= 7) week.push(item);
      else later.push(item);
    }
    return { now, week, later };
  }, [filteredTasks]);

  const swimlanes = useMemo(() => {
    const resSet = new Set(memberIds);
    const openTasks = activeTasks.filter(({ task }) => task.taskAssign === 'open' || !task.assigneeId || !resSet.has(task.assigneeId));
    const lanes: { id: string; member?: Member; items: typeof activeTasks }[] = [];
    for (const m of scopedMembers) {
      lanes.push({ id: m.id, member: m, items: activeTasks.filter(({ task }) => task.assigneeId === m.id && task.taskAssign !== 'open') });
    }
    lanes.push({ id: OPEN_LANE_ID, items: openTasks });
    return lanes;
  }, [activeTasks, scopedMembers, memberIds]);

  const memberTaskCounts = useMemo(() => {
    const map = new Map<string, { total: number; dueNow: number }>();
    for (const m of scopedMembers) map.set(m.id, { total: 0, dueNow: 0 });
    for (const { task, days } of activeTasks) {
      if (!task.assigneeId) continue;
      const entry = map.get(task.assigneeId);
      if (!entry) continue;
      entry.total++;
      if (days <= 0) entry.dueNow++;
    }
    return map;
  }, [activeTasks, scopedMembers]);

  const weekdayShort = (wd: number) => fmt(new Date(2024, 0, 7 + wd), { weekday: 'short' });

  const dueLabel = (days: number) => {
    if (days < 0) return t('cleaning.overdueDays', { n: Math.abs(days) });
    if (days === 0) return t('common.today');
    if (days === 1) return t('common.tomorrow');
    return t('dashboard.inDays', { n: days });
  };

  const scheduleMeta = (task: CleaningTask) => {
    const freqText = t(`cleaning.freq.${task.frequency}`);
    if (supportsWeekday(task.frequency) && task.weekday !== undefined) {
      return `${freqText} · ${weekdayShort(task.weekday)}`;
    }
    return freqText;
  };

  const handleComplete = (task: CleaningTask, byMemberId: string) => {
    const entry = completeTask(task.id, byMemberId, memberIds, today);
    if (!entry) return;
    playSound('todoDone');
    haptic('match');
    const who = memberById.get(byMemberId)?.name ?? '';
    const msg = settings.fairnessEnabled
      ? t('cleaning.completedToastPts', { title: task.title, name: who, pts: task.points })
      : who
        ? t('cleaning.completedToast', { title: task.title, name: who })
        : t('cleaning.completedToastPlain', { title: task.title });
    showToast(msg, entry.id);
  };

  const triggerComplete = (task: CleaningTask) => {
    if (task.assigneeId) {
      handleComplete(task, task.assigneeId);
      return;
    }
    if (deviceMemberId && memberIds.includes(deviceMemberId)) {
      handleComplete(task, deviceMemberId);
      return;
    }
    if (scopedMembers.length === 1) {
      handleComplete(task, scopedMembers[0].id);
      return;
    }
    if (scopedMembers.length === 0) {
      handleComplete(task, 'household');
      return;
    }
    setWhoDidTask(task);
  };

  const handleReassign = (task: CleaningTask, nextMemberId?: string) => {
    reassignTask(task.id, nextMemberId);
    playSound('shopPop');
    haptic('tap');
    if (nextMemberId) {
      const name = memberById.get(nextMemberId)?.name ?? '';
      showToast(t('cleaning.swappedToast', { title: task.title, name }));
    } else {
      showToast(t('cleaning.movedToOpenToast', { title: task.title }));
    }
  };

  const renderTaskCard = (task: CleaningTask, days: number, inLane = false) => {
    const assignee = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
    const overdue = days < 0;
    const dueToday = days === 0;
    return (
      <article
        key={task.id}
        draggable={inLane}
        onDragStart={inLane ? () => setDragTaskId(task.id) : undefined}
        onDragEnd={
          inLane
            ? () => {
                setDragTaskId(null);
                setDragOverLane(null);
              }
            : undefined
        }
        className={`cl-card ${inLane ? 'in-lane' : ''} ${overdue ? 'overdue' : dueToday ? 'due-today' : ''}`}
        style={{ '--task-c': task.color } as CSSProperties}
      >
        <span className="cl-card-bar" aria-hidden />
        <div className="cl-card-top">
          <button
            type="button"
            className="cl-card-ico"
            style={{ background: `color-mix(in srgb, ${task.color} 16%, var(--surface-2))`, color: task.color }}
            onClick={() => setEditing({ task, isNew: false })}
            aria-label={t('common.edit')}
          >
            <CleaningIcon icon={task.icon} size={22} />
          </button>
          <div className="cl-card-main">
            <button type="button" className="cl-card-title" onClick={() => setEditing({ task, isNew: false })}>
              {task.title}
            </button>
            <div className="cl-card-meta">
              <span className={`cl-due-pill ${overdue ? 'danger' : dueToday ? 'warn' : ''}`}>{dueLabel(days)}</span>
              <span className="muted small">{scheduleMeta(task)}</span>
              {settings.fairnessEnabled && <span className="cl-pts-pill">{task.points} ★</span>}
            </div>
          </div>
          {!inLane && (
            <div className="cl-card-who">
              {assignee ? (
                <button
                  type="button"
                  className="cl-who-pill"
                  title={t('cleaning.swapTitle')}
                  onClick={() => {
                    haptic('tap');
                    setSwapTask(task);
                  }}
                >
                  <Avatar member={assignee} size={24} ring={false} />
                  <span>{assignee.name}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="cl-who-pill open"
                  onClick={() => {
                    haptic('tap');
                    setSwapTask(task);
                  }}
                >
                  {t('cleaning.openLabel')}
                </button>
              )}
            </div>
          )}
        </div>

        {task.steps.length > 0 && (
          <ul className="cl-steps">
            {task.steps.map((step, i) => {
              const checked = task.stepsDone.includes(i);
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`cl-step ${checked ? 'done' : ''}`}
                    aria-pressed={checked}
                    onClick={() => {
                      const nowDone = toggleStep(task.id, i);
                      playSound(nowDone ? 'shopPop' : 'shopPop');
                      haptic('tap');
                    }}
                  >
                    <span className="cl-step-box" aria-hidden>
                      {checked ? '✓' : ''}
                    </span>
                    <span>{step}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {task.notes && <p className="cl-card-note muted small">{task.notes}</p>}

        <div className="cl-card-actions">
          <button
            type="button"
            className="btn primary cl-done-btn"
            onClick={() => {
              haptic('tap');
              triggerComplete(task);
            }}
          >
            ✓ {t('cleaning.doneBtn')}
          </button>
          {scopedMembers.length > 1 && (
            <button
              type="button"
              className="btn cl-mini-btn"
              title={t('cleaning.swapBtn')}
              aria-label={t('cleaning.swapBtn')}
              onClick={() => {
                haptic('tap');
                setSwapTask(task);
              }}
            >
              ↻
            </button>
          )}
          <button
            type="button"
            className="btn cl-mini-btn"
            title={t('cleaning.snoozeBtn')}
            onClick={() => {
              snoozeTask(task.id, 1);
              playSound('shopPop');
              haptic('tap');
              showToast(t('cleaning.snoozedToast', { title: task.title }));
            }}
          >
            +1d
          </button>
        </div>
      </article>
    );
  };

  const recentLogs = state.logs.slice(0, 5);
  const nextAssigneeForNew = settings.fairnessEnabled
    ? (fairness.nextRecommendedId ?? scopedMembers[0]?.id)
    : effectiveFilter !== 'all'
      ? effectiveFilter
      : scopedMembers[0]?.id;

  return (
    <div className="cl-mod">
      <div className="cl-toolbar">
        {state.tasks.length > 0 && (
          <div className="segmented" role="tablist" aria-label={t('titles.cleaning')}>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'upcoming'}
              className={view === 'upcoming' ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setView('upcoming');
              }}
            >
              {t('cleaning.views.upcoming')}
              {metrics.overdueCount + metrics.dueTodayCount > 0 ? ` · ${metrics.overdueCount + metrics.dueTodayCount}` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'people'}
              className={view === 'people' ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setView('people');
              }}
            >
              {t('cleaning.views.people')}
            </button>
          </div>
        )}

        <div style={{ flex: 1 }} />

        <div className="cl-toolbar-actions">
          {settings.fairnessEnabled && state.tasks.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setShowFairnessModal(true);
              }}
            >
              ⚖️ {t('cleaning.fairnessBtn')}
            </button>
          )}
          {state.logs.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setShowLogModal(true);
              }}
            >
              📜 {t('cleaning.logBtn')}
            </button>
          )}
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setEditing({ task: newCleaningTask(nextAssigneeForNew, today), isNew: true });
            }}
          >
            {t('cleaning.addTaskBtn')}
          </button>
        </div>
      </div>

      {toast && (
        <OverlayToast
          tone="ok"
          action={
            toast.undoLogId ? (
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  if (toast.undoLogId) undoLog(toast.undoLogId);
                  setToast(null);
                  haptic('tap');
                }}
              >
                {t('dashboard.undo')}
              </button>
            ) : undefined
          }
        >
          {toast.message}
        </OverlayToast>
      )}

      <div className="cl-scroll">
        {state.tasks.length === 0 ? (
          <div className="cl-empty">
            <div className="cl-empty-orb" aria-hidden>
              🧽
            </div>
            <h3>{t('cleaning.emptyTitle')}</h3>
            <p className="muted">{t('cleaning.emptyHint')}</p>
            <div className="cl-empty-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  seedCleaningStarter(memberIds, lang, today);
                  playSound('eventSaved');
                  haptic('match');
                }}
              >
                ✨ {t('cleaning.seedStarterBtn')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  haptic('tap');
                  setEditing({ task: newCleaningTask(scopedMembers[0]?.id, today), isNew: true });
                }}
              >
                {t('cleaning.addTaskBtn')}
              </button>
            </div>
          </div>
        ) : view === 'upcoming' ? (
          <div className="cl-split">
            <div className="cl-main-col">
              {scopedMembers.length > 1 && (
                <div className="cl-member-bar" role="group" aria-label={t('cleaning.filterMemberLabel')}>
                  <button
                    type="button"
                    className={`chip ${effectiveFilter === 'all' ? 'on' : 'off'}`}
                    aria-pressed={effectiveFilter === 'all'}
                    onClick={() => {
                      haptic('tap');
                      setFilterMemberId('all');
                    }}
                  >
                    {t('common.all')}
                  </button>
                  {scopedMembers.map((m) => {
                    const on = effectiveFilter === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`chip ${on ? 'on' : 'off'}`}
                        style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                        aria-pressed={on}
                        onClick={() => {
                          haptic('tap');
                          setFilterMemberId(on ? 'all' : m.id);
                        }}
                      >
                        <Avatar member={m} size={22} ring={false} />
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {grouped.now.length > 0 ? (
                <section className="cl-group">
                  <div className="cl-group-head">
                    <h3>{t('cleaning.groups.now')}</h3>
                    <span className="cl-group-count">{grouped.now.length}</span>
                  </div>
                  <div className="cl-card-grid">{grouped.now.map(({ task, days }) => renderTaskCard(task, days))}</div>
                </section>
              ) : (
                <section className="cl-calm-banner">
                  <span className="cl-calm-check" aria-hidden>
                    ✓
                  </span>
                  <div>
                    <strong>{t('cleaning.allCaughtUp')}</strong>
                    <span className="muted small">{t('cleaning.allCaughtUpHint')}</span>
                  </div>
                </section>
              )}

              {grouped.week.length > 0 && (
                <section className="cl-group">
                  <div className="cl-group-head">
                    <h3>{t('cleaning.groups.week')}</h3>
                    <span className="cl-group-count">{grouped.week.length}</span>
                  </div>
                  <div className="cl-card-grid">{grouped.week.map(({ task, days }) => renderTaskCard(task, days))}</div>
                </section>
              )}

              {grouped.later.length > 0 && (
                <section className="cl-group">
                  <div className="cl-group-head">
                    <h3>{t('cleaning.groups.later')}</h3>
                    <span className="cl-group-count">{grouped.later.length}</span>
                  </div>
                  <div className="cl-card-grid">{grouped.later.map(({ task, days }) => renderTaskCard(task, days))}</div>
                </section>
              )}
            </div>

            <aside className="cl-side-col">
              {scopedMembers.length > 0 && (
                <section className="cl-side-card">
                  <div className="cl-side-head">
                    <h4>{t('cleaning.peopleSummaryTitle')}</h4>
                  </div>
                  <div className="cl-people-list">
                    {scopedMembers.map((m) => {
                      const stats = memberTaskCounts.get(m.id) ?? { total: 0, dueNow: 0 };
                      const fRow = fairnessByMember.get(m.id);
                      const active = effectiveFilter === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`cl-person-row ${active ? 'active' : ''}`}
                          onClick={() => {
                            haptic('tap');
                            setFilterMemberId(active ? 'all' : m.id);
                          }}
                        >
                          <Avatar member={m} size={32} ring={false} />
                          <div className="cl-person-meta">
                            <strong>{m.name}</strong>
                            <span className="muted small">
                              {stats.dueNow > 0
                                ? t('cleaning.memberDueNow', { n: stats.dueNow })
                                : t('cleaning.memberTasksCount', { n: stats.total })}
                              {settings.fairnessEnabled && fRow ? ` · ${fRow.points} ★` : ''}
                            </span>
                          </div>
                          {stats.dueNow > 0 && <span className="cl-person-badge">{stats.dueNow}</span>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {settings.fairnessEnabled && (
                <button
                  type="button"
                  className="cl-side-card cl-side-btn"
                  onClick={() => {
                    haptic('tap');
                    setShowFairnessModal(true);
                  }}
                >
                  <div className="cl-side-head">
                    <h4>⚖️ {t('cleaning.fairnessScoreLabel')}</h4>
                    <strong className="cl-fairness-pct">{fairness.balancePct} %</strong>
                  </div>
                  <div className="cl-meter" aria-hidden>
                    <i
                      style={{
                        width: `${fairness.balancePct}%`,
                        background: fairness.balancePct >= 80 ? 'var(--ok)' : fairness.balancePct >= 55 ? '#f59e0b' : 'var(--accent)',
                      }}
                    />
                  </div>
                  <span className="muted small">
                    {t('cleaning.fairnessWindowSummary', { pts: fairness.totalPoints, n: fairness.totalCount })}
                  </span>
                </button>
              )}

              {recentLogs.length > 0 && (
                <section className="cl-side-card">
                  <div className="cl-side-head">
                    <h4>{t('cleaning.recentTitle')}</h4>
                    {state.logs.length > 5 && (
                      <button type="button" className="link small" onClick={() => setShowLogModal(true)}>
                        {t('common.all')}
                      </button>
                    )}
                  </div>
                  <ul className="cl-recent-list">
                    {recentLogs.map((entry) => {
                      const who = memberById.get(entry.memberId);
                      return (
                        <li key={entry.id} className="cl-recent-item">
                          <span className="cl-recent-ico" style={{ color: entry.color }}>
                            <CleaningIcon icon={entry.icon} size={18} />
                          </span>
                          <div className="cl-recent-text">
                            <strong>{entry.taskTitle}</strong>
                            <span className="muted small">
                              {who ? `${who.name} · ` : ''}
                              {fmt(parseYmd(entry.date), { day: 'numeric', month: 'short' })}
                              {settings.fairnessEnabled ? ` · +${entry.points} ★` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="icon-btn small"
                            title={t('dashboard.undo')}
                            aria-label={t('dashboard.undo')}
                            onClick={() => {
                              undoLog(entry.id);
                              playSound('shopPop');
                              haptic('tap');
                            }}
                          >
                            ↩
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        ) : (
          <div className="cl-swimlanes">
            {swimlanes.map((lane) => {
              const isOpen = lane.id === OPEN_LANE_ID;
              const fRow = lane.member ? fairnessByMember.get(lane.member.id) : undefined;
              return (
                <section
                  key={lane.id}
                  className={`cl-lane ${isOpen ? 'is-open' : ''} ${dragOverLane === lane.id ? 'drop-over' : ''}`}
                  style={lane.member ? ({ '--lane-c': lane.member.color } as CSSProperties) : undefined}
                  onDragOver={(e) => {
                    if (!dragTaskId) return;
                    e.preventDefault();
                    if (dragOverLane !== lane.id) setDragOverLane(lane.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverLane === lane.id) setDragOverLane(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = state.tasks.find((x) => x.id === dragTaskId);
                    setDragTaskId(null);
                    setDragOverLane(null);
                    if (!dropped) return;
                    handleReassign(dropped, isOpen ? undefined : lane.id);
                  }}
                >
                  <div className="cl-lane-head">
                    {lane.member ? (
                      <Avatar member={lane.member} size={40} ring={false} />
                    ) : (
                      <span className="cl-lane-open-orb" aria-hidden>
                        ✨
                      </span>
                    )}
                    <div className="cl-lane-meta">
                      <strong>{lane.member ? lane.member.name : t('cleaning.openLabel')}</strong>
                      <span className="muted small">
                        {isOpen
                          ? t('cleaning.openLaneHint')
                          : settings.fairnessEnabled && fRow
                            ? `${fRow.points} ★ · ${t('cleaning.completedCount', { n: fRow.count })}`
                            : t('cleaning.memberTasksCount', { n: lane.items.length })}
                      </span>
                    </div>
                    <span className="cl-lane-count">{lane.items.length}</span>
                  </div>
                  <div className="cl-lane-track">
                    {lane.items.length === 0 ? (
                      <div className="cl-lane-empty muted small">{t('cleaning.laneEmpty')}</div>
                    ) : (
                      lane.items.map(({ task, days }) => renderTaskCard(task, days, true))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <CleaningTaskEditor
          initial={editing.task}
          isNew={editing.isNew}
          members={scopedMembers}
          fairnessEnabled={settings.fairnessEnabled}
          today={today}
          onSave={upsertTask}
          onDelete={removeTask}
          onClose={() => setEditing(null)}
        />
      )}

      {swapTask && (
        <Modal onClose={() => setSwapTask(null)} label={t('cleaning.swapTitle')}>
          <div className="modal event-editor cl-dialog-compact">
            <div className="event-editor-head">
              <h2>{t('cleaning.swapTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setSwapTask(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <p className="muted cl-dialog-hint">{t('cleaning.swapHint', { title: swapTask.title })}</p>
            <div className="chip-row">
              {scopedMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip ${swapTask.assigneeId === m.id ? 'on' : 'off'}`}
                  style={
                    swapTask.assigneeId === m.id
                      ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` }
                      : undefined
                  }
                  onClick={() => {
                    handleReassign(swapTask, m.id);
                    setSwapTask(null);
                  }}
                >
                  <Avatar member={m} size={24} ring={false} />
                  {m.name}
                </button>
              ))}
              <button
                type="button"
                className={`chip ${!swapTask.assigneeId ? 'on tinted' : 'off'}`}
                onClick={() => {
                  handleReassign(swapTask, undefined);
                  setSwapTask(null);
                }}
              >
                {t('cleaning.openLabel')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {whoDidTask && (
        <Modal onClose={() => setWhoDidTask(null)} label={t('cleaning.whoDidTitle')}>
          <div className="modal event-editor cl-dialog-compact">
            <div className="event-editor-head">
              <h2>{t('cleaning.whoDidTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setWhoDidTask(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <p className="muted cl-dialog-hint">{t('cleaning.whoDidHint', { title: whoDidTask.title })}</p>
            <div className="chip-row">
              {scopedMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="chip"
                  onClick={() => {
                    handleComplete(whoDidTask, m.id);
                    setWhoDidTask(null);
                  }}
                >
                  <Avatar member={m} size={24} ring={false} />
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {showFairnessModal && (
        <Modal onClose={() => setShowFairnessModal(false)} label={t('cleaning.fairnessBtn')}>
          <div className="modal cl-dialog-wide">
            <div className="cl-dialog-head">
              <h2>⚖️ {t('cleaning.fairnessBtn')}</h2>
              <button type="button" className="icon-btn" onClick={() => setShowFairnessModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="cl-dialog-body">
              <p className="muted cl-dialog-hint">
                {t('cleaning.fairnessWindowSummary', { pts: fairness.totalPoints, n: fairness.totalCount })} · {fairness.balancePct} %
              </p>
              <div className="cl-fair-list">
                {fairness.rows.map((row) => {
                  const m = memberById.get(row.memberId);
                  if (!m) return null;
                  return (
                    <div key={row.memberId} className="cl-fair-row">
                      <Avatar member={m} size={32} ring={false} />
                      <div className="cl-fair-info">
                        <div className="cl-fair-top">
                          <strong>{m.name}</strong>
                          <span className="muted small">
                            {row.points} ★ · {t('cleaning.completedCount', { n: row.count })}
                          </span>
                        </div>
                        <div className="cl-meter" aria-hidden>
                          <i style={{ width: `${row.barPct}%`, background: m.color }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {showLogModal && (
        <Modal onClose={() => setShowLogModal(false)} label={t('cleaning.logBtn')}>
          <div className="modal cl-dialog-wide">
            <div className="cl-dialog-head">
              <h2>📜 {t('cleaning.logBtn')}</h2>
              <button type="button" className="icon-btn" onClick={() => setShowLogModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="cl-dialog-body">
              {state.logs.length === 0 ? (
                <p className="muted cl-dialog-empty">{t('cleaning.logEmpty')}</p>
              ) : (
                <ul className="cl-recent-list cl-log-full">
                  {state.logs.slice(0, 40).map((entry) => {
                    const who = memberById.get(entry.memberId);
                    return (
                      <li key={entry.id} className="cl-log-row">
                        <span
                          className="cl-log-ico"
                          style={{ background: `color-mix(in srgb, ${entry.color} 15%, var(--surface))`, color: entry.color }}
                        >
                          <CleaningIcon icon={entry.icon} size={18} />
                        </span>
                        <div className="cl-recent-text">
                          <strong>{entry.taskTitle}</strong>
                          <span className="muted small">
                            {who ? `${who.name} · ` : ''}
                            {fmt(parseYmd(entry.date), { day: 'numeric', month: 'short' })}
                            {settings.fairnessEnabled ? ` · +${entry.points} ★` : ''}
                          </span>
                        </div>
                        {who && <Avatar member={who} size={24} ring={false} />}
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => {
                            undoLog(entry.id);
                            playSound('shopPop');
                            haptic('tap');
                          }}
                        >
                          {t('dashboard.undo')}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
