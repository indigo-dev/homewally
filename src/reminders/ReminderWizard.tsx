import { useState } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { Modal } from '../components/Modal';
import { t, useLanguage } from '../i18n';
import {
  ENTITY_PRESETS,
  REMINDER_INTERVALS,
  REMINDER_KIND_COLORS,
  REMINDER_LEAD_OPTIONS,
  REMINDER_NOTICES,
  WIZARD_REMINDER_KINDS,
  addCalendarMonths,
  defaultReminderTask,
  isContractKind,
  noticeDeadline,
  suggestPresetDueDate,
  validReminderDate,
  type ReminderEntity,
  type ReminderEntityKind,
  type ReminderInterval,
  type ReminderItem,
  type ReminderNotice,
  type ReminderTask,
} from '../lib/reminders';
import { dayKey, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { ReminderIcon } from './ReminderIcon';
import { dateLabel } from './wording';

interface DraftRow {
  key: string;
  checked: boolean;
  title: string;
  dueDate: string;
  interval: ReminderInterval;
  leadDays: number;
  task?: ReminderTask;
  /** contracts: `dueDate` is the end of the term, the deadline lies this much earlier */
  notice?: ReminderNotice;
}

export function ReminderWizard({
  existingEntities,
  members,
  today,
  onAttachToExisting,
  onCreate,
  onClose,
}: {
  existingEntities: readonly ReminderEntity[];
  members: readonly Member[];
  today: Date;
  onAttachToExisting: (entity: ReminderEntity) => void;
  onCreate: (entity: Omit<ReminderEntity, 'id' | 'createdAt'>, items: Array<Omit<ReminderItem, 'id' | 'entityId' | 'createdAt'>>) => void;
  onClose: () => void;
}) {
  const lang = useLanguage();
  const isDe = lang === 'de';
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [kind, setKind] = useState<ReminderEntityKind>('car');
  const [name, setName] = useState('');
  const [memberId, setMemberId] = useState<string>('');
  /** Many insurances ask for three months, most other contracts for one. The date can be changed right here. */
  const noticeFor = (k: ReminderEntityKind): ReminderNotice | undefined =>
    isContractKind(k) ? (k === 'insurance' ? '3m' : '1m') : undefined;
  const [rows, setRows] = useState<DraftRow[]>([]);

  const buildRows = (nextKind: ReminderEntityKind): DraftRow[] => {
    const presets = ENTITY_PRESETS[nextKind];
    if (presets.length === 0) {
      return [
        {
          key: 'custom-0',
          checked: true,
          title: '',
          dueDate: dayKey(addCalendarMonths(startOfDay(today), 6)),
          interval: '1y',
          leadDays: 30,
          task: defaultReminderTask(nextKind),
        },
      ];
    }
    return presets.map((p) => ({
      key: p.id,
      checked: Boolean(p.selectedByDefault),
      title: isDe ? p.de : p.en,
      dueDate: suggestPresetDueDate(p, today),
      interval: p.interval,
      leadDays: p.leadDays,
      task: p.task,
      notice: noticeFor(nextKind),
    }));
  };

  const pickKind = (nextKind: ReminderEntityKind) => {
    haptic('tap');
    if (nextKind === kind && rows.length) {
      setStep(2);
      return;
    }
    setKind(nextKind);
    setName(nextKind === 'custom' ? '' : t(`reminders.kinds.${nextKind}`));
    setRows(buildRows(nextKind));
    setStep(2);
  };

  const addExtraRow = () => {
    haptic('tap');
    setRows((cur) => [
      ...cur,
      {
        key: `extra-${cur.length}-${Date.now()}`,
        checked: true,
        title: '',
        dueDate: dayKey(addCalendarMonths(startOfDay(today), 12)),
        interval: '1y',
        leadDays: 30,
        task: defaultReminderTask(kind),
        notice: noticeFor(kind),
      },
    ]);
  };

  const updateRow = (key: string, patch: Partial<DraftRow>) => {
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const checkedItems = rows.filter((r) => r.checked);
  const validRow = (r: DraftRow) => !!r.title.trim() && validReminderDate(r.dueDate);
  const canSubmit =
    step === 3 &&
    name.trim().length > 0 &&
    checkedItems.length > 0 &&
    checkedItems.every(validRow) &&
    (!memberId || members.some((m) => m.id === memberId));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onCreate(
      { kind, name: name.trim(), color: REMINDER_KIND_COLORS[kind], memberId: memberId || undefined },
      checkedItems.map((r) => ({
        title: r.title.trim(),
        dueDate: r.notice ? noticeDeadline(r.dueDate, r.notice) : r.dueDate,
        ...(r.notice ? { termEnd: r.dueDate, notice: r.notice } : {}),
        task: r.task,
        interval: r.interval,
        leadDays: r.leadDays,
        active: true,
      })),
    );
    playSound('eventSaved');
    haptic('match');
    onClose();
  };

  return (
    <Modal onClose={onClose} label={t('reminders.wizardTitle')}>
      <form className="modal event-editor rm-wizard" onSubmit={submit}>
        <div className="event-editor-head">
          <div className="rm-wiz-head">
            <h2>{t('reminders.wizardTitle')}</h2>
            <span className="rm-wiz-step muted small">{t('reminders.wizardStep', { n: step, total: 3 })}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          {step === 1 && (
            <>
              {existingEntities.length > 0 && (
                <div className="field">
                  <span>{t('reminders.attachExistingLabel')}</span>
                  <div className="chip-row">
                    {existingEntities.map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        className="chip"
                        onClick={() => {
                          haptic('tap');
                          onAttachToExisting(ent);
                        }}
                      >
                        <span className="rm-chip-ico" style={{ color: 'var(--accent-ink, var(--accent))' }}>
                          <ReminderIcon kind={ent.kind} size={16} />
                        </span>
                        {ent.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="field">
                <span>{t('reminders.pickEntityLabel')}</span>
                <div className="rm-kind-grid">
                  {WIZARD_REMINDER_KINDS.map((k) => {
                    const count = ENTITY_PRESETS[k].length;
                    return (
                      <button key={k} type="button" className="rm-kind-tile" onClick={() => pickKind(k)}>
                        <span className="rm-kind-ico">
                          <ReminderIcon kind={k} size={24} />
                        </span>
                        <strong>{t(`reminders.kinds.${k}`)}</strong>
                        <span className="muted small">
                          {count > 0 ? t('reminders.presetCount', { n: count }) : t('reminders.customHint')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="rm-wiz-entity-preview">
                <span
                  className="rm-ent-badge"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 12%, var(--surface-2))',
                    color: 'var(--accent-ink, var(--accent))',
                  }}
                >
                  <ReminderIcon kind={kind} size={26} />
                </span>
                <div>
                  <strong>{name.trim() || t(`reminders.kinds.${kind}`)}</strong>
                  <span className="muted small">{t('reminders.step2Hint')}</span>
                </div>
              </div>

              <label className="field">
                <span>{t('reminders.entityNameLabel')}</span>
                <input
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('reminders.entityNamePlaceholder')}
                />
              </label>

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
            </>
          )}

          {step === 3 && (
            <div className="rm-preset-list">
              <p className="muted small" style={{ margin: 0 }}>
                {t('reminders.step3Hint', { name: name.trim() })}
              </p>
              {rows.map((r) => (
                <div key={r.key} className={`rm-preset-row ${r.checked ? 'on' : ''}`}>
                  <div className="rm-preset-check">
                    <label>
                      <input
                        type="checkbox"
                        aria-label={r.title || t('reminders.itemTitleLabel')}
                        checked={r.checked}
                        onChange={(e) => {
                          haptic('tap');
                          updateRow(r.key, { checked: e.target.checked });
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      className="rm-preset-title"
                      aria-label={t('reminders.itemTitleLabel')}
                      value={r.title}
                      placeholder={t('reminders.itemTitlePlaceholder')}
                      onChange={(e) => updateRow(r.key, { title: e.target.value, checked: true })}
                    />
                  </div>
                  {r.checked && !validRow(r) && <span role="alert">{t('reminders.incomplete')}</span>}

                  {r.checked && (
                    <div className="rm-preset-controls">
                      <label className="rm-inline-field">
                        <span className="muted small">{t(r.notice ? 'reminders.termEndLabel' : 'reminders.nextDueShort')}</span>
                        <input type="date" value={r.dueDate} onChange={(e) => updateRow(r.key, { dueDate: e.target.value })} />
                      </label>
                      <label className="rm-inline-field">
                        <span className="muted small">{t('reminders.intervalLabel')}</span>
                        <select value={r.interval} onChange={(e) => updateRow(r.key, { interval: e.target.value as ReminderInterval })}>
                          {REMINDER_INTERVALS.map((iv) => (
                            <option key={iv} value={iv}>
                              {t(`reminders.intervals.${iv}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {r.notice && (
                        <label className="rm-inline-field">
                          <span className="muted small">{t('reminders.noticeLabel')}</span>
                          <select value={r.notice} onChange={(e) => updateRow(r.key, { notice: e.target.value as ReminderNotice })}>
                            {REMINDER_NOTICES.map((n) => (
                              <option key={n} value={n}>
                                {t(`reminders.notices.${n}`)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="rm-inline-field">
                        <span className="muted small">{t('reminders.leadLabel')}</span>
                        <select value={r.leadDays} onChange={(e) => updateRow(r.key, { leadDays: Number(e.target.value) })}>
                          {REMINDER_LEAD_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              {t(`reminders.leads.d${d}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {r.notice && validReminderDate(r.dueDate) && (
                        <strong className="rm-computed">
                          {t('reminders.noticeBy', { date: dateLabel(noticeDeadline(r.dueDate, r.notice)) })}
                        </strong>
                      )}
                    </div>
                  )}
                </div>
              ))}

              <button type="button" className="btn" onClick={addExtraRow}>
                + {t('reminders.addAnotherRow')}
              </button>
            </div>
          )}
        </div>

        <div className="event-editor-foot">
          {step > 1 && (
            <button type="button" className="btn" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
              {t('common.back')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          {step === 2 && (
            <button
              type="button"
              className="btn primary"
              disabled={!name.trim()}
              onClick={() => {
                haptic('tap');
                setStep(3);
              }}
            >
              {t('reminders.nextBtn')}
            </button>
          )}
          {step === 3 && (
            <button type="submit" className="btn primary" disabled={!canSubmit}>
              {t('reminders.createCountBtn', { n: checkedItems.length })}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
