import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { WappToolbar } from '../components/ViewTabs';
import { locale, t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt } from '../lib/dates';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { haptic } from '../lib/haptics';
import { pendingReminder, requestReminder } from '../lib/reminderNav';
import {
  addCalendarMonths,
  advanceDueDate,
  canUndoReminder,
  deferReminderUntil,
  formatReminderCountdown,
  nextWeekendYmd,
  parseYmd,
  reminderRows,
  scopedReminders,
  seedRemindersStarter,
  summarizeReminderCosts,
  useReminders,
  validReminderDate,
  type ReminderEntity,
  type ReminderItem,
} from '../lib/reminders';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { ReminderEntityEditor, ReminderItemEditor } from './ReminderEditor';
import { ReminderIcon } from './ReminderIcon';
import { ReminderWizard } from './ReminderWizard';
import './reminders.css';

type Row = ReturnType<typeof reminderRows>[number];
type View = 'upcoming' | 'entities';
type Notice = { message: string; undo?: string; error?: boolean };
type Panel =
  | { kind: 'log' | 'wizard' | 'starter' }
  | { kind: 'entity'; entity: ReminderEntity }
  | { kind: 'edit'; item: ReminderItem; entity: ReminderEntity }
  | { kind: 'add'; entity: ReminderEntity }
  | { kind: 'done'; row: Row; next: string; day: string }
  | { kind: 'defer'; item: ReminderItem; entity: ReminderEntity; until: string }
  | { kind: 'assign'; entity: ReminderEntity; item?: ReminderItem; person?: string };

