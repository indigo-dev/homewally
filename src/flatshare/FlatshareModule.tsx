import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import {
  FLATSHARE_NOTE_COLORS,
  FLATSHARE_PRESENCES,
  computeCleaningMetrics,
  computeFairness,
  daysUntilDue,
  defaultFlatshareFeature,
  enabledFlatshareFeatures,
  flatshareShoppingItemId,
  newFlatshareTask,
  parseYmd,
  seedFlatshareStarter,
  useFlatshare,
  type FlatshareFeatureId,
  type FlatshareNote,
  type FlatshareNoteColor,
  type FlatsharePresence,
  type FlatshareTask,
} from '../lib/flatshare';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import type { Member } from '../types';
import { FlatshareIcon } from './FlatshareIcon';
import { FlatshareTaskEditor } from './FlatshareTaskEditor';
import './flatshare.css';

const PRESENCE_EMOJI: Record<FlatsharePresence, string> = {
  home: '🏠',
  uni: '📚',
  focus: '🤫',
  away: '✈️',
  guests: '🎉',
};

const NOTE_COLOR_HEX: Record<FlatshareNoteColor, string> = {
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#0ea5e9',
  emerald: '#10b981',
  violet: '#8b5cf6',
};

const RULE_EMOJIS = ['📌', '🌙', '🧽', '🔄', '📶', '🎵', '🪴', '🔑'];
const OPEN_LANE_ID = '__open__';

