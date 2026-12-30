import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage, type MessageKey } from '../i18n';
import {
  canUndoCleaning,
  changeCleaningCycle,
  cleaningAssignee,
  cleaningCycle,
  cleaningDust,
  cleaningMembers,
  creditCleaningLog,
  frequencyDays,
  isOnPlan,
  newCleaningTask,
  noticeCleaningTask,
  orderedCleaningTasks,
  seedCleaningStarter,
  toggleCleaningThanks,
  useCleaning,
  type CleaningIconId,
  type CleaningLog,
  type CleaningTask,
} from '../lib/cleaning';
import { onCleaningViewRequest, pendingCleaning, requestCleaning, type CleaningView } from '../lib/cleaningNav';
import { cleaningPace, isMilestone, lastCleaned, newestFirst } from '../lib/cleaningStats';
import { useToday } from '../lib/clock';
import { addDays, dayKey, parseYmd } from '../lib/dates';
import { bump, calm, FLIGHT_MS, lift } from '../lib/flight';
import { haptic } from '../lib/haptics';
import { useIsDarkMode, useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import { useLifeSign } from '../lib/useLifeSign';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { CleaningIcon } from './CleaningIcon';
import { CleaningTaskEditor } from './CleaningTaskEditor';
import { CleaningWork } from './CleaningWork';
import { DustRow } from './DustRow';
import { ago, dateLabel, paceLabel, rhythmLabel } from './format';
import './cleaning.css';

type Notice = { message: string; undo?: () => boolean; error?: boolean };
type Dialog = { kind: 'task' | 'assign'; taskId: string } | { kind: 'credit'; logId: string } | { kind: 'log' };

/** Things people notice, offered while the household has few chores of its own. */
const IDEAS: { icon: CleaningIconId; title: MessageKey }[] = [
  { icon: 'vacuum', title: 'cleaning.ideas.vacuum' },
  { icon: 'trash', title: 'cleaning.ideas.trash' },
  { icon: 'dishes', title: 'cleaning.ideas.dishes' },
  { icon: 'laundry', title: 'cleaning.ideas.laundry' },
  { icon: 'bed', title: 'cleaning.ideas.bed' },
  { icon: 'fridge', title: 'cleaning.ideas.fridge' },
  { icon: 'window', title: 'cleaning.ideas.window' },
];
const QUICK = 5;
const DONE_SHOWN = 8;
/** An unanswered "who was it?" goes back to dust, so nothing looks done that was never saved. */
const ASK_MS = 30_000;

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
  const { members, deviceMemberId, settings: look } = useStore();
  const dark = useIsDarkMode();
  const allowed = useMiniApps().builtInMembers?.cleaning;
  const { state, upsertTask, removeTask, toggleStep, completeTask, undoLog } = useCleaning();
  const people = useMemo(() => cleaningMembers(members, allowed), [members, allowed]);
  const ids = useMemo(() => people.map((m) => m.id), [people]);
  const byId = new Map(people.map((m) => [m.id, m]));
  const [target] = useState(pendingCleaning);
  const [view, setView] = useSessionTab<CleaningView>('cleaning', 'todo', undefined, target ? 'todo' : undefined);
  // Most chores are open to everyone, so the phone starts with the whole household here, too.
  const [filter, setFilter] = useSessionState<string | null>('cleaning:filter', null, target ? null : undefined);
  const selected = filter && byId.has(filter) ? filter : null;
  const [editing, setEditing] = useState<{ task: CleaningTask; isNew: boolean } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(() =>
    // Usually the row itself comes into view. What is not on the list shows its details instead.
    target && state.tasks.some((x) => x.id === target && !isOnPlan(x)) ? { kind: 'task', taskId: target } : null,
  );
  const [asking, setAsking] = useState<CleaningTask | null>(null);
  const [fresh, setFresh] = useState<string | null>(target ?? null);
  const scrollRef = useSessionScroll<HTMLDivElement>(target ? null : `cleaning:scroll:${view}:${selected ?? 'all'}`);
  const [notice, setNotice] = useState<Notice | null>(() =>
    target && !state.tasks.some((x) => x.id === target) ? { message: t('cleaning.changed'), error: true } : null,
  );
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();
  useEffect(() => {
    requestCleaning();
    if (!target) return;
    const row = document.querySelector<HTMLElement>(`.cl-row[data-task="${CSS.escape(target)}"]`);
    row?.scrollIntoView({ block: 'center' });
    row?.querySelector<HTMLElement>('.cl-row-main')?.focus({ preventScroll: true });
  }, [target]);
  useEffect(
    () =>
      onCleaningViewRequest((next, memberId) => {
        setView(next);
        setFilter(memberId ?? null);
      }),
    [setView, setFilter],
  );
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(null), ASK_MS);
    return () => window.clearTimeout(timer);
  }, [asking]);

  const logs = useMemo(() => newestFirst(state.logs), [state.logs]);
  const last = useMemo(() => lastCleaned(state.logs), [state.logs]);
  const person = (task: CleaningTask) => byId.get(cleaningAssignee(task) ?? '');
  const forSelected = (task: CleaningTask) => !selected || !person(task) || person(task)?.id === selected;
  const sorted = useMemo(() => orderedCleaningTasks(state.tasks, today), [state.tasks, today]);
  const visible = sorted.filter(({ task }) => forSelected(task));
  const due = visible.filter((x) => x.days <= 0);
  const noticed = due.filter((x) => x.task.noticedAt !== undefined).sort((a, b) => b.task.noticedAt! - a.task.noticedAt!);
  const again = due
    .filter((x) => x.task.noticedAt === undefined)
    .sort((a, b) => cleaningDust(b.task, today) - cleaningDust(a.task, today) || a.days - b.days);
  const still = visible.filter((x) => x.days > 0);
  const paused = state.tasks.filter((task) => !task.active);
  const done = logs.filter((l) => !selected || l.memberId === selected);
  const bunnyHome = (again[0] ?? noticed[0])?.task.id;
  const bunny = useLifeSign(view === 'todo' && !!bunnyHome && !asking, () => true) === true;

  const counts = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of state.logs) n.set(l.taskId, (n.get(l.taskId) ?? 0) + 1);
    return n;
  }, [state.logs]);
  // What is not on the list yet, the most frequent chores first.
  const quick = [
    ...state.tasks
      .filter((task) => task.active && task.noticedAt === undefined && !(isOnPlan(task) && task.dueDate <= todayKey))
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.createdAt - b.createdAt)
      .map((task) => ({ key: task.id, title: task.title, icon: task.icon, task })),
    ...IDEAS.filter((idea) => !state.tasks.some((task) => task.icon === idea.icon)).map((idea) => ({
      key: idea.icon,
      title: t(idea.title),
      icon: idea.icon,
      task: undefined,
    })),
  ].slice(0, QUICK);

  const changed = () => setNotice({ message: t('cleaning.changed'), error: true });
  const close = useCallback(() => setDialog(null), []);
  const edit = (task: CleaningTask, isNew = false) => {
    close();
    setEditing({ task, isNew });
  };

  function finish(task: CleaningTask, id: string) {
    setAsking(null);
    const symbol = document.querySelector<HTMLElement>(`.cl-row[data-task="${CSS.escape(task.id)}"] [data-symbol]`);
    const from = symbol ?? document.querySelector<HTMLElement>(`.cl-row[data-task="${CSS.escape(task.id)}"] .cl-who-btn`);
    const fly = from && !calm() ? lift(from) : undefined;
    const log = completeTask(task.id, id, ids, today, task);
    if (!log) {
      changed();
      return;
    }
    const count = (counts.get(task.id) ?? 0) + 1;
    const name = byId.get(id)?.name;
    setNotice({
      message: isMilestone(count)
        ? t('cleaning.milestone', { n: count, title: task.title })
        : name
          ? t('cleaning.completedToast', { name, title: task.title })
          : t('cleaning.completedToastPlain', { title: task.title }),
      undo: () => undoLog(log.id),
    });
    if (!fly) return;
    requestAnimationFrame(() => {
      const goal = document.querySelector<HTMLElement>(`.cl-log[data-log="${CSS.escape(log.id)}"]`);
      const box = goal?.querySelector('.cl-log-who')?.getBoundingClientRect();
      if (!goal || !box || box.top < 0 || box.bottom > window.innerHeight) return;
      fly(box, { scale: 0.7 });
      goal.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLIGHT_MS });
      bump(goal, FLIGHT_MS);
    });
  }
  /** On a phone of its own and with a fixed person the answer is known. Otherwise ask, right in the row. */
  function complete(task: CleaningTask) {
    const known = [deviceMemberId, cleaningAssignee(task), people.length === 1 ? ids[0] : undefined].find((id) => id && byId.has(id));
    const actor = known ?? (!members.length && !allowed?.length ? 'household' : undefined);
    if (actor) {
      triggerCheckOff(task.id, () => finish(task, actor));
      return;
    }
    if (!people.length) {
      setNotice({ message: t('cleaning.invalidPerson'), error: true });
      return;
    }
    haptic('tap');
    setAsking(task);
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
  function markNeeded(task: CleaningTask) {
    close();
    const undo = noticeCleaningTask(task, today);
    if (!undo) {
      changed();
      return;
    }
    haptic('tap');
    playSound('eventSaved');
    setFresh(task.id);
    setNotice({ message: t('cleaning.noticedToast', { title: task.title }), undo });
  }
  function noticeIdea(icon: CleaningIconId, title: string) {
    const task: CleaningTask = { ...newCleaningTask(undefined, today), frequency: 'demand', icon, title };
    upsertTask(task, today);
    haptic('tap');
    playSound('eventSaved');
    setFresh(task.id);
    setNotice({
      message: t('cleaning.noticedToast', { title }),
      undo: () => {
        removeTask(task.id);
        return true;
      },
    });
  }

  function meta({ task, days }: (typeof sorted)[number]) {
    const log = last.get(task.id);
    const name = log && byId.get(log.memberId)?.name;
    const when = log ? [t('cleaning.last', { when: ago(log.date, today) }), name].filter(Boolean).join(' · ') : t('cleaning.never');
    if (task.noticedAt !== undefined) {
      const seen = dayKey(new Date(task.noticedAt));
      return `${t('cleaning.seen', { when: ago(seen, today) })}${log ? ` · ${when}` : ''}`;
    }
    // A fixed weekday or a rotation is a plan: then the date matters.
    const planned = days > 0 && (task.weekday !== undefined || task.taskAssign === 'rotation');
    return planned ? `${when} · ${days === 1 ? t('cleaning.dueTomorrow') : t('cleaning.dueOn', { date: dateLabel(task.dueDate) })}` : when;
  }
  function row(entry: (typeof sorted)[number]) {
    const { task } = entry;
    const ask = asking?.id === task.id;
    return (
      <li key={task.id} className={fresh === task.id ? 'cl-new' : undefined}>
        <DustRow
          task={task}
          dust={cleaningDust(task, today)}
          look={`${look.style}:${dark}`}
          meta={meta(entry)}
          member={person(task)}
          assignable={people.length > 1}
          clean={ask || isCompleting(task.id)}
          people={ask && !isCompleting(task.id) ? people : undefined}
          doneToday={task.noticedAt === undefined && last.get(task.id)?.date === todayKey}
          bunny={bunny && bunnyHome === task.id}
          onOpen={() => setDialog({ kind: 'task', taskId: task.id })}
          onAssign={() => setDialog({ kind: 'assign', taskId: task.id })}
          onDone={() => complete(task)}
          onWho={(id) => triggerCheckOff(task.id, () => finish(asking ?? task, id))}
          onCancel={() => setAsking(null)}
        />
      </li>
    );
  }
  function group(title: string, items: typeof sorted) {
    return (
      items.length > 0 && (
        <section className="cl-group">
          <h3>{title}</h3>
          <ul className="cl-rows">{items.map(row)}</ul>
        </section>
      )
    );
  }
  /** `own`: inside the dialog of its chore, the title is already there. */
  function logRow(log: CleaningLog, undoable: boolean, own = false) {
    const m = byId.get(log.memberId);
    const title = state.tasks.find((x) => x.id === log.taskId)?.title ?? log.taskTitle;
    return (
      <li key={log.id} className="cl-log" data-log={log.id}>
        <button
          type="button"
          className="cl-log-who"
          aria-label={t('cleaning.creditLabel', { title, name: m?.name ?? t('cleaning.household') })}
          disabled={people.length < 2}
          onClick={() => setDialog({ kind: 'credit', logId: log.id })}
        >
          {m ? <Avatar member={m} size={36} ring={false} /> : <CleaningIcon icon={log.icon} size={24} />}
        </button>
        <span className="cl-row-text">
          <strong>{own ? (m?.name ?? t('cleaning.household')) : title}</strong>
          <small>{[own ? dateLabel(log.date) : m?.name, ago(log.date, today)].filter(Boolean).join(' · ')}</small>
        </span>
        {undoable && canUndoCleaning(state, log) && (
          <button
            type="button"
            className="btn small"
            onClick={() => {
              if (undoLog(log.id)) setNotice({ message: t('cleaning.restored') });
              else changed();
            }}
          >
            {t('dashboard.undo')}
          </button>
        )}
        <button
          type="button"
          className={`cl-thanks ${log.thanked ? 'on' : ''}`}
          aria-pressed={!!log.thanked}
          aria-label={t('cleaning.thanks', { title })}
          onClick={(e) => {
            toggleCleaningThanks(log.id);
            haptic(log.thanked ? 'tap' : 'match');
            playSound(log.thanked ? 'shopPop' : 'todoDone');
            if (!log.thanked && !calm()) bump(e.currentTarget, 0);
          }}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" />
          </svg>
        </button>
      </li>
    );
  }

  function taskDialog(task: CleaningTask) {
    const history = logs.filter((l) => l.taskId === task.id);
    const pace = cleaningPace(history, today);
    const actor = person(task)?.id;
    const next = task.taskAssign === 'rotation' && actor ? cleaningCycle(task, actor, ids, today, state.logs) : undefined;
    const nextName = byId.get(next?.assigneeId ?? '')?.name;
    const tomorrow = dayKey(addDays(today, 1));
    const nextWeek = dayKey(addDays(parseYmd(todayKey), 7));
    const planned = isOnPlan(task);
    return (
      <Panel title={task.title} close={close}>
        <p className="cl-facts-line">
          {[rhythmLabel(task), pace && paceLabel(pace), history.length > 0 && t('cleaning.timesDone', { n: history.length })]
            .filter(Boolean)
            .join(' · ') || t('cleaning.never')}
        </p>
        {task.notes && <p className="muted">{task.notes}</p>}
        {!!task.steps.length && (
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
        )}
        {history.length > 0 && (
          <ul className="cl-log-list" aria-label={t('cleaning.doneTitle')}>
            {history.slice(0, 3).map((l) => logRow(l, true, true))}
          </ul>
        )}
        {nextName && next && <p className="muted">{t('cleaning.nextCycle', { name: nextName, date: dateLabel(next.dueDate) })}</p>}
        <div className="cl-actions">
          {!(planned && task.dueDate <= todayKey) && (
            <button className="btn primary" onClick={() => markNeeded(task)}>
              {t('cleaning.noticeBtn')}
            </button>
          )}
          {planned &&
            [tomorrow, nextWeek]
              .filter((date) => date !== task.dueDate)
              .map((date) => (
                <button
                  key={date}
                  className="btn"
                  onClick={() =>
                    // A chore without rhythm stays on the list, only for another day.
                    change(
                      task,
                      { dueDate: date, noticedAt: frequencyDays(task.frequency) ? undefined : task.noticedAt },
                      t('cleaning.moved', { date: dateLabel(date) }),
                    )
                  }
                >
                  {date === tomorrow ? t('cleaning.moveTomorrow') : t('cleaning.moveWeek')}
                </button>
              ))}
          {task.noticedAt !== undefined && !frequencyDays(task.frequency) && (
            <button
              className="btn"
              onClick={() => change(task, { noticedAt: undefined }, t('cleaning.droppedToast', { title: task.title }))}
            >
              {t('cleaning.dropBtn')}
            </button>
          )}
          {frequencyDays(task.frequency) > 0 && (
            <button className="btn" onClick={() => change(task, { active: false }, t('cleaning.pausedToast', { title: task.title }))}>
              {t('cleaning.pauseTaskBtn')}
            </button>
          )}
          <button className="btn" onClick={() => edit(task)}>
            {t('common.edit')}
          </button>
        </div>
      </Panel>
    );
  }
  function openDialog(d: Dialog) {
    if (d.kind === 'log')
      return (
        <Panel title={t('cleaning.doneTitle')} close={close}>
          <ul className="cl-log-list">{done.slice(0, 100).map((l) => logRow(l, true))}</ul>
          {done.length > 100 && <small className="muted">{t('cleaning.work.newest', { n: 100 })}</small>}
        </Panel>
      );
    if (d.kind === 'credit') {
      const log = state.logs.find((l) => l.id === d.logId);
      return (
        log && (
          <Panel title={t('cleaning.whoDidTitle')} close={close}>
            <strong>{log.taskTitle}</strong>
            <PersonPicker
              mode="single"
              label={t('cleaning.whoDidTitle')}
              members={people}
              value={log.memberId}
              onChange={(id) => {
                if (id) creditCleaningLog(log.id, id);
                haptic('tap');
                close();
              }}
            />
          </Panel>
        )
      );
    }
    const task = state.tasks.find((x) => x.id === d.taskId);
    if (!task) return null;
    if (d.kind === 'task') return taskDialog(task);
    return (
      <Panel title={t('cleaning.swapTitle')} close={close}>
        <strong>{task.title}</strong>
        <PersonPicker
          mode="single"
          label={t('cleaning.swapTitle')}
          members={people}
          value={person(task)?.id ?? null}
          allOption={{ label: t('cleaning.openLabel') }}
          onChange={(id) =>
            change(
              task,
              { substituteId: id },
              id
                ? t('cleaning.swappedToast', { title: task.title, name: byId.get(id)?.name ?? '' })
                : t('cleaning.movedToOpenToast', { title: task.title }),
            )
          }
        />
        <span className="muted">{t(task.taskAssign === 'open' ? 'cleaning.onceOpenHint' : 'cleaning.onceHint')}</span>
        <button className="btn" onClick={() => edit(task)}>
          {t('cleaning.changeRule')}
        </button>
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
        <WappToolbar<CleaningView>
          tabs={[
            { id: 'todo', label: due.length ? `${t('cleaning.views.todo')} · ${due.length}` : t('cleaning.views.todo') },
            { id: 'work', label: t('cleaning.views.work') },
          ]}
          value={view}
          ariaLabel={t('titles.cleaning')}
          onChange={setView}
          primary={{
            label: t('cleaning.addTaskBtn'),
            icon: 'wappPlus',
            onClick: () => edit({ ...newCleaningTask(undefined, today), frequency: 'demand' }, true),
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
          {view === 'work' ? (
            <CleaningWork
              state={state}
              people={people}
              member={selected ? byId.get(selected) : undefined}
              today={today}
              onOpenTask={(task) => setDialog({ kind: 'task', taskId: task.id })}
            />
          ) : (
            <div className="cl-split">
              <div className="cl-main-col">
                <section className="cl-group">
                  <h3>{t('cleaning.quickTitle')}</h3>
                  <div className="cl-quick">
                    {quick.map((q) => (
                      <button key={q.key} type="button" onClick={() => (q.task ? markNeeded(q.task) : noticeIdea(q.icon, q.title))}>
                        <CleaningIcon icon={q.icon} size={22} />
                        <span>{q.title}</span>
                      </button>
                    ))}
                  </div>
                </section>
                {!state.tasks.length && (
                  <section className="cl-empty">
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
                  </section>
                )}
                {!!state.tasks.length && !due.length && (
                  <p className="cl-calm">
                    <strong>{t('cleaning.allCaughtUp')}</strong>
                    <span>{t('cleaning.allCaughtUpHint')}</span>
                  </p>
                )}
                {group(t('cleaning.groups.noticed'), noticed)}
                {group(t('cleaning.groups.again'), again)}
                {group(t('cleaning.groups.fresh'), still)}
                {paused.length > 0 && (
                  <details className="cl-paused">
                    <summary>{t('cleaning.pausedSectionTitle', { n: paused.length })}</summary>
                    <ul className="cl-log-list">
                      {paused.map((task) => (
                        <li key={task.id} className="cl-log">
                          <CleaningIcon icon={task.icon} size={24} />
                          <span className="cl-row-text">
                            <strong>{task.title}</strong>
                            <small>{rhythmLabel(task)}</small>
                          </span>
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => change(task, { active: true }, t('cleaning.resumedToast', { title: task.title }))}
                          >
                            {t('cleaning.resumeTaskBtn')}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
              <aside className="cl-side-col">
                <section className="cl-group">
                  <h3>{t('cleaning.doneTitle')}</h3>
                  {done.length ? (
                    <ul className="cl-log-list">{done.slice(0, DONE_SHOWN).map((l) => logRow(l, false))}</ul>
                  ) : (
                    <p className="muted">{t('cleaning.logEmpty')}</p>
                  )}
                  {done.length > DONE_SHOWN && (
                    <button className="btn" onClick={() => setDialog({ kind: 'log' })}>
                      {t('cleaning.logBtn')}
                    </button>
                  )}
                </section>
              </aside>
            </div>
          )}
        </div>
        {editing && (
          <CleaningTaskEditor
            initial={editing.task}
            isNew={editing.isNew}
            stale={!editing.isNew && !state.tasks.includes(editing.task)}
            members={people}
            today={today}
            onSave={(task) => {
              upsertTask(task, today);
              if (editing.isNew) {
                setFresh(task.id);
                setView('todo');
              }
            }}
            onDelete={removeTask}
            onClose={() => setEditing(null)}
          />
        )}
        {dialog && openDialog(dialog)}
      </div>
    </>
  );
}