const dateLabel = (value: string) => fmt(parseYmd(value), { day: 'numeric', month: 'short', year: 'numeric' });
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
    undoLog,
  } = useReminders();
  const state = useMemo(() => scopedReminders(raw, allowed), [raw, allowed]);
  const rows = useMemo(() => reminderRows(state, today), [state, today]);
  const [target] = useState(pendingReminder);
  const [view, setView] = useSessionTab<View>('reminders', 'upcoming', undefined, target ? 'upcoming' : undefined);
  const [filter, setFilter] = useSessionState<string | null>(
    'reminders:filter',
    () => (deviceMemberId && rows.some((r) => r.ownerId === deviceMemberId) ? deviceMemberId : null),
    target ? null : undefined,
  );
  const selected = filter && ids.includes(filter) ? filter : null;
  const [object, setObject] = useSessionState<string | null>('reminders:object', null, target ? null : undefined);
  const activeObject = state.entities.find((e) => e.id === object);
  const matches = (id?: string) => !selected || !id || selected === id;
  const personal = rows.filter((r) => matches(r.ownerId));
  const entities = state.entities.filter(
    (e) => personal.some((r) => r.entity === e) || (!rows.some((r) => r.entity === e) && matches(e.memberId)),
  );
  const visible = personal.filter((r) => !activeObject || r.entity === activeObject);
  const urgent = visible.filter((r) => r.urgency !== 'ok');
  const logs = state.logs.filter((l) => matches(l.memberId)).sort((a, b) => b.completedAt - a.completedAt);
  const costs = summarizeReminderCosts(visible.map((r) => r.item));
  const [expanded, setExpanded] = useSessionState<string | null | undefined>('reminders:expanded', undefined, target);
  const scrollRef = useSessionScroll<HTMLDivElement>(target ? null : `reminders:scroll:${view}:${selected ?? 'all'}:${object ?? 'all'}`);
  const open = expanded === undefined ? urgent[0]?.item.id : expanded;
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const focus = useRef<HTMLButtonElement>(null);
  const [notice, setNotice] = useState<Notice | null>(() =>
    target && !rows.some((r) => r.item.id === target) ? { message: t('reminders.changed'), error: true } : null,
  );
  useEffect(() => {
    requestReminder();
    if (target) {
      focus.current?.focus({ preventScroll: true });
      focus.current?.scrollIntoView({ block: 'start' });
    }
  }, [target]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  function undo(id: string) {
    const ok = undoLog(id);
    close();
    setExpanded(undefined);
    setNotice({ message: t(ok ? 'reminders.restored' : 'reminders.changed'), error: !ok });
    if (ok) playSound('shopPop');
  }
  function finish(action: Extract<Panel, { kind: 'done' }>) {
    const { item, entity } = action.row;
    const log = completeItem(item.id, today, item, action.next);
    close();
    if (!log) {
      setNotice({ message: t('reminders.changed'), error: true });
      return;
    }
    playSound('todoDone');
    haptic('match');
    setExpanded(undefined);
    setNotice({ message: t('reminders.completedToast', { entity: entity.name, title: item.title }), undo: log.id });
  }
  function card(row: Row) {
    const { item, entity, ownerId, days, urgency } = row;
    const person = ownerId ? memberById.get(ownerId) : undefined;
    const showing = open === item.id;
    const once = item.interval === 'once';
    const next = advanceDueDate(item.dueDate, item.interval, today);
    const done = raw.logs.some((l) => l.date === day && l.itemId === item.id);
    return (
      <article key={item.id} className={`rm-card urg-${urgency}`}>
        <button
          type="button"
          className="rm-card-top"
          ref={target === item.id ? focus : undefined}
          aria-expanded={showing}
          onClick={() => setExpanded(showing ? null : item.id)}
        >
          <span
            className="rm-card-ico"
            style={{ background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))', color: 'var(--accent-ink, var(--accent))' }}
          >
            <ReminderIcon kind={entity.kind} size={24} />
          </span>
          <span className="rm-card-main">
            <span className="small muted">
              {entity.name} · {person?.name ?? t('reminders.householdLabel')}
            </span>
            <strong>{item.title}</strong>
            <span className="rm-card-meta">
              <span className={`rm-pill urg-${urgency}`}>{formatReminderCountdown(days)}</span>
              <span className="muted small">{dateLabel(item.dueDate)}</span>
              {item.deferUntil && item.deferUntil > day && (
                <span className="muted small">· {t('reminders.deferredUntil', { date: dateLabel(item.deferUntil) })}</span>
              )}
            </span>
          </span>
          {person && <Avatar member={person} size={24} ring={false} />}
          <span aria-hidden>{showing ? '⌃' : '›'}</span>
        </button>
        {showing && (
          <>
            <div className="rm-summary">
              {item.notes && <span>{item.notes}</span>}
              {item.provider && <span>{item.provider}</span>}
              {settings.costsEnabled && !!item.costCents && (
                <span>
                  {euro(item.costCents)} · {t(`reminders.costCycles.${item.costCycle ?? 'yearly'}`)}
                </span>
              )}
              <strong>
                {done ? t('reminders.doneToday') : once ? t('reminders.ends') : t('reminders.forecast', { date: dateLabel(next) })}
              </strong>
              <span className="small muted">
                {t(`reminders.intervals.${item.interval}`)} · {t('reminders.leadDays', { n: item.leadDays })}
              </span>
            </div>
            <div className="rm-card-actions">
              {!done && (
                <button type="button" className="btn primary rm-done-btn" onClick={() => setPanel({ kind: 'done', row, next, day })}>
                  ✓ {t('reminders.doneBtn')}
                </button>
              )}
              {!done && urgency !== 'ok' && (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setPanel({
                      kind: 'defer',
                      item,
                      entity,
                      until: item.deferUntil && item.deferUntil > day ? item.deferUntil : nextWeekendYmd(today),
                    })
                  }
                >
                  {t('reminders.deferBtn')}
                </button>
              )}
              <button type="button" className="btn rm-edit-btn" onClick={() => setPanel({ kind: 'edit', item, entity })}>
                {t('common.edit')}
              </button>
            </div>
          </>
        )}
      </article>
    );
  }
  function group(label: string, list: Row[]) {
    return (
      list.length > 0 && (
        <section className="rm-group">
          <div className="rm-group-head">
            <h3>{label}</h3>
            <span className="rm-group-count">{list.length}</span>
          </div>
          {list.map(card)}
        </section>
      )
    );
  }
  const hiddenEntities = raw.entities.filter((e) => !state.entities.includes(e));
  const hiddenItems = raw.items.filter((i) => i.active && !state.items.includes(i) && state.entities.some((e) => e.id === i.entityId));
  const hidden = hiddenEntities.length + hiddenItems.length;
  const stale =
    panel &&
    'entity' in panel &&
    (!raw.entities.includes(panel.entity) ||
      ('item' in panel && panel.item && !raw.items.includes(panel.item)) ||
      (panel.kind !== 'assign' &&
        (!state.entities.includes(panel.entity) || (panel.kind === 'edit' && !state.items.includes(panel.item)))));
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
            setObject(null);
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
                  active: true,
                }
          }
          isNew={panel.kind === 'add'}
          entities={state.entities}
          members={people}
          costsEnabled={settings.costsEnabled}
          onSave={(draft) => {
            const saved = upsertItem(draft);
            setExpanded(saved.id);
            setObject(null);
            if (!matches(saved.memberId ?? state.entities.find((e) => e.id === saved.entityId)?.memberId)) setFilter(null);
          }}
          onDelete={removeItem}
          onClose={close}
        />
      );
    const title =
      panel.kind === 'log'
        ? t('reminders.logBtn')
        : panel.kind === 'starter'
          ? t('reminders.seedStarterBtn')
          : panel.kind === 'assign'
            ? t('reminders.reassign')
            : panel.kind === 'defer'
              ? t('reminders.deferTitle')
              : t('reminders.review');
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
            {panel.kind === 'log' && (
              <ul className="rm-recent-list rm-log-full">
                {logs.map((l) => (
                  <li key={l.id} className="rm-log-row">
                    <ReminderIcon kind={l.entityKind} size={20} />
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
            {panel.kind === 'defer' && (
              <>
                <strong>
                  {panel.entity.name} · {panel.item.title}
                </strong>
                <span className="muted small">{t('reminders.deferHint')}</span>
                <div className="rm-card-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      const d = dayKey(addDays(today, 1));
                      deferReminderUntil(panel.item.id, d);
                      close();
                      setNotice({ message: t('reminders.deferredToast', { date: dateLabel(d) }) });
                    }}
                  >
                    {t('common.tomorrow')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      const d = nextWeekendYmd(today);
                      deferReminderUntil(panel.item.id, d);
                      close();
                      setNotice({ message: t('reminders.deferredToast', { date: dateLabel(d) }) });
                    }}
                  >
                    {t('reminders.deferWeekend')}
                  </button>
                </div>
                <label className="field">
                  {t('reminders.deferDateLabel')}
                  <input
                    type="date"
                    min={dayKey(addDays(today, 1))}
                    value={panel.until}
                    onChange={(e) => setPanel({ ...panel, until: e.target.value })}
                  />
                </label>
                <div className="rm-card-actions">
                  {panel.item.deferUntil && panel.item.deferUntil > day && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        deferReminderUntil(panel.item.id, undefined);
                        close();
                      }}
                    >
                      {t('reminders.deferClearBtn')}
                    </button>
                  )}
                  <button type="button" className="btn" onClick={close}>
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={!validReminderDate(panel.until) || panel.until <= day}
                    onClick={() => {
                      deferReminderUntil(panel.item.id, panel.until);
                      close();
                      setNotice({ message: t('reminders.deferredToast', { date: dateLabel(panel.until) }) });
                    }}
                  >
                    {t('reminders.deferBtn')}
                  </button>
                </div>
              </>
            )}
            {panel.kind === 'done' &&
              (() => {
                const { item, entity } = panel.row;
                const once = item.interval === 'once';
                if (panel.day !== day || !state.items.includes(item) || !state.entities.includes(entity))
                  return <p role="alert">{t('reminders.changed')}</p>;
                const valid = once || (validReminderDate(panel.next) && panel.next > day);
                return (
                  <>
                    <strong>
                      {entity.name} · {item.title}
                    </strong>
                    <span>{t('reminders.wasDue', { date: dateLabel(item.dueDate) })}</span>
                    {once ? (
                      <span>{t('reminders.ends')}</span>
                    ) : (
                      <label className="field">
                        {t('reminders.nextDueLabel')}
                        <input type="date" value={panel.next} onChange={(e) => setPanel({ ...panel, next: e.target.value })} />
                        <span className="small muted">{t('reminders.dateHint')}</span>
                        {!valid && <span role="alert">{t('reminders.future')}</span>}
                      </label>
                    )}
                    <div className="rm-card-actions">
                      <button className="btn" onClick={close}>
                        {t('common.cancel')}
                      </button>
                      <button className="btn primary" disabled={!valid} onClick={() => finish(panel)}>
                        {t('reminders.confirm')}
                      </button>
                    </div>
                  </>
                );
              })()}
          </div>
        </div>
      </Modal>
    );
  }
  function changeView(next: View) {
    setView(next);
    setObject(null);
    setExpanded(undefined);
  }
  const upcoming = urgent.filter((r) => r.days > 0);
  const now = urgent.filter((r) => r.days <= 0);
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
                onSelectOnly: (id) => {
                  setFilter(selected === id ? null : id);
                  setObject(null);
                  setExpanded(undefined);
                },
                onShowAll: () => {
                  setFilter(null);
                  setObject(null);
                  setExpanded(undefined);
                },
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
                  { id: 'upcoming', label: `${t('reminders.views.upcoming')} · ${urgent.length}` },
                  { id: 'entities', label: `${t('reminders.views.entities')} · ${entities.length}` },
                ]
              : undefined
          }
          value={view}
          onChange={changeView}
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
        <div className="rm-scroll" ref={scrollRef} key={`${view}:${selected}:${object}`}>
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
                    <button className="btn" onClick={() => changeView('entities')}>
                      {t('reminders.views.entities')}
                    </button>
                  )}
                </div>
              )}
              {view === 'upcoming' ? (
                <>
                  {activeObject && (
                    <div className="rm-active-filter">
                      {t('reminders.filteredByEntity', { name: activeObject.name })}
                      <button className="btn" onClick={() => setObject(null)}>
                        {t('common.close')}
                      </button>
                    </div>
                  )}
                  <div className="rm-split">
                    <div className="rm-main-col">
                      {!urgent.length && (
                        <div className="rm-calm-banner">{!visible.length ? t('reminders.noActiveItems') : t('reminders.allCalmTitle')}</div>
                      )}
                      {group(
                        t('reminders.overdue'),
                        now.filter((r) => r.days < 0),
                      )}
                      {group(
                        t('common.today'),
                        now.filter((r) => r.days === 0),
                      )}
                      {!now.length && group(t('reminders.lead'), upcoming)}
                      {!urgent.length && group(t('reminders.groups.later'), visible)}
                    </div>
                    <div className="rm-side-col">
                      {!!now.length && group(t('reminders.lead'), upcoming)}
                      {!!urgent.length &&
                        group(
                          t('reminders.groups.later'),
                          visible.filter((r) => r.urgency === 'ok'),
                        )}
                      {settings.costsEnabled && costs.count > 0 && (
                        <section className="rm-side-card">
                          <strong>{t('reminders.costsSummaryTitle')}</strong>
                          <span>
                            {euro(costs.monthlyCents)} {t('reminders.costPerMonth')} · {euro(costs.yearlyCents)}{' '}
                            {t('reminders.costPerYear')}
                          </span>
                        </section>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rm-entities-grid">
                  {entities.map((entity) => {
                    const list = personal.filter((r) => r.entity === entity);
                    return (
                      <section className="rm-ent-card" key={entity.id}>
                        <div className="rm-ent-card-head">
                          <span
                            className="rm-ent-badge"
                            style={{
                              color: 'var(--accent-ink, var(--accent))',
                              background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))',
                            }}
                          >
                            <ReminderIcon kind={entity.kind} size={24} />
                          </span>
                          <div className="rm-ent-head-text">
                            <h3>{entity.name}</h3>
                            <span className="small muted">
                              {entity.memberId ? memberById.get(entity.memberId)?.name : t('reminders.householdLabel')} ·{' '}
                              {t('reminders.itemCount', { n: list.length })}
                            </span>
                          </div>
                          <button
                            className="icon-btn"
                            aria-label={t('reminders.editEntityTitle')}
                            onClick={() => setPanel({ kind: 'entity', entity })}
                          >
                            ✎
                          </button>
                        </div>
                        {list.map(card)}
                        {!list.length && <span>{t('reminders.entityNoItems')}</span>}
                        <div className="rm-card-actions">
                          <button className="btn" onClick={() => setPanel({ kind: 'add', entity })}>
                            + {t('reminders.addItemBtn')}
                          </button>
                          {!!list.length && (
                            <button
                              className="btn"
                              onClick={() => {
                                setView('upcoming');
                                setObject(entity.id);
                                setExpanded(list[0].item.id);
                              }}
                            >
                              {t('reminders.views.upcoming')}
                            </button>
                          )}
                        </div>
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
              )}
            </>
          )}
        </div>
        {dialog()}
      </div>
    </>
  );
}
