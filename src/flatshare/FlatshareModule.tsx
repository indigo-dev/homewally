import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import {
  FLATSHARE_PRESENCES,
  computeFairness,
  daysUntilDue,
  flatshareShoppingItemId,
  newFlatshareTask,
  parseYmd,
  pickNextAssignee,
  seedFlatshareStarter,
  useFlatshare,
  type FlatsharePresence,
  type FlatshareTask,
} from '../lib/flatshare';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { FlatshareIcon } from './FlatshareIcon';
import { FlatshareTaskEditor } from './FlatshareTaskEditor';
import './flatshare.css';

type FlatshareTab = 'cleaning' | 'fairness' | 'board';

const PRESENCE_EMOJI: Record<FlatsharePresence, string> = {
  home: '🏠',
  uni: '📚',
  focus: '🤫',
  away: '✈️',
  guests: '🎉',
};

const RULE_EMOJIS = ['📌', '🌙', '🧽', '🔄', '📶', '🎵', '🪴', '🔑'];

export function FlatshareModule() {
  const lang = useLanguage();
  const today = useToday();
  const { members, memberById } = useStore();
  const miniApps = useMiniApps();
  const hasShopping = useHasShoppingSink();
  const {
    state,
    settings,
    upsertTask,
    removeTask,
    toggleStep,
    completeTask,
    undoLog,
    reassignTask,
    snoozeTask,
    setPresence,
    toggleSupply,
    addSupply,
    removeSupply,
    upsertRule,
    removeRule,
  } = useFlatshare();

  // Respect Wapp member scoping (`builtInMembers.flatshare`)
  const residents = useMemo(() => {
    const allowed = miniApps.builtInMembers?.flatshare;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.flatshare]);

  const residentIds = useMemo(() => residents.map((r) => r.id), [residents]);

  const [tab, setTab] = useState<FlatshareTab>('cleaning');
  const [filterMemberId, setFilterMemberId] = useState<string>('');
  const [editing, setEditing] = useState<{ task: FlatshareTask; isNew: boolean } | null>(null);
  const [swapTask, setSwapTask] = useState<FlatshareTask | null>(null);
  const [whoDidTask, setWhoDidTask] = useState<FlatshareTask | null>(null);
  const [newSupplyName, setNewSupplyName] = useState('');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleBody, setNewRuleBody] = useState('');
  const [newRuleEmoji, setNewRuleEmoji] = useState('📌');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const fairness = useMemo(
    () => computeFairness(state.logs, residentIds, settings.fairnessWindowDays, today),
    [state.logs, residentIds, settings.fairnessWindowDays, today],
  );

  const activeTasks = useMemo(() => {
    return state.tasks
      .filter((task) => task.active && (!filterMemberId || task.assigneeId === filterMemberId))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.points - a.points);
  }, [state.tasks, filterMemberId]);

  const dueCount = useMemo(
    () => state.tasks.filter((task) => task.active && daysUntilDue(task.dueDate, today) <= 1).length,
    [state.tasks, today],
  );
  const overdueCount = useMemo(
    () => state.tasks.filter((task) => task.active && daysUntilDue(task.dueDate, today) < 0).length,
    [state.tasks, today],
  );

  const handleComplete = (task: FlatshareTask, byMemberId: string) => {
    const entry = completeTask(task.id, byMemberId, residentIds, today);
    if (!entry) return;
    playSound('todoDone');
    haptic('match');
    const who = memberById.get(byMemberId)?.name ?? '';
    showToast(t('flatshare.completedToast', { title: task.title, name: who, pts: task.points }));
  };

  const sendSupplyToShopping = (supplyId: string, name: string) => {
    if (!hasShopping) return;
    addToShoppingSink(flatshareShoppingItemId(supplyId), 1);
    playSound('shopPop');
    haptic('tap');
    showToast(t('flatshare.addedToShopping', { name }));
  };

  const nextRecommended = fairness.nextRecommendedId ? memberById.get(fairness.nextRecommendedId) : undefined;
  const lowSuppliesCount = state.supplies.filter((s) => s.status === 'low').length;

  const dueLabel = (days: number) => {
    if (days < 0) return t('flatshare.overdueDays', { n: Math.abs(days) });
    if (days === 0) return t('common.today');
    if (days === 1) return t('common.tomorrow');
    return t('dashboard.inDays', { n: days });
  };

  return (
    <div className="wg-mod">
      <div className="wg-toolbar">
        <div className="segmented" role="tablist" aria-label={t('titles.flatshare')}>
          {(['cleaning', 'fairness', 'board'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setTab(id);
              }}
            >
              {t(`flatshare.tabs.${id}`)}
              {id === 'board' && lowSuppliesCount > 0 ? ` · ${lowSuppliesCount}` : ''}
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {tab === 'cleaning' && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setEditing({
                task: newFlatshareTask(fairness.nextRecommendedId ?? residents[0]?.id, today),
                isNew: true,
              });
            }}
          >
            {t('flatshare.addTaskBtn')}
          </button>
        )}
      </div>

      {toast && (
        <div className="wg-toast" role="status">
          ✓ {toast}
        </div>
      )}

      <div className="wg-scroll">
        {/* Ring-free Fairness & Readiness Cockpit */}
        <section className="wg-cockpit" aria-label={t('flatshare.cockpitLabel')}>
          <div className={`wg-kpi-card ${overdueCount > 0 ? 'warn-red' : dueCount > 0 ? 'warn-amber' : 'ok'}`}>
            <div className="wg-kpi-head">
              <span className="wg-kicker">🧽 {t('flatshare.dueNowLabel')}</span>
              <strong className="wg-kpi-big">{dueCount}</strong>
            </div>
            <span className="muted small">
              {overdueCount > 0
                ? t('flatshare.overdueSummary', { n: overdueCount })
                : dueCount > 0
                  ? t('flatshare.dueTodayTomorrow')
                  : t('flatshare.allCaughtUp')}
            </span>
          </div>

          <div className="wg-kpi-card">
            <div className="wg-kpi-head">
              <span className="wg-kicker">⚖️ {t('flatshare.fairnessScoreLabel')}</span>
              <strong className="wg-kpi-big">{fairness.balancePct} %</strong>
            </div>
            <div className="wg-meter" aria-hidden>
              <i
                style={{
                  width: `${fairness.balancePct}%`,
                  background: fairness.balancePct >= 80 ? 'var(--ok)' : fairness.balancePct >= 55 ? '#f59e0b' : 'var(--accent)',
                }}
              />
            </div>
            <span className="muted small">
              {t('flatshare.fairnessWindowSummary', {
                pts: fairness.totalPoints,
                n: fairness.totalCount,
              })}
            </span>
          </div>

          <div className="wg-kpi-card">
            <div className="wg-kpi-head">
              <span className="wg-kicker">👉 {t('flatshare.nextFairLabel')}</span>
              {nextRecommended ? (
                <span className="wg-next-person">
                  <Avatar member={nextRecommended} size={28} ring={false} />
                  <strong>{nextRecommended.name}</strong>
                </span>
              ) : (
                <strong className="wg-kpi-big">—</strong>
              )}
            </div>
            <span className="muted small">
              {settings.assignMode === 'fairness' ? t('flatshare.modeFairnessHint') : t('flatshare.modeRotationHint')}
            </span>
          </div>
        </section>

        {/* TAB 1: Cleaning Plan & Chore Rotation */}
        {tab === 'cleaning' && (
          <div className="wg-section">
            {residents.length > 1 && state.tasks.length > 0 && (
              <div className="chip-row" role="group" aria-label={t('flatshare.filterResident')}>
                <button
                  type="button"
                  className={`chip all ${filterMemberId === '' ? 'on' : 'off'}`}
                  aria-pressed={filterMemberId === ''}
                  onClick={() => setFilterMemberId('')}
                >
                  {t('common.all')}
                </button>
                {residents.map((m) => {
                  const on = filterMemberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      aria-pressed={on}
                      onClick={() => setFilterMemberId(on ? '' : m.id)}
                    >
                      <Avatar member={m} size={22} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            )}

            {state.tasks.length === 0 ? (
              <div className="wg-empty">
                <div className="wg-empty-orb" aria-hidden>
                  🧽
                </div>
                <h3>{t('flatshare.emptyTitle')}</h3>
                <p className="muted">{t('flatshare.emptyHint')}</p>
                <div className="wg-empty-actions">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => {
                      seedFlatshareStarter(residentIds, lang, today);
                      playSound('eventSaved');
                      haptic('match');
                    }}
                  >
                    ✨ {t('flatshare.seedStarterBtn')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      setEditing({
                        task: newFlatshareTask(residents[0]?.id, today),
                        isNew: true,
                      })
                    }
                  >
                    {t('flatshare.addTaskBtn')}
                  </button>
                </div>
              </div>
            ) : activeTasks.length === 0 ? (
              <div className="wg-empty compact">
                <strong>{t('flatshare.noTasksForResident')}</strong>
              </div>
            ) : (
              <div className="wg-task-grid">
                {activeTasks.map((task) => {
                  const days = daysUntilDue(task.dueDate, today);
                  const urgency = days < 0 ? 'overdue' : days <= 1 ? 'soon' : 'ok';
                  const assignee = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
                  const nextId = assignee
                    ? pickNextAssignee(task, residentIds, settings.assignMode, state.logs, settings.fairnessWindowDays, assignee.id, today)
                    : undefined;
                  const nextUp = nextId && nextId !== assignee?.id ? memberById.get(nextId) : undefined;

                  return (
                    <article key={task.id} className={`wg-task-card ${urgency}`} style={{ '--task-c': task.color } as CSSProperties}>
                      <span className="wg-task-bar" aria-hidden />
                      <span className="wg-task-aura" aria-hidden />

                      <header className="wg-task-head">
                        <div className="wg-task-ico">
                          <FlatshareIcon icon={task.icon} size={26} />
                        </div>
                        <div className="wg-task-title-col">
                          <strong>{task.title}</strong>
                          <div className="wg-task-meta">
                            <span className="wg-pts-pill">
                              {'★'.repeat(task.points)} · {task.points} Pkt.
                            </span>
                            <span className="wg-freq-pill">{t(`flatshare.freq.${task.frequency}`)}</span>
                          </div>
                        </div>
                        <span className={`wg-due-badge ${urgency}`}>{dueLabel(days)}</span>
                      </header>

                      {/* Responsible resident & next in queue */}
                      <div className="wg-assignee-row">
                        {assignee ? (
                          <div className="wg-assignee-main">
                            <Avatar member={assignee} size={30} ring={false} />
                            <div>
                              <span className="muted small">{t('flatshare.turnOf')}</span>
                              <strong>{assignee.name}</strong>
                            </div>
                          </div>
                        ) : (
                          <span className="muted small">{t('flatshare.unassigned')}</span>
                        )}
                        {nextUp && (
                          <div className="wg-next-up" title={t('flatshare.nextUpHint', { name: nextUp.name })}>
                            <span className="muted small">{t('flatshare.thenLabel')}</span>
                            <Avatar member={nextUp} size={22} ring={false} />
                            <span>{nextUp.name}</span>
                          </div>
                        )}
                      </div>

                      {/* Optional sub-checklist steps */}
                      {task.steps.length > 0 && (
                        <div className="wg-steps">
                          {task.steps.map((step, i) => {
                            const done = task.stepsDone.includes(i);
                            return (
                              <button
                                key={i}
                                type="button"
                                className={`wg-step-pill ${done ? 'done' : ''}`}
                                onClick={() => {
                                  const next = toggleStep(task.id, i);
                                  playSound(next ? 'todoDone' : 'shopPop');
                                  haptic('tap');
                                }}
                              >
                                <span>{done ? '✓' : '○'}</span>
                                <span>{step}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {task.notes && <p className="muted small wg-task-note">{task.notes}</p>}

                      {/* Action Footer */}
                      <footer className="wg-task-actions">
                        <button
                          type="button"
                          className="btn primary wg-done-btn"
                          onClick={() => {
                            if (assignee) {
                              handleComplete(task, assignee.id);
                            } else if (residents.length === 1) {
                              handleComplete(task, residents[0].id);
                            } else {
                              setWhoDidTask(task);
                            }
                          }}
                        >
                          ✓ {t('flatshare.doneBtn')}
                        </button>
                        {residents.length > 1 && (
                          <button
                            type="button"
                            className="btn wg-mini-btn"
                            title={t('flatshare.swapTitle')}
                            onClick={() => {
                              haptic('tap');
                              setSwapTask(task);
                            }}
                          >
                            ⇄
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn wg-mini-btn"
                          title={t('flatshare.snoozeHint')}
                          onClick={() => {
                            snoozeTask(task.id, 1);
                            playSound('shopPop');
                            haptic('tap');
                          }}
                        >
                          +1d
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={t('common.edit')}
                          onClick={() => setEditing({ task, isNew: false })}
                        >
                          ✎
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Fairness Scoreboard & Transparent Activity Log */}
        {tab === 'fairness' && (
          <div className="wg-section wg-fairness-layout">
            <section className="wg-card">
              <div className="wg-card-head">
                <div>
                  <h3>⚖️ {t('flatshare.leaderboardTitle')}</h3>
                  <span className="muted small">
                    {settings.fairnessWindowDays === 0
                      ? t('flatshare.windowAll')
                      : t('flatshare.windowDays', { n: settings.fairnessWindowDays })}
                  </span>
                </div>
                <span className="wg-avg-pill">Ø {fairness.avgPoints} Pkt.</span>
              </div>

              {fairness.rows.length === 0 ? (
                <p className="muted small">{t('flatshare.noResidents')}</p>
              ) : (
                <div className="wg-board-rows">
                  {fairness.rows.map((row) => {
                    const member = memberById.get(row.memberId);
                    if (!member) return null;
                    return (
                      <div key={row.memberId} className="wg-fair-row">
                        <Avatar member={member} size={38} ring={false} />
                        <div className="wg-fair-main">
                          <div className="wg-fair-top">
                            <strong>{member.name}</strong>
                            <span className={`wg-fair-status ${row.status}`}>
                              {row.status === 'leader'
                                ? `👑 ${t('flatshare.statusLeader')}`
                                : row.status === 'next'
                                  ? `👉 ${t('flatshare.statusNext')}`
                                  : `✓ ${t('flatshare.statusBalanced')}`}
                            </span>
                            <span className="wg-fair-pts">
                              <strong>{row.points}</strong> Pkt. · {row.count}×
                            </span>
                          </div>
                          <div className="wg-fair-bar-track" aria-hidden>
                            <i style={{ width: `${Math.max(4, row.barPct)}%`, background: member.color }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="wg-card">
              <div className="wg-card-head">
                <h3>📜 {t('flatshare.historyTitle')}</h3>
                <span className="muted small">{t('flatshare.historySubtitle')}</span>
              </div>

              {state.logs.length === 0 ? (
                <div className="wg-empty compact">
                  <span aria-hidden>✨</span>
                  <span>{t('flatshare.noLogsYet')}</span>
                </div>
              ) : (
                <ul className="wg-log-list">
                  {state.logs.slice(0, 20).map((log, idx) => {
                    const member = memberById.get(log.memberId);
                    const d = parseYmd(log.date);
                    return (
                      <li key={log.id} className="wg-log-item">
                        <span className="wg-log-ico" style={{ color: log.color }}>
                          <FlatshareIcon icon={log.icon} size={20} />
                        </span>
                        {member && <Avatar member={member} size={26} ring={false} />}
                        <div className="wg-log-info">
                          <strong>{log.taskTitle}</strong>
                          <span className="muted small">
                            {member?.name ?? '—'} · {fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}
                          </span>
                        </div>
                        <span className="wg-pts-pill">+{log.points} ★</span>
                        {idx < 5 && (
                          <button
                            type="button"
                            className="btn small ghost"
                            title={t('common.undo')}
                            onClick={() => {
                              undoLog(log.id);
                              playSound('shopPop');
                              haptic('tap');
                            }}
                          >
                            ↺
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: WG Hallway Board (Presence, Shared Basics & House Rules) */}
        {tab === 'board' && (
          <div className="wg-section">
            {/* Presence Board ("Wer ist da?") */}
            {residents.length > 0 && (
              <section className="wg-card">
                <div className="wg-card-head">
                  <div>
                    <h3>🚪 {t('flatshare.presenceTitle')}</h3>
                    <span className="muted small">{t('flatshare.presenceHint')}</span>
                  </div>
                </div>
                <div className="wg-presence-grid">
                  {residents.map((m) => {
                    const cur = state.presence[m.id] ?? 'home';
                    return (
                      <div key={m.id} className="wg-presence-card" style={{ '--m-c': m.color } as CSSProperties}>
                        <div className="wg-presence-who">
                          <Avatar member={m} size={34} ring={false} />
                          <div>
                            <strong>{m.name}</strong>
                            <span className="wg-presence-cur">
                              {PRESENCE_EMOJI[cur]} {t(`flatshare.presence.${cur}`)}
                            </span>
                          </div>
                        </div>
                        <div className="wg-presence-pills">
                          {FLATSHARE_PRESENCES.map((st) => (
                            <button
                              key={st}
                              type="button"
                              className={`wg-pres-btn ${cur === st ? 'on' : ''}`}
                              title={t(`flatshare.presence.${st}`)}
                              aria-pressed={cur === st}
                              onClick={() => {
                                setPresence(m.id, st);
                                haptic('tap');
                              }}
                            >
                              {PRESENCE_EMOJI[st]}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <div className="wg-board-split">
              {/* Shared WG Basics / Supplies */}
              <section className="wg-card">
                <div className="wg-card-head">
                  <div>
                    <h3>🧻 {t('flatshare.suppliesTitle')}</h3>
                    <span className="muted small">{t('flatshare.suppliesHint')}</span>
                  </div>
                </div>

                <div className="wg-supply-grid">
                  {state.supplies.map((s) => (
                    <div key={s.id} className={`wg-supply-tile ${s.status}`}>
                      <button
                        type="button"
                        className="wg-supply-main"
                        onClick={() => {
                          const next = toggleSupply(s.id);
                          playSound(next === 'ok' ? 'todoDone' : 'shopPop');
                          haptic('tap');
                        }}
                      >
                        <span className="wg-supply-emoji" aria-hidden>
                          {s.emoji}
                        </span>
                        <div className="wg-supply-text">
                          <strong>{s.name}</strong>
                          <span className={`wg-supply-status ${s.status}`}>
                            {s.status === 'low' ? `⚠ ${t('flatshare.supplyLow')}` : `✓ ${t('flatshare.supplyOk')}`}
                          </span>
                        </div>
                      </button>
                      <div className="wg-supply-btns">
                        {s.status === 'low' && hasShopping && (
                          <button
                            type="button"
                            className="btn small"
                            title={t('flatshare.toShoppingBtn')}
                            onClick={() => sendSupplyToShopping(s.id, s.name)}
                          >
                            🛒
                          </button>
                        )}
                        <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeSupply(s.id)}>
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  className="wg-inline-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newSupplyName.trim()) return;
                    addSupply(newSupplyName, '🧴');
                    setNewSupplyName('');
                    playSound('eventSaved');
                    haptic('tap');
                  }}
                >
                  <input
                    type="text"
                    value={newSupplyName}
                    onChange={(e) => setNewSupplyName(e.target.value)}
                    placeholder={t('flatshare.addSupplyPlaceholder')}
                  />
                  <button type="submit" className="btn" disabled={!newSupplyName.trim()}>
                    {t('common.add')}
                  </button>
                </form>
              </section>

              {/* WG House Rules & Info */}
              <section className="wg-card">
                <div className="wg-card-head">
                  <div>
                    <h3>📋 {t('flatshare.rulesTitle')}</h3>
                    <span className="muted small">{t('flatshare.rulesHint')}</span>
                  </div>
                </div>

                {state.rules.length > 0 && (
                  <div className="wg-rules-grid">
                    {state.rules.map((r) => (
                      <article key={r.id} className="wg-rule-card">
                        <span className="wg-rule-emoji" aria-hidden>
                          {r.emoji}
                        </span>
                        <div className="wg-rule-text">
                          <strong>{r.title}</strong>
                          {r.body && <p className="muted small">{r.body}</p>}
                        </div>
                        <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeRule(r.id)}>
                          ✕
                        </button>
                      </article>
                    ))}
                  </div>
                )}

                <form
                  className="wg-rule-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newRuleTitle.trim()) return;
                    upsertRule({ title: newRuleTitle, body: newRuleBody, emoji: newRuleEmoji });
                    setNewRuleTitle('');
                    setNewRuleBody('');
                    playSound('eventSaved');
                    haptic('tap');
                  }}
                >
                  <div className="wg-emoji-row">
                    {RULE_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className={`wg-emoji-btn ${newRuleEmoji === em ? 'on' : ''}`}
                        onClick={() => setNewRuleEmoji(em)}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <div className="wg-rule-inputs">
                    <input
                      type="text"
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder={t('flatshare.ruleTitlePlaceholder')}
                    />
                    <input
                      type="text"
                      value={newRuleBody}
                      onChange={(e) => setNewRuleBody(e.target.value)}
                      placeholder={t('flatshare.ruleBodyPlaceholder')}
                    />
                    <button type="submit" className="btn" disabled={!newRuleTitle.trim()}>
                      {t('common.add')}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Task Editor Modal */}
      {editing && (
        <FlatshareTaskEditor
          initial={editing.task}
          isNew={editing.isNew}
          residents={residents}
          onSave={(task) => upsertTask(task)}
          onDelete={(id) => removeTask(id)}
          onClose={() => setEditing(null)}
        />
      )}

      {/* Swap / Reassign Resident Modal */}
      {swapTask && (
        <Modal onClose={() => setSwapTask(null)} label={t('flatshare.swapTitle')}>
          <div className="modal event-editor">
            <div className="event-editor-head">
              <h2>⇄ {t('flatshare.swapTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setSwapTask(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <p className="muted small" style={{ margin: 0 }}>
                {t('flatshare.swapHint', { title: swapTask.title })}
              </p>
              <div className="chip-row">
                {residents.map((m) => {
                  const on = swapTask.assigneeId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      onClick={() => {
                        reassignTask(swapTask.id, m.id);
                        playSound('shopPop');
                        haptic('tap');
                        showToast(t('flatshare.swappedToast', { title: swapTask.title, name: m.name }));
                        setSwapTask(null);
                      }}
                    >
                      <Avatar member={m} size={26} ring={false} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="event-editor-foot">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => setSwapTask(null)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Who Completed Task Modal (when unassigned) */}
      {whoDidTask && (
        <Modal onClose={() => setWhoDidTask(null)} label={t('flatshare.whoDidTitle')}>
          <div className="modal event-editor">
            <div className="event-editor-head">
              <h2>✓ {t('flatshare.whoDidTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setWhoDidTask(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <p className="muted small" style={{ margin: 0 }}>
                {whoDidTask.title}
              </p>
              <div className="chip-row">
                {residents.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="chip"
                    style={{ borderColor: m.color }}
                    onClick={() => {
                      handleComplete(whoDidTask, m.id);
                      setWhoDidTask(null);
                    }}
                  >
                    <Avatar member={m} size={26} ring={false} />
                    <span>{m.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
