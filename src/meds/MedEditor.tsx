import { useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import {
  DEFAULT_SLOT_TIMES,
  MED_ICON_COLORS,
  MED_ICON_IDS,
  MED_PILL_COLORS,
  MED_PILL_SHAPES,
  MED_PILL_TEXTURES,
  MED_SLOTS,
  medColorOf,
  medIconOf,
  pillUsesSecondColor,
  type MedIconId,
  type MedPillDesign,
  type MedPillShape,
  type MedPillTexture,
  type MedSlot,
  type Medication,
} from '../lib/meds';
import { haptic } from '../lib/haptics';
import { MedIcon } from './MedIcon';
import { useStore } from '../store';
import { useMiniApps } from '../modules/miniAppsStore';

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
  const participants = miniApps.builtInMembers?.meds;
  const members = participants?.length ? allMembers.filter((m) => participants.includes(m.id)) : allMembers;
  const [name, setName] = useState(initial.name);
  const [dosage, setDosage] = useState(initial.dosage);
  const [visualMode, setVisualMode] = useState<'symbols' | 'designer'>(() => (initial.pillDesign ? 'designer' : 'symbols'));
  const [icon, setIcon] = useState<MedIconId>(() => medIconOf(initial));
  const [color, setColor] = useState<string>(() => medColorOf(initial));
  const [pillShape, setPillShape] = useState<MedPillShape>(() => initial.pillDesign?.shape ?? 'capsule');
  const [pillTexture, setPillTexture] = useState<MedPillTexture>(() => initial.pillDesign?.texture ?? 'split');
  const [pillColor1, setPillColor1] = useState<string>(() => initial.pillDesign?.color1 ?? '#f8fafc');
  const [pillColor2, setPillColor2] = useState<string>(() => initial.pillDesign?.color2 ?? '#2563eb');
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [kind, setKind] = useState<'daily' | 'prn'>(initial.schedule.kind);
  const [slots, setSlots] = useState<MedSlot[]>(initial.schedule.slots.length ? initial.schedule.slots : ['morning']);
  const [times, setTimes] = useState<Partial<Record<MedSlot, string>>>(initial.schedule.times ?? {});
  const [days, setDays] = useState<number[]>(initial.schedule.days ?? []);
  const [endDate, setEndDate] = useState(initial.schedule.endDate ?? '');
  const [trackStock, setTrackStock] = useState(Boolean(initial.stock));
  const [remaining, setRemaining] = useState(String(initial.stock?.remaining ?? 30));
  const [perDose, setPerDose] = useState(String(initial.stock?.perDose ?? 1));
  const [lowThreshold, setLowThreshold] = useState(String(initial.stock?.lowThreshold ?? 7));
  const [expiresAt, setExpiresAt] = useState(initial.stock?.expiresAt ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const toggleSlot = (s: MedSlot) => {
    setSlots((cur) => (cur.includes(s) ? (cur.length > 1 ? cur.filter((x) => x !== s) : cur) : [...cur, s]));
  };

  const toggleDay = (d: number) => {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  };

  const needsPerson = Boolean(participants?.length) && !members.some((m) => m.id === memberId);
  const canSave = !needsPerson && name.trim().length > 0 && (kind === 'prn' || slots.length > 0);

  const activeDesign: MedPillDesign | undefined =
    visualMode === 'designer'
      ? {
          shape: pillShape,
          texture: pillTexture,
          color1: pillColor1,
          color2: pillUsesSecondColor(pillShape, pillTexture) ? pillColor2 : undefined,
        }
      : undefined;
  const previewAccent = visualMode === 'designer' ? (pillColor1 === '#f8fafc' ? pillColor2 : pillColor1) : color;

  const save = () => {
    if (!canSave) return;
    const remNum = Math.max(0, Number(remaining) || 0);
    const perNum = Math.max(0.5, Number(perDose) || 1);
    const lowNum = Math.max(0, Math.round(Number(lowThreshold) || 0));
    onSave({
      ...initial,
      name: name.trim(),
      dosage: dosage.trim(),
      icon,
      color: visualMode === 'designer' ? previewAccent : color,
      pillDesign: activeDesign,
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
      schedule: {
        kind,
        slots: kind === 'daily' ? slots : [],
        days: kind === 'daily' && days.length > 0 && days.length < 7 ? days : undefined,
        times: kind === 'daily' ? times : undefined,
        endDate: kind === 'daily' && endDate ? endDate : undefined,
      },
      stock: trackStock ? { remaining: remNum, perDose: perNum, lowThreshold: lowNum, ...(expiresAt ? { expiresAt } : {}) } : undefined,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('meds.newTitle') : t('meds.editTitle')}>
      <div className="modal event-editor med-editor">
        <div className="event-editor-head">
          <div className="med-ed-head-title">
            <span className="med-ed-preview" style={{ '--med-c': previewAccent } as CSSProperties}>
              <MedIcon icon={icon} color={color} design={activeDesign} size={32} />
            </span>
            <h2>{isNew ? t('meds.newTitle') : t('meds.editTitle')}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          {/* 1. Priority: Name & Dosage */}
          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('meds.nameLabel')}</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('meds.namePlaceholder')}
                autoFocus={isNew}
              />
            </label>
            <label className="event-field">
              <span>{t('meds.dosageLabel')}</span>
              <input type="text" value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder={t('meds.dosagePlaceholder')} />
            </label>
          </div>

          {/* 2. Priority: Person */}
          {(members.length > 0 || needsPerson) && (
            <div className="event-field">
              <span>{t('meds.personLabel')}</span>
              {needsPerson && <span className="muted small">{t('meds.chooseParticipant')}</span>}
              <div className="med-member-pills" role="group" aria-label={t('meds.personLabel')}>
                {!participants?.length && (
                  <button
                    type="button"
                    className={`chip ${memberId === '' ? 'on' : 'off'}`}
                    aria-pressed={memberId === ''}
                    onClick={() => setMemberId('')}
                  >
                    {t('meds.personNone')}
                  </button>
                )}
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

          {/* 3. Priority: Schedule & Time of day */}
          <div className="event-field">
            <span>{t('meds.scheduleKind')}</span>
            <OptionGroup
              size="default"
              label={t('meds.scheduleKind')}
              value={kind}
              onChange={setKind}
              options={[
                { value: 'daily', label: t('meds.kindRegular') },
                { value: 'prn', label: t('meds.kindPrn') },
              ]}
            />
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

              <label className="event-field">
                <span>{t('meds.endDateLabel')}</span>
                <div className="med-opt-date-row">
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  {endDate && (
                    <button type="button" className="btn small" onClick={() => setEndDate('')}>
                      {t('common.remove')}
                    </button>
                  )}
                </div>
                <small className="muted">{t('meds.endDateHint')}</small>
              </label>
            </>
          )}

          {/* 4. Priority: Stock tracking (fields always visible, inactive when unchecked) */}
          <div className="med-stock-box">
            <label className="med-stock-toggle">
              <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} />
              <span>📦 {t('meds.trackStock')}</span>
            </label>
            <div className={`event-editor-grid med-stock-grid ${trackStock ? '' : 'is-disabled'}`}>
              <label className="event-field">
                <span>{t('meds.stockRemaining')}</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  disabled={!trackStock}
                  value={remaining}
                  onChange={(e) => setRemaining(e.target.value)}
                />
              </label>
              <label className="event-field">
                <span>{t('meds.stockPerDose')}</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  disabled={!trackStock}
                  value={perDose}
                  onChange={(e) => setPerDose(e.target.value)}
                />
              </label>
              <label className="event-field">
                <span>{t('meds.stockLowAt')}</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={!trackStock}
                  value={lowThreshold}
                  onChange={(e) => setLowThreshold(e.target.value)}
                />
              </label>
            </div>
            <label className={`event-field ${trackStock ? '' : 'is-disabled'}`}>
              <span>{t('meds.expiresAtLabel')}</span>
              <div className="med-opt-date-row">
                <input type="date" disabled={!trackStock} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
                {trackStock && expiresAt && (
                  <button type="button" className="btn small" onClick={() => setExpiresAt('')}>
                    {t('common.remove')}
                  </button>
                )}
              </div>
            </label>
          </div>

          {/* 5. Priority: Notes */}
          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('meds.notesPlaceholder')} />
          </label>

          {/* 6. Lowest priority: Appearance (icon / pill designer & color) */}
          <div className="event-field med-appearance-sec">
            <div className="med-visual-head">
              <span>{t('meds.iconAndColor')}</span>
              <ViewTabs<'symbols' | 'designer'>
                ariaLabel={t('meds.iconAndColor')}
                value={visualMode}
                onChange={(next) => {
                  haptic('tap');
                  setVisualMode(next);
                }}
                options={[
                  { id: 'symbols', label: t('meds.modeSymbols') },
                  { id: 'designer', label: `✨ ${t('meds.modeDesigner')}` },
                ]}
              />
            </div>

            {visualMode === 'symbols' ? (
              <>
                <div className="med-icon-grid" role="radiogroup" aria-label={t('meds.modeSymbols')}>
                  {MED_ICON_IDS.map((id) => {
                    const on = icon === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={`med-icon-opt ${on ? 'on' : ''}`}
                        style={{ '--med-c': color } as CSSProperties}
                        onClick={() => {
                          haptic('tap');
                          setIcon(id);
                        }}
                      >
                        <MedIcon icon={id} color={color} size={30} />
                        <span>{t(`meds.icons.${id}`)}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="med-color-row" role="radiogroup" aria-label={t('meds.colorLabel')}>
                  {MED_ICON_COLORS.map((c) => {
                    const on = color.toLowerCase() === c.toLowerCase();
                    return (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={c}
                        className={`med-color-dot ${on ? 'on' : ''}`}
                        style={{ background: c }}
                        onClick={() => {
                          haptic('tap');
                          setColor(c);
                        }}
                      />
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="med-designer">
                <div className="med-designer-stage">
                  <MedIcon icon={icon} design={activeDesign} size={74} />
                  <span className="muted small">
                    {t(`meds.shapes.${pillShape}`)} · {t(`meds.textures.${pillTexture}`)}
                  </span>
                </div>
                <div className="med-designer-controls">
                  <div className="event-field">
                    <span>{t('meds.shapeLabel')}</span>
                    <div className="med-pill-grid" role="radiogroup" aria-label={t('meds.shapeLabel')}>
                      {MED_PILL_SHAPES.map((sh) => {
                        const on = pillShape === sh;
                        return (
                          <button
                            key={sh}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            className={`med-pill-opt ${on ? 'on' : ''}`}
                            onClick={() => {
                              haptic('tap');
                              setPillShape(sh);
                            }}
                          >
                            <MedIcon
                              icon={icon}
                              design={{
                                shape: sh,
                                texture: pillTexture,
                                color1: pillColor1,
                                color2: pillUsesSecondColor(sh, pillTexture) ? pillColor2 : undefined,
                              }}
                              size={30}
                            />
                            <span>{t(`meds.shapes.${sh}`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="event-field">
                    <span>{t('meds.textureLabel')}</span>
                    <div className="med-pill-grid" role="radiogroup" aria-label={t('meds.textureLabel')}>
                      {MED_PILL_TEXTURES.map((tx) => {
                        const on = pillTexture === tx;
                        return (
                          <button
                            key={tx}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            className={`med-pill-opt ${on ? 'on' : ''}`}
                            onClick={() => {
                              haptic('tap');
                              setPillTexture(tx);
                            }}
                          >
                            <MedIcon
                              icon={icon}
                              design={{
                                shape: pillShape,
                                texture: tx,
                                color1: pillColor1,
                                color2: pillUsesSecondColor(pillShape, tx) ? pillColor2 : undefined,
                              }}
                              size={28}
                            />
                            <span>{t(`meds.textures.${tx}`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="event-field">
                    <div className="med-color-head">
                      <span>{t('meds.color1Label')}</span>
                      {pillUsesSecondColor(pillShape, pillTexture) && (
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => {
                            haptic('tap');
                            const prev1 = pillColor1;
                            setPillColor1(pillColor2);
                            setPillColor2(prev1);
                          }}
                        >
                          ⇄ {t('meds.swapColors')}
                        </button>
                      )}
                    </div>
                    <div className="med-color-row" role="radiogroup" aria-label={t('meds.color1Label')}>
                      {MED_PILL_COLORS.map((c) => {
                        const on = pillColor1.toLowerCase() === c.toLowerCase();
                        return (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-label={c}
                            className={`med-color-dot pill-swatch ${on ? 'on' : ''}`}
                            style={{ background: c }}
                            onClick={() => {
                              haptic('tap');
                              setPillColor1(c);
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {pillUsesSecondColor(pillShape, pillTexture) && (
                    <div className="event-field">
                      <span>{t('meds.color2Label')}</span>
                      <div className="med-color-row" role="radiogroup" aria-label={t('meds.color2Label')}>
                        {MED_PILL_COLORS.map((c) => {
                          const on = pillColor2.toLowerCase() === c.toLowerCase();
                          return (
                            <button
                              key={c}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              aria-label={c}
                              className={`med-color-dot pill-swatch ${on ? 'on' : ''}`}
                              style={{ background: c }}
                              onClick={() => {
                                haptic('tap');
                                setPillColor2(c);
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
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
