import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { locale, t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt, startOfDay } from '../lib/dates';
import {
  addCalendarMonths,
  daysUntilDue,
  formatReminderCountdown,
  parseYmd,
  reminderUrgency,
  seedRemindersStarter,
  summarizeReminderCosts,
  useReminders,
  type ReminderEntity,
  type ReminderItem,
} from '../lib/reminders';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';
import { ReminderEntityEditor, ReminderItemEditor } from './ReminderEditor';
import { ReminderIcon } from './ReminderIcon';
import { ReminderWizard } from './ReminderWizard';
import './reminders.css';

type ReminderView = 'upcoming' | 'entities';

interface ToastState {
  message: string;
  undoLogId?: string;
}

function formatEur(cents: number): string {
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);
}

export function RemindersModule() {
  const lang = useLanguage();
  const today = useToday();
  const { members, memberById, deviceMemberId } = useStore();
  const miniApps = useMiniApps();
  const { state, settings, upsertEntity, removeEntity, upsertItem, createEntityWithReminders, removeItem, completeItem, undoLog } =
    useReminders();

  const scopedMembers = useMemo(() => {
    const allowed = miniApps.builtInMembers?.reminders;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.reminders]);

  const memberIds = useMemo(() => scopedMembers.map((m) => m.id), [scopedMembers]);
  const entityById = useMemo(() => new Map(state.entities.map((e) => [e.id, e])), [state.entities]);

  const effectiveMemberOf = (item: ReminderItem) => item.memberId ?? entityById.get(item.entityId)?.memberId;

  const hasDeviceMemberItems = useMemo(
    () =>
      Boolean(
        deviceMemberId &&
        memberIds.includes(deviceMemberId) &&
        state.items.some((i) => i.active && (i.memberId === deviceMemberId || entityById.get(i.entityId)?.memberId === deviceMemberId)),
      ),
    [deviceMemberId, memberIds, state.items, entityById],
  );

  const [view, setView] = useState<ReminderView>('upcoming');
  const [filterMemberId, setFilterMemberId] = useState<string>(() => (hasDeviceMemberItems && deviceMemberId ? deviceMemberId : 'all'));
  const [filterEntityId, setFilterEntityId] = useState<string | null>(null);
  const effectiveMemberFilter = filterMemberId === 'all' || memberIds.includes(filterMemberId) ? filterMemberId : 'all';
  const effectiveEntityFilter = filterEntityId && entityById.has(filterEntityId) ? filterEntityId : null;

  const [showWizard, setShowWizard] = useState(false);
  const [editingItem, setEditingItem] = useState<{
    item: Omit<ReminderItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
    isNew: boolean;
  } | null>(null);
  const [editingEntity, setEditingEntity] = useState<ReminderEntity | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, undoLogId?: string) => {
    setToast({ message, undoLogId });
    window.setTimeout(() => setToast((cur) => (cur?.message === message ? null : cur)), 4500);
  };

  const activeItems = useMemo(
    () =>
      state.items
        .filter((item) => item.active && entityById.has(item.entityId))
        .map((item) => {
          const entity = entityById.get(item.entityId)!;
          const days = daysUntilDue(item.dueDate, today);
          const urgency = reminderUrgency(item, today);
          const ownerId = item.memberId ?? entity.memberId;
          return { item, entity, days, urgency, ownerId };
        })
        .sort((a, b) => a.days - b.days || a.item.title.localeCompare(b.item.title)),
    [state.items, entityById, today],
  );

  const filteredItems = useMemo(() => {
    return activeItems.filter(({ item, ownerId }) => {
      if (effectiveEntityFilter && item.entityId !== effectiveEntityFilter) return false;
      if (effectiveMemberFilter !== 'all') return !ownerId || ownerId === effectiveMemberFilter;
      return true;
    });
  }, [activeItems, effectiveEntityFilter, effectiveMemberFilter]);

  const grouped = useMemo(() => {
    const attention: typeof filteredItems = [];
    const soon: typeof filteredItems = [];
    const later: typeof filteredItems = [];
    for (const row of filteredItems) {
      if (row.urgency !== 'ok') attention.push(row);
      else if (row.days <= 183) soon.push(row);
      else later.push(row);
    }
    return { attention, soon, later };
  }, [filteredItems]);

  const attentionCount = useMemo(() => activeItems.filter((x) => x.urgency !== 'ok').length, [activeItems]);
  const costs = useMemo(() => summarizeReminderCosts(state.items), [state.items]);

  const openNewItemForEntity = (entity: ReminderEntity) => {
    setEditingItem({
      isNew: true,
      item: {
        entityId: entity.id,
        title: '',
        dueDate: dayKey(addCalendarMonths(startOfDay(today), 6)),
        interval: '1y',
        leadDays: 30,
        memberId: entity.memberId,
        active: true,
      },
    });
  };

  const handleComplete = (item: ReminderItem, entity: ReminderEntity) => {
    const log = completeItem(item.id, today);
    if (!log) return;
    playSound('todoDone');
    haptic('match');
    showToast(t('reminders.completedToast', { entity: entity.name, title: item.title }), log.id);
  };

  const renderItemCard = (row: (typeof activeItems)[number], compact = false) => {
    const { item, entity, days, urgency, ownerId } = row;
    const owner = ownerId ? memberById.get(ownerId) : undefined;
    const duePretty = fmt(parseYmd(item.dueDate), { day: 'numeric', month: 'short', year: 'numeric' });
    return (
      <article
        key={item.id}
        className={`rm-card ${compact ? 'compact' : ''} urg-${urgency}`}
        style={{ '--ent-c': entity.color } as CSSProperties}
      >
        <span className="rm-card-bar" aria-hidden />
        <div className="rm-card-top">
          <button
            type="button"
            className="rm-card-ico"
            style={{ background: `color-mix(in srgb, ${entity.color} 15%, var(--surface-2))`, color: entity.color }}
            aria-label={t('common.edit')}
            onClick={() => setEditingItem({ item, isNew: false })}
          >
            <ReminderIcon kind={entity.kind} size={22} />
          </button>
          <div className="rm-card-main">
            <span className="rm-card-entity muted small">{entity.name}</span>
            <button type="button" className="rm-card-title" onClick={() => setEditingItem({ item, isNew: false })}>
              {item.title}
            </button>
            <div className="rm-card-meta">
              <span className={`rm-pill urg-${urgency}`}>{formatReminderCountdown(days)}</span>
              <span className="muted small">{duePretty}</span>
              <span className="muted small">· {t(`reminders.intervals.${item.interval}`)}</span>
              {item.provider && <span className="rm-tag">{item.provider}</span>}
              {settings.costsEnabled && item.costCents && (
                <span className="rm-tag">
                  {formatEur(item.costCents)}/{item.costCycle === 'monthly' ? t('reminders.perMonthShort') : t('reminders.perYearShort')}
                </span>
              )}
            </div>
          </div>
          {owner && (
            <div className="rm-card-avatar" title={owner.name}>
              <Avatar member={owner} size={26} ring={false} />
            </div>
          )}
        </div>

        {item.notes && !compact && <p className="rm-card-note muted small">{item.notes}</p>}

        <div className="rm-card-actions">
          <button
            type="button"
            className={`btn ${urgency !== 'ok' ? 'primary' : ''} rm-done-btn`}
            onClick={() => handleComplete(item, entity)}
          >
            ✓ {t('reminders.doneBtn')}
          </button>
          <button
            type="button"
            className="btn rm-edit-btn"
            onClick={() => {
              haptic('tap');
              setEditingItem({ item, isNew: false });
            }}
          >
            {t('common.edit')}
          </button>
        </div>
      </article>
    );
  };

  const recentLogs = state.logs.slice(0, 5);
  const nextUpcoming = filteredItems[0];

  return (
    <div className="rm-mod">
      <div className="rm-toolbar">
        {state.entities.length > 0 && (
          <div className="segmented" role="tablist" aria-label={t('titles.reminders')}>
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
              {t('reminders.views.upcoming')}
              {attentionCount > 0 ? ` · ${attentionCount}` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'entities'}
              className={view === 'entities' ? 'active' : ''}
              onClick={() => {
                haptic('tap');
                setView('entities');
              }}
            >
              {t('reminders.views.entities')} · {state.entities.length}
            </button>
          </div>
        )}

        <div style={{ flex: 1 }} />

        <div className="rm-toolbar-actions">
          {state.logs.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setShowLogModal(true);
              }}
            >
              📜 {t('reminders.logBtn')}
            </button>
          )}
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setShowWizard(true);
            }}
          >
            {t('reminders.addBtn')}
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

      <div className="rm-scroll">
        {state.entities.length === 0 ? (
          <div className="rm-empty">
            <div className="rm-empty-orb" aria-hidden>
              🔔
            </div>
            <h3>{t('reminders.emptyTitle')}</h3>
            <p className="muted">{t('reminders.emptyHint')}</p>
            <div className="rm-empty-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  haptic('tap');
                  setShowWizard(true);
                }}
              >
                {t('reminders.setupFirstBtn')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  seedRemindersStarter(memberIds, lang, today);
                  playSound('eventSaved');
                  haptic('match');
                }}
              >
                ✨ {t('reminders.seedStarterBtn')}
              </button>
            </div>
          </div>
        ) : view === 'upcoming' ? (
          <div className="rm-split">
            <div className="rm-main-col">
              {scopedMembers.length > 0 && (
                <div className="rm-member-bar" role="group" aria-label={t('reminders.filterMemberLabel')}>
                  <button
                    type="button"
                    className={`chip ${effectiveMemberFilter === 'all' ? 'on' : 'off'}`}
                    aria-pressed={effectiveMemberFilter === 'all'}
                    onClick={() => {
                      haptic('tap');
                      setFilterMemberId('all');
                    }}
                  >
                    {t('common.all')}
                  </button>
                  {scopedMembers.map((m) => {
                    const on = effectiveMemberFilter === m.id;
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

              {effectiveEntityFilter && (
                <div className="rm-active-filter">
                  <span className="muted small">
                    {t('reminders.filteredByEntity', { name: entityById.get(effectiveEntityFilter)?.name ?? '' })}
                  </span>
                  <button type="button" className="btn small" onClick={() => setFilterEntityId(null)}>
                    {t('common.all')} ✕
                  </button>
                </div>
              )}

              {grouped.attention.length > 0 ? (
                <section className="rm-group">
                  <div className="rm-group-head">
                    <h3>{t('reminders.groups.attention')}</h3>
                    <span className="rm-group-count warn">{grouped.attention.length}</span>
                  </div>
                  <div className="rm-card-grid">{grouped.attention.map((row) => renderItemCard(row))}</div>
                </section>
              ) : (
                <section className="rm-calm-banner">
                  <span className="rm-calm-check" aria-hidden>
                    ✓
                  </span>
                  <div>
                    <strong>{t('reminders.allCalmTitle')}</strong>
                    <span className="muted small">
                      {nextUpcoming
                        ? t('reminders.nextCalmHint', {
                            entity: nextUpcoming.entity.name,
                            title: nextUpcoming.item.title,
                            when: formatReminderCountdown(nextUpcoming.days),
                          })
                        : t('reminders.noActiveItems')}
                    </span>
                  </div>
                </section>
              )}

              {grouped.soon.length > 0 && (
                <section className="rm-group">
                  <div className="rm-group-head">
                    <h3>{t('reminders.groups.soon')}</h3>
                    <span className="rm-group-count">{grouped.soon.length}</span>
                  </div>
                  <div className="rm-card-grid">{grouped.soon.map((row) => renderItemCard(row))}</div>
                </section>
              )}

              {grouped.later.length > 0 && (
                <section className="rm-group">
                  <div className="rm-group-head">
                    <h3>{t('reminders.groups.later')}</h3>
                    <span className="rm-group-count">{grouped.later.length}</span>
                  </div>
                  <div className="rm-card-grid">{grouped.later.map((row) => renderItemCard(row, true))}</div>
                </section>
              )}
            </div>

            <aside className="rm-side-col">
              <section className="rm-side-card">
                <div className="rm-side-head">
                  <h4>{t('reminders.views.entities')}</h4>
                  <button type="button" className="link small" onClick={() => setView('entities')}>
                    {t('common.edit')}
                  </button>
                </div>
                <div className="rm-entity-list">
                  {state.entities.map((ent) => {
                    const entItems = activeItems.filter((x) => x.item.entityId === ent.id);
                    const entUrgent = entItems.filter((x) => x.urgency !== 'ok').length;
                    const active = effectiveEntityFilter === ent.id;
                    return (
                      <button
                        key={ent.id}
                        type="button"
                        className={`rm-entity-row ${active ? 'active' : ''}`}
                        onClick={() => {
                          haptic('tap');
                          setFilterEntityId(active ? null : ent.id);
                        }}
                      >
                        <span
                          className="rm-entity-row-ico"
                          style={{ background: `color-mix(in srgb, ${ent.color} 15%, var(--surface-2))`, color: ent.color }}
                        >
                          <ReminderIcon kind={ent.kind} size={18} />
                        </span>
                        <div className="rm-entity-row-meta">
                          <strong>{ent.name}</strong>
                          <span className="muted small">{t('reminders.itemCount', { n: entItems.length })}</span>
                        </div>
                        {entUrgent > 0 && <span className="rm-entity-badge warn">{entUrgent}</span>}
                      </button>
                    );
                  })}
                </div>
              </section>

              {settings.costsEnabled && costs.count > 0 && (
                <section className="rm-side-card">
                  <div className="rm-side-head">
                    <h4>💶 {t('reminders.costsSummaryTitle')}</h4>
                  </div>
                  <div className="rm-cost-stats">
                    <div>
                      <strong className="rm-cost-big">{formatEur(costs.monthlyCents)}</strong>
                      <span className="muted small">{t('reminders.costPerMonth')}</span>
                    </div>
                    <div>
                      <strong className="rm-cost-big">{formatEur(costs.yearlyCents)}</strong>
                      <span className="muted small">{t('reminders.costPerYear')}</span>
                    </div>
                  </div>
                </section>
              )}

              {recentLogs.length > 0 && (
                <section className="rm-side-card">
                  <div className="rm-side-head">
                    <h4>{t('reminders.recentTitle')}</h4>
                    {state.logs.length > 5 && (
                      <button type="button" className="link small" onClick={() => setShowLogModal(true)}>
                        {t('common.all')}
                      </button>
                    )}
                  </div>
                  <ul className="rm-recent-list">
                    {recentLogs.map((entry) => (
                      <li key={entry.id} className="rm-recent-item">
                        <span className="rm-recent-ico" style={{ color: entry.color }}>
                          <ReminderIcon kind={entry.entityKind} size={18} />
                        </span>
                        <div className="rm-recent-text">
                          <strong>{entry.title}</strong>
                          <span className="muted small">
                            {entry.entityName ? `${entry.entityName} · ` : ''}
                            {fmt(parseYmd(entry.date), { day: 'numeric', month: 'short', year: 'numeric' })}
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
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        ) : (
          <div className="rm-entities-grid">
            {state.entities.map((ent) => {
              const entItems = activeItems.filter((x) => x.item.entityId === ent.id);
              const owner = ent.memberId ? memberById.get(ent.memberId) : undefined;
              return (
                <section key={ent.id} className="rm-ent-card" style={{ '--ent-c': ent.color } as CSSProperties}>
                  <div className="rm-ent-card-head">
                    <span
                      className="rm-ent-badge"
                      style={{ background: `color-mix(in srgb, ${ent.color} 16%, var(--surface-2))`, color: ent.color }}
                    >
                      <ReminderIcon kind={ent.kind} size={24} />
                    </span>
                    <div className="rm-ent-head-text">
                      <h3>{ent.name}</h3>
                      <span className="muted small">
                        {t(`reminders.kinds.${ent.kind}`)}
                        {owner ? ` · ${owner.name}` : ''}
                      </span>
                    </div>
                    {owner && <Avatar member={owner} size={26} ring={false} />}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('common.edit')}
                      onClick={() => {
                        haptic('tap');
                        setEditingEntity(ent);
                      }}
                    >
                      ✎
                    </button>
                  </div>

                  {entItems.length === 0 ? (
                    <p className="muted small rm-ent-empty">{t('reminders.entityNoItems')}</p>
                  ) : (
                    <ul className="rm-ent-items">
                      {entItems.map(({ item, days, urgency }) => {
                        const itemOwner = effectiveMemberOf(item);
                        const m = itemOwner && itemOwner !== ent.memberId ? memberById.get(itemOwner) : undefined;
                        return (
                          <li key={item.id} className="rm-ent-item-row">
                            <button type="button" className="rm-ent-item-main" onClick={() => setEditingItem({ item, isNew: false })}>
                              <span className="rm-ent-item-title">{item.title}</span>
                              <span className="muted small">
                                {fmt(parseYmd(item.dueDate), { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                                {t(`reminders.intervals.${item.interval}`)}
                              </span>
                            </button>
                            {m && <Avatar member={m} size={20} ring={false} />}
                            <span className={`rm-pill urg-${urgency}`}>{formatReminderCountdown(days)}</span>
                            <button
                              type="button"
                              className="btn small"
                              title={t('reminders.doneBtn')}
                              aria-label={t('reminders.doneBtn')}
                              onClick={() => handleComplete(item, ent)}
                            >
                              ✓
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="rm-ent-card-foot">
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        haptic('tap');
                        openNewItemForEntity(ent);
                      }}
                    >
                      + {t('reminders.addItemBtn')}
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {showWizard && (
        <ReminderWizard
          existingEntities={state.entities}
          members={scopedMembers}
          today={today}
          onAttachToExisting={(ent) => {
            setShowWizard(false);
            openNewItemForEntity(ent);
          }}
          onCreate={(entDraft, itemDrafts) => {
            createEntityWithReminders(entDraft, itemDrafts);
            showToast(t('reminders.entityCreatedToast', { name: entDraft.name, n: itemDrafts.length }));
          }}
          onClose={() => setShowWizard(false)}
        />
      )}

      {editingItem && (
        <ReminderItemEditor
          initial={editingItem.item}
          isNew={editingItem.isNew}
          entities={state.entities}
          members={scopedMembers}
          costsEnabled={settings.costsEnabled}
          onSave={upsertItem}
          onDelete={removeItem}
          onClose={() => setEditingItem(null)}
        />
      )}

      {editingEntity && (
        <ReminderEntityEditor
          entity={editingEntity}
          members={scopedMembers}
          itemCount={state.items.filter((i) => i.entityId === editingEntity.id && i.active).length}
          onSave={upsertEntity}
          onDelete={removeEntity}
          onClose={() => setEditingEntity(null)}
        />
      )}

      {showLogModal && (
        <Modal onClose={() => setShowLogModal(false)} label={t('reminders.logBtn')}>
          <div className="modal rm-dialog-wide">
            <div className="rm-dialog-head">
              <h2>📜 {t('reminders.logBtn')}</h2>
              <button type="button" className="icon-btn" onClick={() => setShowLogModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="rm-dialog-body">
              {state.logs.length === 0 ? (
                <p className="muted rm-dialog-empty">{t('reminders.logEmpty')}</p>
              ) : (
                <ul className="rm-recent-list rm-log-full">
                  {state.logs.slice(0, 50).map((entry) => {
                    const who = entry.memberId ? memberById.get(entry.memberId) : undefined;
                    return (
                      <li key={entry.id} className="rm-log-row">
                        <span
                          className="rm-log-ico"
                          style={{ background: `color-mix(in srgb, ${entry.color} 15%, var(--surface))`, color: entry.color }}
                        >
                          <ReminderIcon kind={entry.entityKind} size={18} />
                        </span>
                        <div className="rm-recent-text">
                          <strong>{entry.title}</strong>
                          <span className="muted small">
                            {entry.entityName ? `${entry.entityName} · ` : ''}
                            {fmt(parseYmd(entry.date), { day: 'numeric', month: 'short', year: 'numeric' })}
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