export function FlatshareModule() {
  const lang = useLanguage();
  const today = useToday();
  const { members, memberById } = useStore();
  const miniApps = useMiniApps();
  const hasShopping = useHasShoppingSink(true);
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
    upsertNote,
    toggleNotePin,
    removeNote,
  } = useFlatshare();

  // Respect Wapp member scoping (`builtInMembers.flatshare`)
  const residents = useMemo(() => {
    const allowed = miniApps.builtInMembers?.flatshare;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.flatshare]);

  const residentIds = useMemo(() => residents.map((r) => r.id), [residents]);
  const enabledFeatures = useMemo(() => enabledFlatshareFeatures(settings), [settings]);
  const defaultTab = useMemo(() => defaultFlatshareFeature(settings), [settings]);
  const [selectedTab, setSelectedTab] = useState<FlatshareFeatureId>(() => defaultFlatshareFeature(settings));
  const tab: FlatshareFeatureId = enabledFeatures.includes(selectedTab) ? selectedTab : defaultTab;

  const [editing, setEditing] = useState<{ task: FlatshareTask; isNew: boolean } | null>(null);
  const [editingNote, setEditingNote] = useState<FlatshareNote | 'new' | null>(null);
  const [swapTask, setSwapTask] = useState<FlatshareTask | null>(null);
  const [whoDidTask, setWhoDidTask] = useState<FlatshareTask | null>(null);
  const [showFairnessModal, setShowFairnessModal] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverLane, setDragOverLane] = useState<string | null>(null);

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
  const fairnessByMember = useMemo(() => new Map(fairness.rows.map((r) => [r.memberId, r])), [fairness.rows]);

  const metrics = useMemo(() => computeCleaningMetrics(state.tasks, residentIds, today), [state.tasks, residentIds, today]);

  const sortedNotes = useMemo(
    () => [...state.notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt - a.createdAt),
    [state.notes],
  );

  const swimlanes = useMemo(() => {
    const active = state.tasks.filter((task) => task.active).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.points - a.points);
    const resSet = new Set(residentIds);
    const openTasks = active.filter((task) => !task.assigneeId || !resSet.has(task.assigneeId));
    const lanes: { id: string; member?: Member; tasks: FlatshareTask[] }[] = [{ id: OPEN_LANE_ID, tasks: openTasks }];
    for (const m of residents) {
      lanes.push({ id: m.id, member: m, tasks: active.filter((task) => task.assigneeId === m.id) });
    }
    return lanes;
  }, [state.tasks, residents, residentIds]);

  const handleComplete = (task: FlatshareTask, byMemberId: string) => {
    const entry = completeTask(task.id, byMemberId, residentIds, today);
    if (!entry) return;
    playSound('todoDone');
    haptic('match');
    const who = memberById.get(byMemberId)?.name ?? '';
    showToast(t('flatshare.completedToast', { title: task.title, name: who, pts: task.points }));
  };

  const handleReassign = (task: FlatshareTask, nextMemberId?: string) => {
    reassignTask(task.id, nextMemberId);
    playSound('shopPop');
    haptic('tap');
    if (nextMemberId) {
      const name = memberById.get(nextMemberId)?.name ?? '';
      showToast(t('flatshare.swappedToast', { title: task.title, name }));
    } else {
      showToast(t('flatshare.movedToOpenToast', { title: task.title }));
    }
  };

  const sendSupplyToShopping = (supplyId: string, name: string) => {
    if (!hasShopping) return;
    if (!addToShoppingSink(flatshareShoppingItemId(supplyId), 1)) return;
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
        {enabledFeatures.length > 1 && (
          <div className="segmented" role="tablist" aria-label={t('titles.flatshare')}>
            {enabledFeatures.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'active' : ''}
                onClick={() => {
                  haptic('tap');
                  setSelectedTab(id);
                }}
              >
                {t(`flatshare.tabs.${id}`)}
                {id === 'board' && lowSuppliesCount > 0 ? ` · ${lowSuppliesCount}` : ''}
                {id === 'cleaning' && metrics.overdueCount > 0 ? ` · ${metrics.overdueCount}` : ''}
              </button>
            ))}
          </div>
        )}

        <div style={{ flex: 1 }} />

        {tab === 'board' && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setEditingNote('new');
            }}
          >
            {t('flatshare.addNoteBtn')}
          </button>
        )}

        {tab === 'cleaning' && (
          <div className="wg-toolbar-actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setShowFairnessModal(true);
              }}
            >
              ⚖️ {t('flatshare.fairnessBtn')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setShowLogModal(true);
              }}
            >
              📜 {t('flatshare.logBtn')}
            </button>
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
          </div>
        )}
      </div>

      {toast && <OverlayToast tone="ok">{toast}</OverlayToast>}

      <div className="wg-scroll">
        {/* ===================== TAB 1 (CENTRAL FOCUS): WG-TAFEL ===================== */}
        {tab === 'board' && (
          <div className="wg-section">
            {/* Presence Hub ("Wer ist gerade da?") */}
            {residents.length > 0 && (
              <section className="wg-card wg-presence-hub">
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
                          <Avatar member={m} size={36} ring={false} />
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

            {/* Post-it Pinboard */}
            <section className="wg-card wg-pinboard-sec">
              <div className="wg-card-head">
                <div>
                  <h3>📌 {t('flatshare.pinboardTitle')}</h3>
                  <span className="muted small">{t('flatshare.pinboardHint')}</span>
                </div>
              </div>

              {sortedNotes.length === 0 ? (
                <div className="wg-empty compact">
                  <span aria-hidden>📝</span>
                  <span>{t('flatshare.pinboardEmpty')}</span>
                </div>
              ) : (
                <div className="wg-pinboard">
                  {sortedNotes.map((note, idx) => {
                    const author = note.authorId ? memberById.get(note.authorId) : undefined;
                    const hex = NOTE_COLOR_HEX[note.color];
                    return (
                      <article
                        key={note.id}
                        className={`wg-postit ${note.pinned ? 'pinned' : ''} tilt-${idx % 3}`}
                        style={{ '--note-c': hex } as CSSProperties}
                      >
                        <div className="wg-postit-top">
                          <button
                            type="button"
                            className={`wg-postit-pin ${note.pinned ? 'on' : ''}`}
                            aria-label={t('flatshare.notePinLabel')}
                            aria-pressed={Boolean(note.pinned)}
                            onClick={() => {
                              toggleNotePin(note.id);
                              haptic('tap');
                            }}
                          >
                            📌
                          </button>
                          <span className="wg-postit-date muted small">
                            {fmt(new Date(note.createdAt), { day: 'numeric', month: 'short' })}
                          </span>
                          <button
                            type="button"
                            className="icon-btn small wg-postit-del"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              removeNote(note.id);
                              playSound('shopPop');
                              haptic('tap');
                            }}
                          >
                            ✕
                          </button>
                        </div>

                        <button
                          type="button"
                          className="wg-postit-body"
                          onClick={() => {
                            haptic('tap');
                            setEditingNote(note);
                          }}
                        >
                          {note.text}
                        </button>

                        {author && (
                          <div className="wg-postit-author">
                            <Avatar member={author} size={22} ring={false} />
                            <span>{author.name}</span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Shared Basics & House Rules */}
            <div className="wg-board-split">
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

        {/* ===================== TAB 2: PUTZPLAN (KPI DASHBOARD + SWIMLANES) ===================== */}
        {tab === 'cleaning' && (
          <div className="wg-section">
            {/* Cleaning KPI Dashboard */}
            <section className="wg-cockpit" aria-label={t('flatshare.cockpitLabel')}>
              <div
                className={`wg-kpi-card ${metrics.fulfillmentPct >= 85 ? 'ok' : metrics.fulfillmentPct >= 60 ? 'warn-amber' : 'warn-red'}`}
              >
                <div className="wg-kpi-head">
                  <span className="wg-kicker">📈 {t('flatshare.fulfillmentLabel')}</span>
                  <strong className="wg-kpi-big">{metrics.fulfillmentPct} %</strong>
                </div>
                <div className="wg-meter" aria-hidden>
                  <i
                    style={{
                      width: `${metrics.fulfillmentPct}%`,
                      background: metrics.fulfillmentPct >= 85 ? 'var(--ok)' : metrics.fulfillmentPct >= 60 ? '#f59e0b' : 'var(--danger)',
                    }}
                  />
                </div>
                <span className="muted small">{t('flatshare.fulfillmentHint', { ok: metrics.onTrackCount, total: metrics.total })}</span>
              </div>

              <div className={`wg-kpi-card ${metrics.overdueCount > 0 ? 'warn-red' : metrics.dueSoonCount > 0 ? 'warn-amber' : 'ok'}`}>
                <div className="wg-kpi-head">
                  <span className="wg-kicker">⏰ {t('flatshare.overdueLabel')}</span>
                  <strong className="wg-kpi-big">{metrics.overdueCount}</strong>
                </div>
                <span className="muted small">
                  {metrics.overdueCount > 0
                    ? t('flatshare.overdueSummary', { n: metrics.overdueCount })
                    : metrics.dueSoonCount > 0
                      ? t('flatshare.dueTodayTomorrow')
                      : t('flatshare.allCaughtUp')}
                </span>
              </div>

              <button
                type="button"
                className="wg-kpi-card wg-kpi-btn"
                onClick={() => {
                  haptic('tap');
                  setShowFairnessModal(true);
                }}
              >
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
              </button>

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
                  {metrics.openCount > 0
                    ? t('flatshare.openCountHint', { n: metrics.openCount })
                    : settings.assignMode === 'fairness'
                      ? t('flatshare.modeFairnessHint')
                      : t('flatshare.modeRotationHint')}
                </span>
              </div>
            </section>

            {/* Empty State or Swimlanes */}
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
                </div>
              </div>
            ) : (
              <div className="wg-swimlanes">
                {swimlanes.map((lane) => {
                  const isOpenLane = lane.id === OPEN_LANE_ID;
                  const fRow = lane.member ? fairnessByMember.get(lane.member.id) : undefined;
                  const isDropTarget = dragOverLane === lane.id && dragTaskId !== null;
                  return (
                    <section
                      key={lane.id}
                      className={`wg-lane ${isOpenLane ? 'is-open' : ''} ${isDropTarget ? 'drop-over' : ''}`}
                      style={lane.member ? ({ '--lane-c': lane.member.color } as CSSProperties) : undefined}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverLane !== lane.id) setDragOverLane(lane.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverLane === lane.id) setDragOverLane(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const taskId = dragTaskId || e.dataTransfer.getData('text/plain');
                        setDragTaskId(null);
                        setDragOverLane(null);
                        if (!taskId) return;
                        const task = state.tasks.find((x) => x.id === taskId);
                        if (!task) return;
                        const targetOwner = isOpenLane ? undefined : lane.id;
                        if ((task.assigneeId ?? undefined) === targetOwner) return;
                        handleReassign(task, targetOwner);
                      }}
                    >
                      <div className="wg-lane-head">
                        {lane.member ? (
                          <Avatar member={lane.member} size={40} ring={false} />
                        ) : (
                          <span className="wg-lane-open-orb" aria-hidden>
                            📥
                          </span>
                        )}
                        <div className="wg-lane-meta">
                          <strong>{lane.member ? lane.member.name : t('flatshare.openLaneLabel')}</strong>
                          <span className="muted small">
                            {lane.member
                              ? `${fRow?.points ?? 0} ★ · ${lane.tasks.length} ${t('flatshare.tabs.cleaning')}`
                              : t('flatshare.openLaneHint')}
                          </span>
                        </div>
                        <span className="wg-lane-count">{lane.tasks.length}</span>
                      </div>

                      <div className="wg-lane-track">
                        {lane.tasks.length === 0 ? (
                          <div className="wg-lane-empty muted small">{t('flatshare.laneEmptyHint')}</div>
                        ) : (
                          lane.tasks.map((task) => {
                            const days = daysUntilDue(task.dueDate, today);
                            const urgency = days < 0 ? 'overdue' : days <= 1 ? 'soon' : 'ok';
                            return (
                              <article
                                key={task.id}
                                className={`wg-lane-card ${urgency}`}
                                style={{ '--task-c': task.color } as CSSProperties}
                                draggable
                                onDragStart={(e) => {
                                  setDragTaskId(task.id);
                                  e.dataTransfer.setData('text/plain', task.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragEnd={() => {
                                  setDragTaskId(null);
                                  setDragOverLane(null);
                                }}
                              >
                                <span className="wg-task-bar" aria-hidden />
                                <header className="wg-lane-card-head">
                                  <div className="wg-task-ico sm">
                                    <FlatshareIcon icon={task.icon} size={22} />
                                  </div>
                                  <div className="wg-task-title-col">
                                    <strong>{task.title}</strong>
                                    <div className="wg-task-meta">
                                      <span className="wg-freq-pill">{t(`flatshare.freq.${task.frequency}`)}</span>
                                      <span className="wg-pts-pill">{'★'.repeat(task.points)}</span>
                                    </div>
                                  </div>
                                  <span className={`wg-due-badge ${urgency}`}>{dueLabel(days)}</span>
                                </header>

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

                                <footer className="wg-lane-card-actions">
                                  <button
                                    type="button"
                                    className="btn primary small wg-done-btn"
                                    onClick={() => {
                                      if (lane.member) {
                                        handleComplete(task, lane.member.id);
                                      } else if (residents.length === 1) {
                                        handleComplete(task, residents[0].id);
                                      } else {
                                        setWhoDidTask(task);
                                      }
                                    }}
                                  >
                                    ✓ {t('flatshare.doneBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn small wg-mini-btn"
                                    title={t('flatshare.changeOwnerLabel')}
                                    aria-label={t('flatshare.changeOwnerLabel')}
                                    onClick={() => {
                                      haptic('tap');
                                      setSwapTask(task);
                                    }}
                                  >
                                    ⇄
                                  </button>
                                  <button
                                    type="button"
                                    className="btn small wg-mini-btn"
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
                                    className="icon-btn small"
                                    aria-label={t('common.edit')}
                                    onClick={() => setEditing({ task, isNew: false })}
                                  >
                                    ✎
                                  </button>
                                </footer>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================== MODALS ===================== */}

      {/* Post-it Note Editor Modal */}
      {editingNote && (
        <NoteDialog
          initial={editingNote === 'new' ? null : editingNote}
          residents={residents}
          onSave={(draft) => {
            upsertNote(draft);
            playSound('eventSaved');
            haptic('tap');
            setEditingNote(null);
          }}
          onDelete={
            editingNote === 'new'
              ? undefined
              : () => {
                  removeNote(editingNote.id);
                  playSound('shopPop');
                  setEditingNote(null);
                }
          }
          onClose={() => setEditingNote(null)}
        />
      )}

      {/* Fairness Balance Modal */}
      {showFairnessModal && (
        <Modal onClose={() => setShowFairnessModal(false)} label={t('flatshare.leaderboardTitle')}>
          <div className="modal event-editor wg-dialog-wide">
            <div className="event-editor-head">
              <div>
                <h2>⚖️ {t('flatshare.leaderboardTitle')}</h2>
                <p className="muted small" style={{ margin: '2px 0 0' }}>
                  {settings.fairnessWindowDays === 0
                    ? t('flatshare.windowAll')
                    : t('flatshare.windowDays', { n: settings.fairnessWindowDays })}{' '}
                  · Ø {fairness.avgPoints} Pkt. · {fairness.balancePct} %
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowFairnessModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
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
            </div>
            <div className="event-editor-foot">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn primary" onClick={() => setShowFairnessModal(false)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Activity Log Modal */}
      {showLogModal && (
        <Modal onClose={() => setShowLogModal(false)} label={t('flatshare.historyTitle')}>
          <div className="modal event-editor wg-dialog-wide">
            <div className="event-editor-head">
              <div>
                <h2>📜 {t('flatshare.historyTitle')}</h2>
                <p className="muted small" style={{ margin: '2px 0 0' }}>
                  {t('flatshare.historySubtitle')}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowLogModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              {state.logs.length === 0 ? (
                <div className="wg-empty compact">
                  <span aria-hidden>✨</span>
                  <span>{t('flatshare.noLogsYet')}</span>
                </div>
              ) : (
                <ul className="wg-log-list">
                  {state.logs.slice(0, 30).map((log, idx) => {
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
            </div>
            <div className="event-editor-foot">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn primary" onClick={() => setShowLogModal(false)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}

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

      {/* Change Owner Modal (includes "Offen") */}
      {swapTask && (
        <Modal onClose={() => setSwapTask(null)} label={t('flatshare.changeOwnerLabel')}>
          <div className="modal event-editor">
            <div className="event-editor-head">
              <h2>⇄ {t('flatshare.changeOwnerLabel')}</h2>
              <button type="button" className="icon-btn" onClick={() => setSwapTask(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <p className="muted small" style={{ margin: 0 }}>
                {t('flatshare.swapHint', { title: swapTask.title })}
              </p>
              <div className="chip-row">
                <button
                  type="button"
                  className={`chip ${!swapTask.assigneeId ? 'on' : 'off'}`}
                  onClick={() => {
                    handleReassign(swapTask, undefined);
                    setSwapTask(null);
                  }}
                >
                  📥 {t('flatshare.openLaneLabel')}
                </button>
                {residents.map((m) => {
                  const on = swapTask.assigneeId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      onClick={() => {
                        handleReassign(swapTask, m.id);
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

      {/* Who Completed Task Modal (when completing from "Offen" lane) */}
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
              <div className="chip-row">
                {residents.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="chip"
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
            <div className="event-editor-foot">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => setWhoDidTask(null)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function NoteDialog({
  initial,
  residents,
  onSave,
  onDelete,
  onClose,
}: {
  initial: FlatshareNote | null;
  residents: readonly Member[];
  onSave: (draft: Omit<FlatshareNote, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { deviceMemberId } = useStore();
  const defaultAuthor = deviceMemberId && residents.some((r) => r.id === deviceMemberId) ? deviceMemberId : '';
  const [text, setText] = useState(initial?.text ?? '');
  const [color, setColor] = useState<FlatshareNoteColor>(initial?.color ?? 'amber');
  const [authorId, setAuthorId] = useState<string>(initial?.authorId ?? defaultAuthor);
  const [pinned, setPinned] = useState<boolean>(Boolean(initial?.pinned));

  const canSave = text.trim().length > 0;

  return (
    <Modal onClose={onClose} label={initial ? t('flatshare.editNoteTitle') : t('flatshare.newNoteTitle')}>
      <div className="modal event-editor wg-editor">
        <div className="event-editor-head">
          <h2>📌 {initial ? t('flatshare.editNoteTitle') : t('flatshare.newNoteTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">
          <label className="event-field">
            <span>{t('flatshare.noteTextLabel')}</span>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('flatshare.noteTextPlaceholder')}
              autoFocus
            />
          </label>

          <div className="event-field">
            <span>{t('flatshare.noteColorLabel')}</span>
            <div className="wg-swatches" role="radiogroup" aria-label={t('flatshare.noteColorLabel')}>
              {FLATSHARE_NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  className={`wg-swatch ${color === c ? 'on' : ''}`}
                  style={{ background: NOTE_COLOR_HEX[c] }}
                  onClick={() => {
                    haptic('tap');
                    setColor(c);
                  }}
                />
              ))}
            </div>
          </div>

          {residents.length > 0 && (
            <div className="event-field">
              <span>{t('flatshare.noteAuthorLabel')}</span>
              <div className="chip-row">
                <button type="button" className={`chip small ${authorId === '' ? 'on' : 'off'}`} onClick={() => setAuthorId('')}>
                  {t('common.all')}
                </button>
                {residents.map((m) => {
                  const on = authorId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip small ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      onClick={() => setAuthorId(m.id)}
                    >
                      <Avatar member={m} size={22} ring={false} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="wg-pin-check">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span>📌 {t('flatshare.notePinLabel')}</span>
          </label>
        </div>

        <div className="event-editor-foot">
          {onDelete && (
            <button type="button" className="btn danger" onClick={onDelete}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!canSave}
            onClick={() =>
              onSave({
                id: initial?.id,
                createdAt: initial?.createdAt,
                text,
                color,
                authorId: authorId || undefined,
                pinned,
              })
            }
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
