import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { dayKey } from '../lib/dates';
import {
  WASTE_BIN_EMBLEMS,
  WASTE_BIN_STYLES,
  WASTE_COLOR_SWATCHES,
  WASTE_DARK_BODY,
  WASTE_GREY_BODY,
  WASTE_KINDS,
  WASTE_PRESETS,
  wasteBinBodyColor,
  type WasteBin,
  type WasteBinEmblem,
  type WasteBinKind,
  type WasteBinStyle,
  type WasteScheduleKind,
} from '../lib/waste';
import { haptic } from '../lib/haptics';
import { useStore } from '../store';
import { WasteBinSvg } from './WasteBinSvg';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
const SCHEDULE_KINDS: WasteScheduleKind[] = ['weekly', 'biweekly', 'fourweekly', 'monthly', 'dates'];

export function WasteEditor({
  initial,
  isNew,
  assignMembers = false,
  onSave,
  onDelete,
  onClose,
}: {
  initial: WasteBin;
  isNew: boolean;
  assignMembers?: boolean;
  onSave: (b: WasteBin) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members } = useStore();
  const [kind, setKind] = useState<WasteBinKind>(initial.kind);
  const [name, setName] = useState(initial.name);
  const [color, setColor] = useState(initial.color);
  const [binStyle, setBinStyle] = useState<WasteBinStyle>(initial.binStyle ?? 'full');
  const [bodyColor, setBodyColor] = useState(initial.bodyColor ?? WASTE_DARK_BODY);
  const [emblem, setEmblem] = useState<WasteBinEmblem>(initial.emblem ?? 'auto');
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [schedKind, setSchedKind] = useState<WasteScheduleKind>(initial.schedule.kind);
  const [weekday, setWeekday] = useState<number>(initial.schedule.weekday ?? 1);
  const [anchorDate, setAnchorDate] = useState(initial.schedule.anchorDate ?? dayKey(new Date()));
  const [dayOfMonth, setDayOfMonth] = useState(String(initial.schedule.dayOfMonth ?? 1));
  const [customDates, setCustomDates] = useState<string[]>(initial.schedule.customDates ?? []);
  const [newDate, setNewDate] = useState(dayKey(new Date()));
  const [askDelete, setAskDelete] = useState(false);

  const pickKind = (k: WasteBinKind) => {
    const prevDefault = t(`waste.kinds.${kind}`);
    setKind(k);
    setColor(WASTE_PRESETS[k].color);
    if (!name.trim() || name === prevDefault) setName(t(`waste.kinds.${k}`));
  };

  const addCustomDate = () => {
    if (!newDate) return;
    setCustomDates((cur) => (cur.includes(newDate) ? cur : [...cur, newDate].sort()));
  };

  const canSave = name.trim().length > 0;

  const effectiveBody = wasteBinBodyColor({ color, binStyle, bodyColor });

  const save = () => {
    if (!canSave) return;
    const dom = Math.max(1, Math.min(31, Math.round(Number(dayOfMonth) || 1)));
    onSave({
      ...initial,
      kind,
      name: name.trim(),
      color,
      binStyle,
      bodyColor: binStyle === 'custom' ? bodyColor : undefined,
      emblem: emblem === 'auto' ? undefined : emblem,
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
      schedule: {
        kind: schedKind,
        weekday: schedKind === 'weekly' || schedKind === 'biweekly' || schedKind === 'fourweekly' ? weekday : undefined,
        anchorDate: schedKind === 'biweekly' || schedKind === 'fourweekly' ? anchorDate : undefined,
        dayOfMonth: schedKind === 'monthly' ? dom : undefined,
        customDates: schedKind === 'dates' ? customDates : undefined,
      },
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('waste.newTitle') : t('waste.editTitle')}>
      <div className="modal event-editor waste-editor">
        <div className="event-editor-head">
          <div className="waste-ed-title">
            <WasteBinSvg color={color} bodyColor={effectiveBody} kind={kind} emblem={emblem} size={38} />
            <h2>{isNew ? t('waste.newTitle') : t('waste.editTitle')}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          {/* Visual bin type picker */}
          <div className="event-field">
            <span>{t('waste.kindLabel')}</span>
            <div className="waste-kind-grid">
              {WASTE_KINDS.map((k) => {
                const on = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    className={`waste-kind-btn ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => pickKind(k)}
                  >
                    <WasteBinSvg color={WASTE_PRESETS[k].color} kind={k} size={32} />
                    <span>{t(`waste.kinds.${k}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="event-field">
            <span>{t('waste.nameLabel')}</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('waste.namePlaceholder')} />
          </label>

          {/* Interactive Bin Designer */}
          <div className="waste-designer">
            <div className="waste-designer-stage">
              <WasteBinSvg color={color} bodyColor={effectiveBody} kind={kind} emblem={emblem} size={86} />
              <span className="muted small">{t('waste.designerTitle')}</span>
            </div>
            <div className="waste-designer-controls">
              <div className="event-field">
                <span>{t('waste.designerVariant')}</span>
                <div className="waste-style-grid" role="radiogroup" aria-label={t('waste.designerVariant')}>
                  {WASTE_BIN_STYLES.map((st) => {
                    const on = binStyle === st;
                    const previewBody =
                      st === 'lid-dark' ? WASTE_DARK_BODY : st === 'lid-grey' ? WASTE_GREY_BODY : st === 'custom' ? bodyColor : color;
                    return (
                      <button
                        key={st}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={`waste-style-opt ${on ? 'on' : ''}`}
                        onClick={() => {
                          haptic('tap');
                          setBinStyle(st);
                        }}
                      >
                        <WasteBinSvg color={color} bodyColor={previewBody} kind={kind} emblem={emblem} size={34} />
                        <span>{t(`waste.styles.${st}`)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="event-field">
                <span>{binStyle === 'full' ? t('waste.colorLabel') : t('waste.lidColorLabel')}</span>
                <div className="waste-swatches" role="radiogroup" aria-label={t('waste.lidColorLabel')}>
                  {WASTE_COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`waste-swatch ${color === c ? 'on' : ''}`}
                      style={{ background: c }}
                      aria-pressed={color === c}
                      aria-label={c}
                      onClick={() => {
                        haptic('tap');
                        setColor(c);
                      }}
                    />
                  ))}
                </div>
              </div>

              {binStyle === 'custom' && (
                <div className="event-field">
                  <span>{t('waste.bodyColorLabel')}</span>
                  <div className="waste-swatches" role="radiogroup" aria-label={t('waste.bodyColorLabel')}>
                    {WASTE_COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`waste-swatch ${bodyColor === c ? 'on' : ''}`}
                        style={{ background: c }}
                        aria-pressed={bodyColor === c}
                        aria-label={c}
                        onClick={() => {
                          haptic('tap');
                          setBodyColor(c);
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="event-field">
                <span>{t('waste.emblemLabel')}</span>
                <div className="waste-emblem-row" role="radiogroup" aria-label={t('waste.emblemLabel')}>
                  {WASTE_BIN_EMBLEMS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      role="radio"
                      aria-checked={emblem === em}
                      className={`chip small ${emblem === em ? 'on' : ''}`}
                      onClick={() => {
                        haptic('tap');
                        setEmblem(em);
                      }}
                    >
                      {em === 'auto' ? t('waste.emblemAuto') : em === 'none' ? t('waste.emblemNone') : t(`waste.kinds.${em}`)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Schedule rhythm */}
          <div className="event-field">
            <span>{t('waste.rhythmLabel')}</span>
            <OptionGroup
              size="default"
              className="waste-rhythm-seg"
              label={t('waste.rhythmLabel')}
              value={schedKind}
              onChange={setSchedKind}
              options={SCHEDULE_KINDS.map((sk) => ({ value: sk, label: t(`waste.rhythms.${sk}`) }))}
            />
          </div>

          {(schedKind === 'weekly' || schedKind === 'biweekly' || schedKind === 'fourweekly') && (
            <div className="event-field">
              <span>{t('waste.weekdayLabel')}</span>
              <div className="waste-days-row">
                {WEEKDAYS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`chip ${weekday === d ? 'on' : ''}`}
                    aria-pressed={weekday === d}
                    onClick={() => setWeekday(d)}
                  >
                    {t(`meds.weekdays.d${d}`)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(schedKind === 'biweekly' || schedKind === 'fourweekly') && (
            <label className="event-field">
              <span>{t('waste.anchorLabel')}</span>
              <input type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} />
              <small className="muted">{t('waste.anchorHint')}</small>
            </label>
          )}

          {schedKind === 'monthly' && (
            <label className="event-field">
              <span>{t('waste.dayOfMonthLabel')}</span>
              <input type="number" min={1} max={31} value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} />
            </label>
          )}

          {schedKind === 'dates' && (
            <div className="event-field">
              <span>{t('waste.customDatesLabel')}</span>
              <div className="waste-date-add">
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                <button type="button" className="btn" onClick={addCustomDate}>
                  {t('common.add')}
                </button>
              </div>
              {customDates.length > 0 && (
                <div className="waste-date-chips">
                  {customDates.map((d) => (
                    <span key={d} className="waste-date-chip">
                      {d}
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        onClick={() => setCustomDates((cur) => cur.filter((x) => x !== d))}
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Responsible person – Avatar pills only (never <select>); only shown when enabled in Waste settings */}
          {assignMembers && members.length > 0 && (
            <div className="event-field">
              <span>{t('waste.personLabel')}</span>
              <div className="waste-member-pills" role="group" aria-label={t('waste.personLabel')}>
                <button
                  type="button"
                  className={`chip ${memberId === '' ? 'on' : 'off'}`}
                  aria-pressed={memberId === ''}
                  onClick={() => setMemberId('')}
                >
                  {t('waste.personNone')}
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

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('waste.notesPlaceholder')} />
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
          title={t('waste.deleteTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('waste.deleteConfirm', { name: name || initial.name })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
