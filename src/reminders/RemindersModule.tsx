import { useEffect, useMemo, useState } from 'react';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { locale, t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey } from '../lib/dates';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { haptic } from '../lib/haptics';
import { pendingReminder, requestReminder } from '../lib/reminderNav';
import {
  addCalendarMonths,
  canUndoReminder,
  defaultReminderTask,
  deferReminderUntil,
  reminderOn,
  reminderRows,
  reminderWakeDate,
  remindersStore,
  scopedReminders,
  seedRemindersStarter,
  summarizeReminderCosts,
  useReminders,
  type ReminderEntity,
  type ReminderItem,
} from '../lib/reminders';
import { playSound } from '../lib/sounds';
import { useLifeSign } from '../lib/useLifeSign';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { AwakeCard } from './AwakeCard';
import { ReminderBed } from './ReminderBed';
import { AppointmentDialog, DeferDialog, DoneDialog, type Outcome } from './ReminderDialogs';
import { ReminderEntityEditor, ReminderItemEditor } from './ReminderEditor';
import { ReminderIcon } from './ReminderIcon';
import { ReminderProfile } from './ReminderProfile';
import { ReminderTimeline } from './ReminderTimeline';
import { ReminderWizard } from './ReminderWizard';
import { dateLabel } from './wording';
import './reminders.css';

type View = 'upcoming' | 'entities';
type Notice = { message: string; undo?: string; error?: boolean };
type Panel =
  | { kind: 'log' | 'wizard' | 'starter' }
  | { kind: 'profile'; id: string }
  | { kind: 'entity'; entity: ReminderEntity }
  | { kind: 'edit' | 'done' | 'defer' | 'appointment'; item: ReminderItem; entity: ReminderEntity }
  | { kind: 'add'; entity: ReminderEntity }
  | { kind: 'assign'; entity: ReminderEntity; item?: ReminderItem; person?: string };

