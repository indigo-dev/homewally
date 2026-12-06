import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { DEFAULT_SLOT_TIMES, MED_SLOTS, type MedSlot, type Medication } from '../lib/meds';
import { useStore } from '../store';
import { scopedMiniAppMembers, useMiniApps } from '../modules/miniAppsStore';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

export function MedEditor({
  initial,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  initial: Medication;
  isNew: boolean;
  onSave: (m: Medication) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members: allMembers } = useStore();
  const miniApps = useMiniApps();
  const members = scopedMiniAppMembers(miniApps, 'meds', allMembers);
  const [name, setName] = useState(initial.name);
  const [dosage, setDosage] = useState(initial.dosage);
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [kind, setKind] = useState<'daily' | 'prn'>(initial.schedule.kind);
  const [slots, setSlots] = useState<MedSlot[]>(initial.schedule.slots.length ? initial.schedule.slots : ['morning']);
  const [times, setTimes] = useState<Partial<Record<MedSlot, string>>>(initial.schedule.times ?? {});
  const [days, setDays] = useState<number[]>(initial.schedule.days ?? []);
  const [trackStock, setTrackStock] = useState(Boolean(initial.stock));
  const [remaining, setRemaining] = useState(String(initial.stock?.remaining ?? 30));
  const [perDose, setPerDose] = useState(String(initial.stock?.perDose ?? 1));
  const [lowThreshold, setLowThreshold] = useState(String(initial.stock?.lowThreshold ?? 7));
  const [askDelete, setAskDelete] = useState(false);

  const toggleSlot = (s: MedSlot) => {
    setSlots((cur) => (cur.includes(s) ? (cur.length > 1 ? cur.filter((x) => x !== s) : cur) : [...cur, s]));
  };

  const toggleDay = (d: number) => {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  };

  const canSave = name.trim().length > 0 && (kind === 'prn' || slots.length > 0);

  const save = () => {
    if (!canSave) return;
    const remNum = Math.max(0, Number(remaining) || 0);
    const perNum = Math.max(0.5, Number(perDose) || 1);
    const lowNum = Math.max(0, Math.round(Number(lowThreshold) || 0));
    onSave({
      ...initial,
      name: name.trim(),
      dosage: dosage.trim(),
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
      schedule: {
        kind,
        slots: kind === 'daily' ? slots : [],
        days: kind === 'daily' && days.length > 0 && days.length < 7 ? days : undefined,
        times: kind === 'daily' ? times : undefined,
      },
      stock: trackStock ? { remaining: remNum, perDose: perNum, lowThreshold: lowNum } : undefined,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('meds.newTitle') : t('meds.editTitle')}>
      <div className="modal event-editor med-editor">
        <div className="event-editor-head">
          <h2>💊 {isNew ? t('meds.newTitle') : t('meds.editTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('meds.nameLabel')}</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('meds.namePlaceholder')} autoFocus />
            </label>
            <label className="event-field">
              <span>{t('meds.dosageLabel')}</span>
              <input type="text" value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder={t('meds.dosagePlaceholder')} />
            </label>
          </div>

          {members.length > 0 && (
            <div className="event-field">
              <span>{t('meds.personLabel')}</span>
              <div className="med-member-pills" role="group" aria-label={t('meds.personLabel')}>
                <button
                  type="button"
                  className={`chip ${memberId === '' ? 'on' : 'off'}`}
                  aria-pressed={memberId === ''}
                  onClick={() => setMemberId('')}
                >
                  {t('meds.personNone')}
                </button>
                {members.map((m) => {
                  const on = memberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                      }}
                      aria-pressed={on}
                      onClick={() => setMemberId(m.id)}
                    >
                      <Avatar member={m} size={26} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="event-field">
            <span>{t('meds.scheduleKind')}</span>
            <div className="segmented">
              <button type="button" className={kind === 'daily' ? 'active' : ''} onClick={() => setKind('daily')}>
                {t('meds.kindRegular')}
              </button>
              <button type="button" className={kind === 'prn' ? 'active' : ''} onClick={() => setKind('prn')}>
                {t('meds.kindPrn')}
              </button>
            </div>
          </div>

          {kind === 'daily' && (
            <>
              <div className="event-field">
                <span>{t('meds.slotsLabel')}</span>
                <div className="med-slot-grid">
                  {MED_SLOTS.map((s) => {
                    const on = slots.includes(s);
                    return (
                      <div key={s} className={`med-slot-pick ${on ? 'on' : ''}`}>
                        <button type="button" className="med-slot-btn" aria-pressed={on} onClick={() => toggleSlot(s)}>
                          {t(`meds.slots.${s}`)}
                        </button>
                        {on && (
                          <input
                            type="time"
                            className="med-slot-time"
                            value={times[s] ?? DEFAULT_SLOT_TIMES[s]}
                            onChange={(e) => setTimes((cur) => ({ ...cur, [s]: e.target.value }))}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="event-field">
                <span>{t('meds.weekdaysLabel')}</span>
                <div className="med-days-row">
                  {WEEKDAYS.map((d) => {
                    const active = days.length === 0 || days.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        className={`chip ${active ? 'on' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleDay(d)}
                      >
                        {t(`meds.weekdays.d${d}`)}
                      </button>
                    );
                  })}
                </div>
                <small className="muted">{days.length === 0 ? t('meds.everyDay') : t('meds.selectedDays')}</small>
              </div>
            </>
          )}

          <div className="med-stock-box">
            <label className="med-stock-toggle">
              <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} />
              <span>📦 {t('meds.trackStock')}</span>
            </label>
            {trackStock && (
              <div className="event-editor-grid med-stock-grid">
                <label className="event-field">
                  <span>{t('meds.stockRemaining')}</span>
                  <input type="number" min={0} step={0.5} value={remaining} onChange={(e) => setRemaining(e.target.value)} />
                </label>
                <label className="event-field">
                  <span>{t('meds.stockPerDose')}</span>
                  <input type="number" min={0.5} step={0.5} value={perDose} onChange={(e) => setPerDose(e.target.value)} />
                </label>
                <label className="event-field">
                  <span>{t('meds.stockLowAt')}</span>
                  <input type="number" min={0} step={1} value={lowThreshold} onChange={(e) => setLowThreshold(e.target.value)} />
                </label>
              </div>
            )}
          </div>

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('meds.notesPlaceholder')} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>

      {askDelete && onDelete && (
        <ConfirmDialog
          title={t('meds.deleteTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('meds.deleteConfirm', { name: name || initial.name })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
