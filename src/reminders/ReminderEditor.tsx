import { useState } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import {
  REMINDER_INTERVALS,
  validReminderDate,
  REMINDER_LEAD_OPTIONS,
  type ReminderCostCycle,
  type ReminderEntity,
  type ReminderInterval,
  type ReminderItem,
} from '../lib/reminders';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { ReminderIcon } from './ReminderIcon';

const SWATCHES = ['#2563eb', '#0d9488', '#059669', '#d97706', '#e11d48', '#7c3aed', '#0284c7', '#4f46e5', '#ea580c', '#475569'];

export function ReminderItemEditor({
  initial,
  isNew,
  entities,
  members,
  costsEnabled,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Omit<ReminderItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number };
  isNew: boolean;
  entities: readonly ReminderEntity[];
  members: readonly Member[];
  costsEnabled: boolean;
  onSave: (item: Omit<ReminderItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}) {
  const [entityId, setEntityId] = useState(initial.entityId);
  const [title, setTitle] = useState(initial.title);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [interval, setInterval] = useState<ReminderInterval>(initial.interval);
  const [leadDays, setLeadDays] = useState<number>(initial.leadDays);
  const [memberId, setMemberId] = useState<string>(initial.memberId ?? '');
  const [provider, setProvider] = useState(initial.provider ?? '');
  const [costText, setCostText] = useState(initial.costCents ? (initial.costCents / 100).toFixed(2).replace('.', ',') : '');
  const [costCycle, setCostCycle] = useState<ReminderCostCycle>(initial.costCycle ?? 'yearly');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [showMore, setShowMore] = useState(Boolean(initial.provider || initial.notes || (costsEnabled && initial.costCents)));
  const [confirmDel, setConfirmDel] = useState(false);

  const entity = entities.find((e) => e.id === entityId);
  const inherited = members.find((m) => m.id === entity?.memberId);

  const parseCostCents = (): number | undefined => {
    if (!costsEnabled) return initial.costCents;
    const norm = costText.trim().replace(',', '.');
    if (!norm) return undefined;
    const val = Number(norm);
    const cents = Math.round(val * 100);
    return /^\d+(?:\.\d{1,2})?$/.test(norm) && Number.isSafeInteger(cents) && cents > 0 ? cents : undefined;
  };
  const costCents = parseCostCents();
  const invalidCost = costsEnabled && !!costText.trim() && !costCents;
  const valid =
    !!entity && !!title.trim() && validReminderDate(dueDate) && !invalidCost && (!memberId || members.some((m) => m.id === memberId));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    onSave({
      ...initial,
      entityId,
      title: title.trim(),
      dueDate,
      interval,
      leadDays,
      memberId: memberId || undefined,
      provider: provider.trim() || undefined,
      costCents,
      costCycle: costCents ? costCycle : undefined,
      notes: notes.trim() || undefined,
      active: true,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <>
      {!confirmDel && (
        <Modal onClose={onClose} label={isNew ? t('reminders.newItemTitle') : t('reminders.editItemTitle')}>
          <form className="modal event-editor rm-editor" onSubmit={submit}>
            <div className="event-editor-head">
              <h2 className="rm-editor-title">
                {entity && (
                  <span
                    className="rm-editor-ico"
                    style={{ background: `color-mix(in srgb, ${entity.color} 16%, var(--surface-2))`, color: entity.color }}
                  >
                    <ReminderIcon kind={entity.kind} size={20} />
                  </span>
                )}
                {isNew ? t('reminders.newItemTitle') : t('reminders.editItemTitle')}
              </h2>
              <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
                ✕
              </button>
            </div>

            <div className="event-editor-body">
              <label className="field">
                <span>{t('reminders.itemTitleLabel')}</span>
                <input
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('reminders.itemTitlePlaceholder')}
                />
              </label>
              <label className="field">
                <span>{t('reminders.nextDueLabel')}</span>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </label>
              {entities.length > 1 && (
                <div className="field">
                  <span>{t('reminders.entityLabel')}</span>
                  <div className="chip-row">
                    {entities.map((ent) => {
                      const on = ent.id === entityId;
                      return (
                        <button
                          key={ent.id}
                          type="button"
                          className={`chip ${on ? 'on tinted' : 'off'}`}
                          aria-pressed={on}
                          onClick={() => setEntityId(ent.id)}
                        >
                          <span className="rm-chip-ico" style={{ color: ent.color }}>
                            <ReminderIcon kind={ent.kind} size={16} />
                          </span>
                          {ent.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="field">
                <span>{t('reminders.intervalLabel')}</span>
                <div className="chip-row">
                  {REMINDER_INTERVALS.map((iv) => (
                    <button
                      key={iv}
                      type="button"
                      className={`chip ${interval === iv ? 'on tinted' : 'off'}`}
                      aria-pressed={interval === iv}
                      onClick={() => setInterval(iv)}
                    >
                      {t(`reminders.intervals.${iv}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span>{t('reminders.leadLabel')}</span>
                <OptionGroup
                  label={t('reminders.leadLabel')}
                  value={leadDays}
                  onChange={setLeadDays}
                  options={REMINDER_LEAD_OPTIONS.map((d) => ({ value: d, label: t(`reminders.leads.d${d}`) }))}
                />
              </div>

              {members.length > 0 && (
                <div className="field">
                  <span>{t('reminders.memberLabel')}</span>
                  <PersonPicker
                    mode="single"
                    label={t('reminders.memberLabel')}
                    members={members}
                    value={memberId || null}
                    onChange={(id) => setMemberId(id ?? '')}
                    allOption={{ label: inherited ? t('reminders.inherit', { name: inherited.name }) : t('reminders.householdLabel') }}
                  />
                </div>
              )}

              <button type="button" className="btn rm-more-toggle" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
                {showMore ? t('reminders.hideDetails') : t('reminders.showDetails')}
              </button>

              {invalidCost && <span role="alert">{t('reminders.invalidCost')}</span>}
              {showMore && (
                <div className="rm-details-box">
                  <label className="field">
                    <span>{t('reminders.providerLabel')}</span>
                    <input
                      type="text"
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      placeholder={t('reminders.providerPlaceholder')}
                    />
                  </label>

                  {costsEnabled && (
                    <div className="rm-cost-row">
                      <label className="field">
                        <span>{t('reminders.costLabel')}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={costText}
                          aria-invalid={invalidCost}
                          onChange={(e) => setCostText(e.target.value)}
                          placeholder="0,00"
                        />
                      </label>
                      <div className="field">
                        <span>{t('reminders.costCycleLabel')}</span>
                        <OptionGroup<'monthly' | 'yearly'>
                          label={t('reminders.costCycleLabel')}
                          value={costCycle}
                          onChange={setCostCycle}
                          options={(['monthly', 'yearly'] as const).map((c) => ({ value: c, label: t(`reminders.costCycles.${c}`) }))}
                        />
                      </div>
                    </div>
                  )}

                  <label className="field">
                    <span>{t('reminders.notesLabel')}</span>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t('reminders.notesPlaceholder')}
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="event-editor-foot">
              {!isNew && initial.id && onDelete && (
                <button type="button" className="btn danger" onClick={() => setConfirmDel(true)}>
                  {t('common.delete')}
                </button>
              )}
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={onClose}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn primary" disabled={!valid}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmDel && initial.id && onDelete && (
        <ConfirmDialog
          title={t('reminders.deleteItemTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            onDelete(initial.id!);
            playSound('shopPop');
            setConfirmDel(false);
            onClose();
          }}
          onClose={() => setConfirmDel(false)}
        >
          <p>{t('reminders.deleteItemConfirm', { title: title || initial.title })}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function ReminderEntityEditor({
  entity,
  members,
  itemCount,
  onSave,
  onDelete,
  onClose,
}: {
  entity: ReminderEntity;
  members: readonly Member[];
  itemCount: number;
  onSave: (entity: ReminderEntity) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(entity.name);
  const [color, setColor] = useState(entity.color);
  const [memberId, setMemberId] = useState(entity.memberId ?? '');
  const [confirmDel, setConfirmDel] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ ...entity, name: name.trim(), color, memberId: memberId || undefined });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <>
      {!confirmDel && (
        <Modal onClose={onClose} label={t('reminders.editEntityTitle')}>
          <form className="modal event-editor rm-editor" onSubmit={submit}>
            <div className="event-editor-head">
              <h2 className="rm-editor-title">
                <span className="rm-editor-ico" style={{ background: `color-mix(in srgb, ${color} 16%, var(--surface-2))`, color }}>
                  <ReminderIcon kind={entity.kind} size={20} />
                </span>
                {t('reminders.editEntityTitle')}
              </h2>
              <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <label className="field">
                <span>{t('reminders.entityNameLabel')}</span>
                <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <div className="field">
                <span>{t('reminders.colorLabel')}</span>
                <div className="rm-swatches">
                  {SWATCHES.map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      className={`rm-swatch ${color === sw ? 'on' : ''}`}
                      style={{ background: sw }}
                      aria-label={sw}
                      aria-pressed={color === sw}
                      onClick={() => setColor(sw)}
                    />
                  ))}
                </div>
              </div>
              {members.length > 0 && (
                <div className="field">
                  <span>{t('reminders.entityMemberLabel')}</span>
                  <PersonPicker
                    mode="single"
                    label={t('reminders.entityMemberLabel')}
                    members={members}
                    value={memberId || null}
                    onChange={(id) => setMemberId(id ?? '')}
                    allOption={{ label: t('reminders.householdLabel') }}
                  />
                </div>
              )}
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn danger" onClick={() => setConfirmDel(true)}>
                {t('common.delete')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={onClose}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn primary" disabled={!name.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmDel && (
        <ConfirmDialog
          title={t('reminders.deleteEntityTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            onDelete(entity.id);
            playSound('shopPop');
            setConfirmDel(false);
            onClose();
          }}
          onClose={() => setConfirmDel(false)}
        >
          <p>{t('reminders.deleteEntityConfirm', { name: entity.name, n: itemCount })}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
