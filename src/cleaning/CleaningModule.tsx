import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt } from '../lib/dates';
import {
  canUndoCleaning,
  changeCleaningCycle,
  cleaningAssignee,
  cleaningCycle,
  cleaningMembers,
  computeFairness,
  newCleaningTask,
  orderedCleaningTasks,
  parseYmd,
  seedCleaningStarter,
  useCleaning,
  type CleaningTask,
} from '../lib/cleaning';
import { pendingCleaning, requestCleaning } from '../lib/cleaningNav';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { CleaningIcon } from './CleaningIcon';
import { CleaningTaskEditor } from './CleaningTaskEditor';
import './cleaning.css';

type Notice = { message: string; undo?: () => boolean; error?: boolean };
type Action = { task: CleaningTask; kind: 'complete' | 'transfer' | 'more'; person: string | null; customDate?: string };
const dateLabel = (date: string) => fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' });

function Panel({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return (
    <Modal label={title} onClose={close}>
      <div className="modal cl-dialog-wide">
        <div className="cl-dialog-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={close} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="cl-dialog-body">{children}</div>
      </div>
    </Modal>
  );
}

export function CleaningModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const today = useToday();
  const todayKey = dayKey(today);
  const { members, deviceMemberId } = useStore();
  const allowed = useMiniApps().builtInMembers?.cleaning;
  const { state, settings, upsertTask, removeTask, toggleStep, completeTask, undoLog } = useCleaning();
  const people = useMemo(() => cleaningMembers(members, allowed), [members, allowed]);
  const ids = useMemo(() => people.map((m) => m.id), [people]);
  const byId = new Map(people.map((m) => [m.id, m]));
  const [target] = useState(pendingCleaning);
  const [view, setView] = useSessionTab<'upcoming' | 'people'>('cleaning', 'upcoming', undefined, target ? 'upcoming' : undefined);
  const [filter, setFilter] = useSessionState<string | null>('cleaning:filter', () => deviceMemberId ?? null, target ? null : undefined);
  const selected = filter && byId.has(filter) ? filter : null;
  const [editing, setEditing] = useState<{ task: CleaningTask; isNew: boolean } | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [panel, setPanel] = useState<'log' | 'fairness' | null>(null);
  const [drag, setDrag] = useState<CleaningTask | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const sorted = useMemo(() => orderedCleaningTasks(state.tasks, today), [state.tasks, today]);
  const pausedTasks = useMemo(() => state.tasks.filter((task) => !task.active), [state.tasks]);
  const person = (task: CleaningTask) => byId.get(cleaningAssignee(task) ?? '');
  const visible = sorted.filter(({ task }) => !selected || !person(task) || person(task)?.id === selected);
  const due = visible.filter((x) => x.days <= 0);
  const [expanded, setExpanded] = useSessionState<string | null>('cleaning:expanded', null, target ?? undefined);
  const scrollRef = useSessionScroll<HTMLDivElement>(target ? null : `cleaning:scroll:${view}:${selected ?? 'all'}`);
  const targetButton = useRef<HTMLButtonElement>(null);
  const [notice, setNotice] = useState<Notice | null>(() =>
    target && !sorted.some((x) => x.task.id === target) ? { message: t('cleaning.changed'), error: true } : null,
  );
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();
  useEffect(() => {
    requestCleaning();
    if (target) {
      targetButton.current?.focus({ preventScroll: true });
      targetButton.current?.scrollIntoView({ block: 'start' });
    }
  }, [target]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const logs = useMemo(() => [...state.logs].sort((a, b) => b.completedAt - a.completedAt), [state.logs]);
  const fairness = useMemo(
    () => computeFairness(logs, ids, settings.fairnessWindowDays, today),
    [logs, ids, settings.fairnessWindowDays, today],
  );
  const balance = fairness.totalCount ? `${fairness.balancePct} %` : t('cleaning.logEmpty');
  const changed = () => setNotice({ message: t('cleaning.changed'), error: true });
  const close = () => {
    setPanel(null);
    setAction(null);
  };
  const edit = (task: CleaningTask, isNew = false) => {
    close();
    setEditing({ task, isNew });
  };
  const transfer = (task: CleaningTask, id: string | null = person(task)?.id ?? null) => setAction({ kind: 'transfer', task, person: id });
  const completed = (task: CleaningTask) => logs.some((l) => l.taskId === task.id && l.date === todayKey);
  function finish(task: CleaningTask, id: string) {
    close();
    const log = completeTask(task.id, id, ids, today, task);
    if (!log) {
      changed();
      return;
    }
    const name = byId.get(id)?.name;
    playSound('todoDone');
    haptic('match');
    setExpanded(null);
    setNotice({
      message: name
        ? settings.fairnessEnabled
          ? t('cleaning.completedToastPts', { name, title: task.title, pts: task.points })
          : t('cleaning.completedToast', { name, title: task.title })
        : t('cleaning.completedToastPlain', { title: task.title }),
      undo: () => undoLog(log.id),
    });
  }
  function complete(task: CleaningTask, days: number) {
    const id = person(task)?.id ?? (!cleaningAssignee(task) && people.length === 1 ? ids[0] : undefined);
    const actor = id ?? (!members.length && !allowed?.length ? 'household' : null);
    if (days > 0 || task.stepsDone.length < task.steps.length || !actor) setAction({ kind: 'complete', task, person: actor });
    else triggerCheckOff(task.id, () => finish(task, actor));
  }
  function change(task: CleaningTask, patch: Parameters<typeof changeCleaningCycle>[1], message: string) {
    close();
    const undo = changeCleaningCycle(task, patch);
    if (!undo) {
      changed();
      return;
    }
    haptic('tap');
    setNotice({ message, undo });
  }
  function forecast(task: CleaningTask, actor: string) {
    const next = cleaningCycle(task, actor, ids, today, settings, logs);
    const name = byId.get(next.assigneeId ?? '')?.name ?? t(task.taskAssign === 'open' ? 'cleaning.openLabel' : 'cleaning.reassign');
    return (
      <div className="cl-forecast">
        <strong>
          {t(`cleaning.taskAssign.${task.taskAssign}`)} · {t('cleaning.nextCycle', { name, date: dateLabel(next.dueDate) })}
        </strong>
        <small>{t('cleaning.ifToday', { name: byId.get(actor)?.name ?? t('cleaning.openLabel') })}</small>
      </div>
    );
  }
  function card({ task, days }: (typeof sorted)[number]) {
    const m = person(task);
    const open = expanded === task.id;
    const invalid =
      (!!cleaningAssignee(task) && !m) || (!cleaningAssignee(task) && task.taskAssign !== 'open' && task.substituteId !== null);
    const done = completed(task);
    return (
      <article
        className={`cl-card ${days < 0 ? 'overdue' : ''}`}
        key={task.id}
        draggable={view === 'people'}
        onDragStart={() => setDrag(task)}
        onDragEnd={() => {
          setDrag(null);
          setOver(null);
        }}
      >
        <button
          ref={task.id === target ? targetButton : undefined}
          className="cl-card-top"
          aria-expanded={open}
          onClick={() => setExpanded(open ? null : task.id)}
        >
          <span className="cl-card-ico">
            <CleaningIcon icon={task.icon} size={23} />
          </span>
          <span className="cl-card-main">
            <strong className="cl-card-title">{task.title}</strong>
            <span className="cl-card-meta">
              {m ? (
                <>
                  <Avatar member={m} ring={false} size={22} />
                  {m.name}
                </>
              ) : (
                t(invalid ? 'cleaning.reassign' : 'cleaning.openLabel')
              )}
              {task.substituteId !== undefined && <small>{t('cleaning.once')}</small>}
              {!!task.steps.length && <span>{t('cleaning.progress', { n: task.stepsDone.length, total: task.steps.length })}</span>}
              {settings.fairnessEnabled && <span className="cl-pts-pill">{task.points} ★</span>}
              <span className={`cl-due-pill ${days < 0 ? 'danger' : ''}`}>
                {days < 0
                  ? t('cleaning.overdueDays', { n: -days })
                  : days === 0
                    ? t('common.today')
                    : days === 1
                      ? t('common.tomorrow')
                      : dateLabel(task.dueDate)}
              </span>
            </span>
          </span>
          <span aria-hidden>{open ? '⌃' : '›'}</span>
        </button>
        {open && (
          <>
            {!!task.steps.length && (
              <>
                <div className="cl-meter" aria-hidden>
                  <i style={{ width: `${(100 * task.stepsDone.length) / task.steps.length}%`, background: 'var(--accent)' }} />
                </div>
                <ul className="cl-steps">
                  {task.steps.map((s, i) => {
                    const checked = task.stepsDone.includes(i);
                    return (
                      <li key={i}>
                        <button
                          className={`cl-step ${checked ? 'done' : ''}`}
                          aria-pressed={checked}
                          onClick={() => {
                            toggleStep(task.id, i);
                            haptic(checked ? 'tap' : 'match');
                            playSound(checked ? 'shopPop' : 'todoDone');
                          }}
                        >
                          <span className="cl-step-box" aria-hidden>
                            {checked ? '✓' : ''}
                          </span>
                          {s}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {task.notes && <p className="cl-card-note muted small">{task.notes}</p>}
            <small className="muted">
              {t(`cleaning.freq.${task.frequency}`)} · {dateLabel(task.dueDate)}
            </small>
            {m && !done ? (
              forecast(task, m.id)
            ) : (
              <strong>{done ? t('cleaning.doneToday') : t(`cleaning.taskAssign.${task.taskAssign}`)}</strong>
            )}
            <div className="cl-card-actions">
              <button
                className={`btn primary cl-done-btn ${isCompleting(task.id) ? 'done' : ''}`}
                disabled={done || isCompleting(task.id)}
                onClick={() => complete(task, days)}
              >
                ✓ {t('cleaning.doneBtn')}
              </button>
              {!!people.length && (
                <button className="btn" onClick={() => transfer(task)}>
                  {t('cleaning.transfer')}
                </button>
              )}
              <button
                className="icon-btn"
                aria-label={t('cleaning.more')}
                onClick={() => setAction({ task, kind: 'more', person: null, customDate: dayKey(addDays(today, 3)) })}
              >
                •••
              </button>
            </div>
          </>
        )}
      </article>
    );
  }
  function group(title: string, items: typeof sorted) {
    return (
      items.length > 0 && (
        <section className="cl-group">
          <div className="cl-group-head">
            <h3>{title}</h3>
            <span className="cl-group-count">{items.length}</span>
          </div>
          {items.map(card)}
        </section>
      )
    );
  }
  function history(full: boolean) {
    return (
      <ul className="cl-recent-list">
        {(full ? logs : logs.slice(0, 3)).map((log) => (
          <li key={log.id} className="cl-recent-item">
            <span style={{ color: 'var(--accent-ink, var(--accent))' }}>
              <CleaningIcon icon={log.icon} size={20} />
            </span>
            <div className="cl-recent-text">
              <strong>{log.taskTitle}</strong>
              <span className="muted small">
                {[byId.get(log.memberId)?.name, dateLabel(log.date), settings.fairnessEnabled ? `${log.points} ★` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
            {full && canUndoCleaning(state, log) && (
              <button
                className="btn small"
                onClick={() => {
                  close();
                  if (!undoLog(log.id)) changed();
                  else setNotice({ message: t('cleaning.restored') });
                }}
              >
                {t('dashboard.undo')}
              </button>
            )}
          </li>
        ))}
      </ul>
    );
  }
  function actionPanel({ task, kind, person: id, customDate }: Action) {
    const stale = !state.tasks.includes(task);
    const isDone = kind === 'complete';
    const tomorrow = dayKey(addDays(today, 1));
    const nextDay = dayKey(addDays(parseYmd(task.dueDate), 1));
    const chosenDate = customDate || tomorrow;
    const canAct = id === null ? !isDone : byId.has(id) || (id === 'household' && !members.length && !allowed?.length);
    return (
      <Panel title={kind === 'more' ? task.title : t(isDone ? 'cleaning.whoDidTitle' : 'cleaning.swapTitle')} close={close}>
        {stale ? (
          <p role="alert">{t('cleaning.changed')}</p>
        ) : kind === 'more' ? (
          <>
            <button className="btn" onClick={() => edit(task)}>
              {t('common.edit')}
            </button>
            {[nextDay, ...(task.dueDate < todayKey ? [tomorrow] : [])].map((date) => (
              <button
                className="btn"
                key={date}
                onClick={() => change(task, { dueDate: date }, t('cleaning.moved', { date: dateLabel(date) }))}
              >
                {date === tomorrow ? t('common.tomorrow') : t('cleaning.snoozeBtn')} · {dateLabel(date)}
              </button>
            ))}
            <div className="cl-date-row">
              <input
                type="date"
                aria-label={t('cleaning.pickDateLabel')}
                min={todayKey}
                value={chosenDate}
                onChange={(e) => setAction({ task, kind, person: id, customDate: e.target.value })}
              />
              <button
                type="button"
                className="btn"
                disabled={!chosenDate || chosenDate === task.dueDate}
                onClick={() => change(task, { dueDate: chosenDate }, t('cleaning.moved', { date: dateLabel(chosenDate) }))}
              >
                {t('cleaning.moveToDateBtn')}
              </button>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => change(task, { active: false }, t('cleaning.pausedToast', { title: task.title }))}
            >
              ⏸ {t('cleaning.pauseTaskBtn')}
            </button>
          </>
        ) : (
          <>
            <strong>{task.title}</strong>
            {isDone && task.dueDate > todayKey && <span>{t('cleaning.early', { date: dateLabel(task.dueDate) })}</span>}
            {isDone && task.steps.length > task.stepsDone.length && (
              <span>{t('cleaning.unfinished', { n: task.steps.length - task.stepsDone.length })}</span>
            )}
            {!isDone && <span>{t('cleaning.onceHint')}</span>}
            {people.length ? (
              <PersonPicker
                mode="single"
                label={t(isDone ? 'cleaning.whoDidTitle' : 'cleaning.swapTitle')}
                members={people}
                value={id}
                allOption={isDone ? undefined : { label: t('cleaning.openLabel') }}
                onChange={(person) => setAction({ task, kind, person })}
              />
            ) : (
              !canAct && <p role="alert">{t('cleaning.invalidPerson')}</p>
            )}
            {id && byId.has(id) && forecast(task, id)}
            <button
              className="btn primary"
              disabled={!canAct || (isDone && completed(task))}
              onClick={() => {
                if (isDone && id) finish(task, id);
                else if (!isDone)
                  change(
                    task,
                    { substituteId: id },
                    id
                      ? t('cleaning.swappedToast', { title: task.title, name: byId.get(id)?.name ?? '' })
                      : t('cleaning.movedToOpenToast', { title: task.title }),
                  );
              }}
            >
              {t(isDone ? 'cleaning.doneBtn' : 'cleaning.once')}
            </button>
            {!isDone && (
              <button className="btn" onClick={() => edit(task)}>
                {t('cleaning.changeRule')}
              </button>
            )}
          </>
        )}
      </Panel>
    );
  }
  return (
    <>
      <ModuleHeader
        title={t('titles.cleaning')}
        onSettings={onSettings}
        memberScope={
          people.length > 1
            ? {
                mode: 'participants',
                allowedIds: ids,
                strictParticipants: true,
                selectedIds: new Set(selected ? [selected] : []),
                onSelectOnly: (id) => setFilter(selected === id ? null : id),
                onShowAll: () => setFilter(null),
                multiSelect: false,
              }
            : undefined
        }
      />
      <div className="cl-mod">
        <WappToolbar<'upcoming' | 'people'>
          tabs={
            state.tasks.length
              ? [
                  { id: 'upcoming', label: `${t('cleaning.views.upcoming')} · ${due.length}` },
                  { id: 'people', label: t('cleaning.views.people') },
                ]
              : undefined
          }
          value={view}
          ariaLabel={t('titles.cleaning')}
          onChange={(next) => {
            setView(next);
            setExpanded(null);
          }}
          secondary={
            <>
              {settings.fairnessEnabled && !!state.tasks.length && (
                <button className="btn" onClick={() => setPanel('fairness')}>
                  {t('cleaning.fairnessBtn')}
                </button>
              )}
              {!!logs.length && (
                <button className="btn" onClick={() => setPanel('log')}>
                  {t('cleaning.logBtn')}
                </button>
              )}
            </>
          }
          primary={{
            label: t('cleaning.addTaskBtn'),
            icon: 'wappPlus',
            onClick: () => edit(newCleaningTask(selected ?? (settings.fairnessEnabled ? fairness.nextRecommendedId : ids[0]), today), true),
          }}
        />
        {notice && (
          <OverlayToast
            tone={notice.error ? 'warn' : 'ok'}
            onClose={() => setNotice(null)}
            action={
              notice.undo ? (
                <button
                  className="btn small"
                  onClick={() => {
                    if (notice.undo?.()) setNotice(null);
                    else changed();
                  }}
                >
                  {t('dashboard.undo')}
                </button>
              ) : undefined
            }
          >
            {notice.message}
          </OverlayToast>
        )}
        <div className="cl-scroll" ref={scrollRef} key={`${view}:${selected}`}>
          {!state.tasks.length ? (
            <div className="cl-empty">
              <div className="cl-empty-orb" aria-hidden>
                🧽
              </div>
              <h3>{t('cleaning.emptyTitle')}</h3>
              <p>{t('cleaning.emptyHint')}</p>
              <button
                className="btn primary"
                onClick={() => {
                  seedCleaningStarter(ids, lang, today);
                  playSound('eventSaved');
                }}
              >
                {t('cleaning.seedStarterBtn')}
              </button>
            </div>
          ) : view === 'upcoming' ? (
            <div className="cl-split">
              <div className="cl-main-col">
                {!due.length && (
                  <section className="cl-calm-banner">
                    <span className="cl-calm-check">✓</span>
                    <div>
                      <strong>{t('cleaning.allCaughtUp')}</strong>
                      <span className="muted small">{t('cleaning.allCaughtUpHint')}</span>
                    </div>
                  </section>
                )}
                {group(
                  t('cleaning.overdue'),
                  due.filter((x) => x.days < 0),
                )}
                {group(
                  t('common.today'),
                  due.filter((x) => x.days === 0),
                )}
              </div>
              <aside className="cl-side-col">
                {group(
                  t('cleaning.groups.week'),
                  visible.filter((x) => x.days > 0 && x.days <= 7),
                )}
                {group(
                  t('cleaning.groups.later'),
                  visible.filter((x) => x.days > 7),
                )}
                {settings.fairnessEnabled && (
                  <button className="cl-side-card cl-side-btn" onClick={() => setPanel('fairness')}>
                    <strong>
                      {t('cleaning.fairnessScoreLabel')} · {balance}
                    </strong>
                  </button>
                )}
                {!!logs.length && (
                  <section className="cl-side-card">
                    <div className="cl-side-head">
                      <h4>{t('cleaning.recentTitle')}</h4>
                      <button className="btn small" onClick={() => setPanel('log')}>
                        {t('cleaning.logBtn')}
                      </button>
                    </div>
                    {!settings.fairnessEnabled && people.length > 1 && fairness.totalCount > 0 && (
                      <div className="cl-tally" aria-label={t('cleaning.factualTallyLabel')}>
                        {fairness.rows.map((r) => {
                          const member = byId.get(r.memberId);
                          return (
                            member && (
                              <span key={r.memberId} className="cl-tally-chip">
                                <Avatar member={member} size={18} ring={false} />
                                {member.name}: <b>{r.count}×</b>
                              </span>
                            )
                          );
                        })}
                      </div>
                    )}
                    {history(false)}
                  </section>
                )}
                {pausedTasks.length > 0 && (
                  <details className="cl-side-card cl-paused">
                    <summary>{t('cleaning.pausedSectionTitle', { n: pausedTasks.length })}</summary>
                    <ul className="cl-recent-list">
                      {pausedTasks.map((task) => (
                        <li key={task.id} className="cl-recent-item">
                          <span style={{ color: 'var(--muted)' }}>
                            <CleaningIcon icon={task.icon} size={20} />
                          </span>
                          <div className="cl-recent-text">
                            <strong>{task.title}</strong>
                            <span className="muted small">{t(`cleaning.freq.${task.frequency}`)}</span>
                          </div>
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => change(task, { active: true }, t('cleaning.resumedToast', { title: task.title }))}
                          >
                            ▶ {t('cleaning.resumeTaskBtn')}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </aside>
            </div>
          ) : (
            <div className="cl-swimlanes">
              {[...people.filter((m) => !selected || m.id === selected), null].map((m) => {
                const key = m?.id ?? 'open';
                const items = visible.filter(({ task }) => person(task)?.id === m?.id);
                const row = fairness.rows.find((r) => r.memberId === m?.id);
                return (
                  <section
                    key={key}
                    className={`cl-lane ${m ? '' : 'is-open'} ${over === key ? 'drop-over' : ''}`}
                    onDragOver={(e) => {
                      if (drag) {
                        e.preventDefault();
                        setOver(key);
                      }
                    }}
                    onDragLeave={() => setOver(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (drag) transfer(drag, m?.id ?? null);
                      setDrag(null);
                      setOver(null);
                    }}
                  >
                    <div className="cl-lane-head">
                      {m && <Avatar member={m} size={36} ring={false} />}
                      <div className="cl-lane-meta">
                        <strong>{m?.name ?? t('cleaning.openLabel')}</strong>
                        <small>
                          {!m
                            ? t('cleaning.openLaneHint')
                            : settings.fairnessEnabled && row
                              ? `${row.points} ★ · ${t('cleaning.completedCount', { n: row.count })}`
                              : t('cleaning.memberTasksCount', { n: items.length })}
                        </small>
                      </div>
                    </div>
                    <div className="cl-lane-track">
                      {items.length ? items.map(card) : <span className="muted">{t('cleaning.laneEmpty')}</span>}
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
            stale={!editing.isNew && !state.tasks.includes(editing.task)}
            members={people}
            fairnessEnabled={settings.fairnessEnabled}
            today={today}
            onSave={upsertTask}
            onDelete={removeTask}
            onClose={() => setEditing(null)}
          />
        )}
        {action && actionPanel(action)}
        {panel === 'log' && (
          <Panel title={t('cleaning.logBtn')} close={close}>
            {!settings.fairnessEnabled && people.length > 1 && fairness.totalCount > 0 && (
              <div className="cl-tally" aria-label={t('cleaning.factualTallyLabel')}>
                {fairness.rows.map((r) => {
                  const member = byId.get(r.memberId);
                  return (
                    member && (
                      <span key={r.memberId} className="cl-tally-chip">
                        <Avatar member={member} size={18} ring={false} />
                        {member.name}: <b>{r.count}×</b>
                      </span>
                    )
                  );
                })}
              </div>
            )}
            <span className="muted small">{t('cleaning.undoHint')}</span>
            {history(true)}
          </Panel>
        )}
        {panel === 'fairness' && (
          <Panel title={t('cleaning.fairnessBtn')} close={close}>
            <strong>{balance}</strong>
            <small>
              {settings.fairnessWindowDays ? t('cleaning.windowDays', { n: settings.fairnessWindowDays }) : t('cleaning.windowAll')} ·{' '}
              {t('cleaning.fairnessWindowSummary', { pts: fairness.totalPoints, n: fairness.totalCount })}
            </small>
            {fairness.rows.map((row) => {
              const m = byId.get(row.memberId);
              return (
                m && (
                  <div className="cl-fair-row" key={m.id}>
                    <Avatar member={m} size={32} ring={false} />
                    <div className="cl-fair-info">
                      <div className="cl-fair-top">
                        <strong>{m.name}</strong>
                        <small>
                          {row.points} ★ · {t('cleaning.completedCount', { n: row.count })}
                        </small>
                      </div>
                      <div className="cl-meter" aria-hidden>
                        <i style={{ width: `${row.barPct}%`, background: 'var(--accent)' }} />
                      </div>
                    </div>
                  </div>
                )
              );
            })}
          </Panel>
        )}
      </div>
    </>
  );
}