/** Untouched for this long, the view returns to today. */
const BACK_TO_TODAY_MS = 25_000;
const euro = (cents: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(cents / 100);

export function RemindersModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const today = useToday();
  const day = dayKey(today);
  const { members, memberById, deviceMemberId } = useStore();
  const allowed = useMiniApps().builtInMembers?.reminders;
  const people = members.filter((m) => !allowed?.length || allowed.includes(m.id));
  const ids = people.map((m) => m.id);
  const {
    state: raw,
    settings,
    upsertEntity,
    removeEntity,
    upsertItem,
    removeItem,
    createEntityWithReminders,
    completeItem,
    setAppointment,
    undoLog,
  } = useReminders();
  const state = useMemo(() => scopedReminders(raw, allowed), [raw, allowed]);
  const rows = useMemo(() => reminderRows(state, today), [state, today]);
  const [target] = useState(pendingReminder);
  const found = !!target && rows.some((r) => r.item.id === target);
  const [view, setView] = useSessionTab<View>('reminders', 'upcoming', undefined, target ? 'upcoming' : undefined);
  const [filter, setFilter] = useSessionState<string | null>(
    'reminders:filter',
    () => (deviceMemberId && rows.some((r) => r.ownerId === deviceMemberId) ? deviceMemberId : null),
    target ? null : undefined,
  );
  const selected = filter && ids.includes(filter) ? filter : null;
  const matches = (id?: string) => !selected || !id || selected === id;
  const visible = useMemo(() => rows.filter((r) => !selected || !r.ownerId || r.ownerId === selected), [rows, selected]);
  const items = useMemo(() => visible.map((r) => r.item), [visible]);
  const entities = state.entities.filter(
    (e) => visible.some((r) => r.entity === e) || (!rows.some((r) => r.entity === e) && matches(e.memberId)),
  );
  const logs = state.logs.filter((l) => matches(l.memberId)).sort((a, b) => b.completedAt - a.completedAt);
  const costs = summarizeReminderCosts(items);

  const [weeks, setWeeks] = useState(0);
  const date = useMemo(() => addDays(today, weeks * 7), [today, weeks]);
  useEffect(() => {
    if (!weeks) return;
    const timer = window.setTimeout(() => setWeeks(0), BACK_TO_TODAY_MS);
    return () => window.clearTimeout(timer);
  }, [weeks]);
  const shown = useMemo(
    () =>
      visible.flatMap((row) => {
        const at = reminderOn(row.item, date, today);
        return at ? [{ ...row, ...at }] : [];
      }),
    [visible, date, today],
  );
  const awake = shown.filter((r) => r.awake).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const asleep = shown.filter((r) => !r.awake).sort((a, b) => a.wake.localeCompare(b.wake));
  const awakeToday = visible.filter((r) => r.awake).length;

  const scrollRef = useSessionScroll<HTMLDivElement>(target ? null : `reminders:scroll:${view}:${selected ?? 'all'}`);
  const [panel, setPanel] = useState<Panel | null>(found ? { kind: 'profile', id: target } : null);
  const close = () => setPanel(null);
  const peeking = useLifeSign(view === 'upcoming' && !weeks && !panel && asleep.length > 0, () => {
    const near = asleep.slice(0, 12);
    return near[Math.floor(Math.random() * near.length)]?.item.id ?? null;
  });
  const [notice, setNotice] = useState<Notice | null>(() => (target && !found ? { message: t('reminders.changed'), error: true } : null));
  useEffect(() => requestReminder(), []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const isDoneToday = (id: string) => raw.logs.some((l) => l.date === day && l.itemId === id);
  const act = (kind: 'edit' | 'done' | 'defer' | 'appointment', row: { item: ReminderItem; entity: ReminderEntity }) =>
    setPanel({ kind, item: row.item, entity: row.entity });
  const costOf = (item: ReminderItem) =>
    settings.costsEnabled && item.costCents
      ? `${euro(item.costCents)} · ${t(`reminders.costCycles.${item.costCycle ?? 'yearly'}`)}`
      : undefined;
  const current = (id: string) => remindersStore.get().items.find((i) => i.id === id);

  function undo(id: string) {
    const ok = undoLog(id);
    close();
    setNotice({ message: t(ok ? 'reminders.restored' : 'reminders.changed'), error: !ok });
    if (ok) playSound('shopPop');
  }
  function finish(item: ReminderItem, entity: ReminderEntity, { replaced, ...outcome }: Outcome) {
    const log = completeItem(item.id, today, item, outcome);
    close();
    if (!log) {
      setNotice({ message: t('reminders.changed'), error: true });
      return;
    }
    playSound('todoDone');
    haptic('match');
    const next = current(item.id);
    setNotice({
      message: next?.active
        ? t('reminders.sleepsAgain', { title: item.title, date: dateLabel(reminderWakeDate(next)) })
        : t('reminders.completedToast', { entity: entity.name, title: item.title }),
      undo: log.id,
    });
    if (replaced && next) setPanel({ kind: 'edit', item: next, entity });
  }
  function sleepUntil(item: ReminderItem, until?: string) {
    deferReminderUntil(item.id, until);
    close();
    haptic('tap');
    if (until) setNotice({ message: t('reminders.deferredToast', { date: dateLabel(until) }) });
  }
  function book(item: ReminderItem, on?: string, time?: string) {
    const ok = setAppointment(item.id, on, time);
    close();
    haptic('tap');
    setNotice({
      message: !ok
        ? t('reminders.changed')
        : on
          ? t('reminders.appointmentToast', { date: dateLabel(on) })
          : t('reminders.appointmentCleared'),
      error: !ok,
    });
  }

  const hiddenEntities = raw.entities.filter((e) => !state.entities.includes(e));
  const hiddenItems = raw.items.filter((i) => i.active && !state.items.includes(i) && state.entities.some((e) => e.id === i.entityId));
  const hidden = hiddenEntities.length + hiddenItems.length;
  const profile = panel?.kind === 'profile' ? rows.find((r) => r.item.id === panel.id) : undefined;
  const stale =
    panel &&
    (panel.kind === 'profile'
      ? !profile
      : 'entity' in panel &&
        (!raw.entities.includes(panel.entity) ||
          ('item' in panel && panel.item && !raw.items.includes(panel.item)) ||
          (panel.kind !== 'assign' &&
            (!state.entities.includes(panel.entity) || ('item' in panel && !!panel.item && !state.items.includes(panel.item))))));
  function dialog() {
    if (!panel) return null;
    if (stale)
      return (
        <Modal label={t('reminders.changed')} onClose={close}>
          <div className="modal rm-dialog-wide">
            <div className="rm-dialog-body">
              <p role="alert">{t('reminders.changed')}</p>
              <button className="btn" onClick={close}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      );
    if (panel.kind === 'wizard')
      return (
        <ReminderWizard
          existingEntities={state.entities}
          members={people}
          today={today}
          onAttachToExisting={(entity) => setPanel({ kind: 'add', entity })}
          onCreate={(entity, items) => {
            createEntityWithReminders(entity, items);
            setFilter(null);
            setNotice({ message: t('reminders.entityCreatedToast', { name: entity.name, n: items.length }) });
          }}
          onClose={close}
        />
      );
    if (panel.kind === 'entity')
      return (
        <ReminderEntityEditor
          entity={panel.entity}
          members={people}
          itemCount={raw.items.filter((i) => i.entityId === panel.entity.id).length}
          onSave={upsertEntity}
          onDelete={removeEntity}
          onClose={close}
        />
      );
    if (panel.kind === 'edit' || panel.kind === 'add')
      return (
        <ReminderItemEditor
          initial={
            panel.kind === 'edit'
              ? panel.item
              : {
                  entityId: panel.entity.id,
                  title: '',
                  dueDate: dayKey(addCalendarMonths(today, 6)),
                  interval: '1y',
                  leadDays: 30,
                  task: defaultReminderTask(panel.entity.kind),
                  active: true,
                }
          }
          isNew={panel.kind === 'add'}
          entities={state.entities}
          members={people}
          costsEnabled={settings.costsEnabled}
          onSave={(draft) => {
            const saved = upsertItem(draft);
            if (!matches(saved.memberId ?? state.entities.find((e) => e.id === saved.entityId)?.memberId)) setFilter(null);
          }}
          onDelete={removeItem}
          onClose={close}
        />
      );
    const titles = {
      log: 'reminders.logBtn',
      starter: 'reminders.seedStarterBtn',
      assign: 'reminders.reassign',
      defer: 'reminders.deferTitle',
      appointment: 'reminders.appointmentTitle',
      done: 'reminders.doneTitle',
    } as const;
    const title = panel.kind === 'profile' ? profile!.item.title : t(titles[panel.kind]);
    return (
      <Modal label={title} onClose={close}>
        <div className="modal rm-dialog-wide">
          <div className="rm-dialog-head">
            <h2>{title}</h2>
            <button className="icon-btn" aria-label={t('common.close')} onClick={close}>
              ✕
            </button>
          </div>
          <div className="rm-dialog-body">
            {profile && (
              <ReminderProfile
                item={profile.item}
                entity={profile.entity}
                owner={(profile.ownerId && memberById.get(profile.ownerId)?.name) || t('reminders.householdLabel')}
                today={today}
                cost={costOf(profile.item)}
                hideNumber={!deviceMemberId}
                doneToday={isDoneToday(profile.item.id)}
                onEdit={() => act('edit', profile)}
                onDone={() => act('done', profile)}
                onAppointment={() => act('appointment', profile)}
                onSleep={() => act('defer', profile)}
              />
            )}
            {panel.kind === 'log' && (
              <ul className="rm-recent-list rm-log-full">
                {logs.map((l) => (
                  <li key={l.id} className="rm-log-row">
                    <ReminderIcon kind={l.entityKind} title={l.title} size={20} />
                    <div className="rm-recent-text">
                      <strong>{l.title}</strong>
                      <span className="muted small">
                        {l.entityName} · {dateLabel(l.date)}
                      </span>
                    </div>
                    {canUndoReminder(raw, l) && (
                      <button className="btn" onClick={() => undo(l.id)}>
                        {t('dashboard.undo')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {panel.kind === 'starter' && (
              <>
                <p>{t('reminders.starterHint', { name: people[0]?.name ?? t('reminders.householdLabel') })}</p>
                <button
                  className="btn primary"
                  disabled={!!raw.entities.length}
                  onClick={() => {
                    seedRemindersStarter(ids, lang, today);
                    close();
                    setView('upcoming');
                    setFilter(null);
                  }}
                >
                  {t('reminders.seedStarterBtn')}
                </button>
              </>
            )}
            {panel.kind === 'assign' && (
              <>
                <span>
                  {t(`reminders.kinds.${panel.entity.kind}`)} {panel.item && dateLabel(panel.item.dueDate)}
                </span>
                <PersonPicker
                  mode="single"
                  label={t('reminders.reassign')}
                  members={people}
                  value={panel.person ?? null}
                  onChange={(id) => setPanel({ ...panel, person: id ?? undefined })}
                />
                <button
                  className="btn primary"
                  disabled={!panel.person || !ids.includes(panel.person)}
                  onClick={() => {
                    if (panel.item) upsertItem({ ...panel.item, memberId: panel.person });
                    else upsertEntity({ ...panel.entity, memberId: panel.person });
                    close();
                  }}
                >
                  {t('common.save')}
                </button>
              </>
            )}
            {(panel.kind === 'defer' || panel.kind === 'done' || panel.kind === 'appointment') && (
              <strong>
                {panel.entity.name} · {panel.item.title}
              </strong>
            )}
            {panel.kind === 'defer' && (
              <DeferDialog item={panel.item} today={today} onDefer={(until) => sleepUntil(panel.item, until)} onCancel={close} />
            )}
            {panel.kind === 'appointment' && (
              <AppointmentDialog item={panel.item} today={today} onSave={(on, time) => book(panel.item, on, time)} onCancel={close} />
            )}
            {panel.kind === 'done' && (
              <DoneDialog
                key={day}
                item={panel.item}
                today={today}
                onFinish={(outcome) => finish(panel.item, panel.entity, outcome)}
                onCancel={close}
              />
            )}
          </div>
        </div>
      </Modal>
    );
  }

  const nextUp = asleep[0];
  return (
    <>
      <ModuleHeader
        title={t('titles.reminders')}
        onSettings={onSettings}
        memberScope={
          people.length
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
      <div className="rm-mod">
        <WappToolbar<View>
          tabs={
            raw.entities.length
              ? [
                  { id: 'upcoming', label: `${t('reminders.views.upcoming')} · ${awakeToday}` },
                  { id: 'entities', label: t('reminders.views.entities') },
                ]
              : undefined
          }
          value={view}
          onChange={(next) => {
            setView(next);
            setWeeks(0);
          }}
          ariaLabel={t('titles.reminders')}
          secondary={
            logs.length ? (
              <button className="btn" onClick={() => setPanel({ kind: 'log' })}>
                {t('reminders.logBtn')}
              </button>
            ) : undefined
          }
          primary={{ label: t('reminders.addBtn'), icon: 'wappPlus', onClick: () => setPanel({ kind: 'wizard' }) }}
        />
        {notice && (
          <OverlayToast
            tone={notice.error ? 'danger' : 'ok'}
            action={
              notice.undo ? (
                <button className="btn" onClick={() => undo(notice.undo!)}>
                  {t('dashboard.undo')}
                </button>
              ) : undefined
            }
          >
            {notice.message}
          </OverlayToast>
        )}
        <div className="rm-scroll" ref={scrollRef} key={`${view}:${selected}`}>
          {!raw.entities.length ? (
            <div className="rm-empty">
              <div className="rm-empty-orb" aria-hidden>
                🔔
              </div>
              <h3>{t('reminders.emptyTitle')}</h3>
              <p className="muted">{t('reminders.emptyHint')}</p>
              <div className="rm-empty-actions">
                <button className="btn primary" onClick={() => setPanel({ kind: 'wizard' })}>
                  {t('reminders.setupFirstBtn')}
                </button>
                <button className="btn" onClick={() => setPanel({ kind: 'starter' })}>
                  {t('reminders.seedStarterBtn')}
                </button>
              </div>
            </div>
          ) : (
            <>
              {!!hidden && !selected && (
                <div className="rm-active-filter">
                  <span>{t('reminders.hidden', { n: hidden })}</span>
                  {view === 'upcoming' && (
                    <button className="btn" onClick={() => setView('entities')}>
                      {t('reminders.views.entities')}
                    </button>
                  )}
                </div>
              )}
              {view === 'upcoming' ? (
                !visible.length ? (
                  <p className="muted">{t('reminders.noActiveItems')}</p>
                ) : (
                  <>
                    <div className={`rm-lead ${weeks ? 'ahead' : ''}`}>
                      <h2>
                        {awake.length ? t('reminders.awakeCount', { n: awake.length }) : t('reminders.allAsleep')}
                        {awake.length > 0 && asleep.length > 0 && <span> {t('reminders.asleepCount', { n: asleep.length })}</span>}
                      </h2>
                      <p>
                        {weeks > 0 && <strong>{t('reminders.aheadOn', { date: dateLabel(dayKey(date)) })} </strong>}
                        {nextUp && t('reminders.nextUp', { title: nextUp.item.title, date: dateLabel(nextUp.wake) })}
                      </p>
                    </div>
                    {awake.length > 0 && (
                      <div className="rm-awake">
                        {awake.map((row) => (
                          <AwakeCard
                            key={row.item.id}
                            item={row.item}
                            entity={row.entity}
                            person={row.ownerId ? memberById.get(row.ownerId) : undefined}
                            dueDate={row.dueDate}
                            date={date}
                            ahead={weeks > 0}
                            doneToday={isDoneToday(row.item.id)}
                            onOpen={() => setPanel({ kind: 'profile', id: row.item.id })}
                            onDone={() => act('done', row)}
                            onAppointment={() => act('appointment', row)}
                            onSleep={() => act('defer', row)}
                          />
                        ))}
                      </div>
                    )}
                    {asleep.length > 0 && (
                      <ReminderBed sleepers={asleep} date={date} peeking={peeking} onOpen={(id) => setPanel({ kind: 'profile', id })} />
                    )}
                  </>
                )
              ) : (
                <>
                  {settings.costsEnabled && costs.count > 0 && (
                    <p className="rm-costs">
                      {t('reminders.costsSummaryTitle')}{' '}
                      <strong>
                        {euro(costs.monthlyCents)} {t('reminders.costPerMonth')}
                      </strong>{' '}
                      · {euro(costs.yearlyCents)} {t('reminders.costPerYear')}
                    </p>
                  )}
                  <div className="rm-entities-grid">
                    {entities.map((entity) => {
                      const list = visible.filter((r) => r.entity === entity);
                      return (
                        <section className="rm-ent-card" key={entity.id}>
                          <div className="rm-ent-card-head">
                            <span className="rm-ent-badge">
                              <ReminderIcon kind={entity.kind} size={26} />
                            </span>
                            <div className="rm-ent-head-text">
                              <h3>{entity.name}</h3>
                              <span className="small muted">
                                {entity.memberId ? memberById.get(entity.memberId)?.name : t('reminders.householdLabel')}
                              </span>
                            </div>
                            <button
                              className="icon-btn"
                              aria-label={`${t('reminders.editEntityTitle')}: ${entity.name}`}
                              onClick={() => setPanel({ kind: 'entity', entity })}
                            >
                              ✎
                            </button>
                          </div>
                          {list.length ? (
                            <ul className="rm-ent-items">
                              {list.map((row) => (
                                <li key={row.item.id}>
                                  <button
                                    type="button"
                                    className="rm-ent-item"
                                    onClick={() => setPanel({ kind: 'profile', id: row.item.id })}
                                  >
                                    <ReminderIcon kind={entity.kind} title={row.item.title} symbol={row.item.symbol} size={28} />
                                    <span className="rm-ent-text">
                                      <strong>{row.item.title}</strong>
                                      <span>
                                        {[row.item.provider ?? row.item.location, costOf(row.item)].filter(Boolean).join(' · ') ||
                                          t('reminders.noFacts')}
                                      </span>
                                    </span>
                                    <span className={`rm-pill ${row.awake ? (row.days < 0 ? 'late' : 'awake') : ''}`}>
                                      {row.item.termEnd
                                        ? t('reminders.runsUntil', { date: dateLabel(row.item.termEnd) })
                                        : t('reminders.until', { date: dateLabel(row.item.dueDate) })}
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="muted">{t('reminders.entityNoItems')}</span>
                          )}
                          <button className="btn rm-ent-add" onClick={() => setPanel({ kind: 'add', entity })}>
                            + {t('reminders.addItemBtn')}
                          </button>
                        </section>
                      );
                    })}
                    {!selected &&
                      hiddenEntities.map((entity) => (
                        <button key={entity.id} className="btn" onClick={() => setPanel({ kind: 'assign', entity })}>
                          {t(`reminders.kinds.${entity.kind}`)} · {t('reminders.reassign')}
                        </button>
                      ))}
                    {!selected &&
                      hiddenItems.map((item) => (
                        <button
                          key={item.id}
                          className="btn"
                          onClick={() => setPanel({ kind: 'assign', entity: state.entities.find((e) => e.id === item.entityId)!, item })}
                        >
                          {dateLabel(item.dueDate)} · {t('reminders.reassign')}
                        </button>
                      ))}
                    {!entities.length && !!selected && <span>{t('reminders.noActiveItems')}</span>}
                  </div>
                </>
              )}
            </>
          )}
        </div>
        {view === 'upcoming' && visible.length > 0 && <ReminderTimeline items={items} today={today} weeks={weeks} onChange={setWeeks} />}
        {dialog()}
      </div>
    </>
  );
}
