import { useState, type CSSProperties, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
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
  medUnitOf,
  useMeds,
  pillUsesSecondColor,
  type MedIconId,
  type MedPillDesign,
  type MedPillShape,
  type MedPillTexture,
  type MedSlot,
  type MedUnit,
  type Medication,
} from '../lib/meds';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { bottlesOf, doseAmountOf } from '../lib/medPack';
import { Switch } from '../settings/controls';
import { amountText, bottlesText, reachText } from './medAmount';
import { MedIcon } from './MedIcon';
import { useStore } from '../store';
import { useMiniApps } from '../modules/miniAppsStore';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
/** What most households have; everything else is one tap away. */
const FORMS: readonly MedIconId[] = ['tablet-round', 'capsule', 'syrup', 'drops', 'spray', 'ointment'];
const PILLS: readonly MedIconId[] = ['capsule', 'capsule-soft', 'tablet-round', 'tablet-oval', 'tablet-double', 'effervescent'];
const USUAL = { ml: { dose: 5, pack: 100 }, drops: { dose: 20, pack: 400 }, puffs: { dose: 1, pack: 100 } } as const;

const num = (raw: string) => Math.max(0, Number(raw.replace(',', '.')) || 0);

type FoldId = 'stock' | 'look' | 'more';

/** One closed row that already says what is inside. */
function Fold({
  id,
  title,
  summary,
  symbol,
  open,
  onOpen,
  children,
}: {
  id: FoldId;
  title: string;
  summary: string;
  symbol: ReactNode;
  open: FoldId | null;
  onOpen: (id: FoldId | null) => void;
  children: ReactNode;
}) {
  const on = open === id;
  return (
    <section className={`med-fold ${on ? 'on' : ''}`}>
      <button
        type="button"
        className="med-fold-head"
        aria-expanded={on}
        onClick={() => {
          haptic('tap');
          onOpen(on ? null : id);
        }}
      >
        <span className="med-fold-symbol" aria-hidden>
          {symbol}
        </span>
        <span className="med-fold-title">
          <strong>{title}</strong>
          <small>{summary}</small>
        </span>
        <span className="med-fold-arrow" aria-hidden>
          ›
        </span>
      </button>
      {on && <div className="med-fold-body">{children}</div>}
    </section>
  );
}

function NumberField({
  label,
  hint,
  value,
  min,
  step,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  min: number;
  step: number;
  onChange: (raw: string) => void;
}) {
  return (
    <label className="event-field">
      <span>{label}</span>
      <input type="number" inputMode="decimal" min={min} step={step} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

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
  const [lowThreshold, setLowThreshold] = useState<string | undefined>(initial.stock && String(initial.stock.lowThreshold));
  const [unit, setUnit] = useState<MedUnit | undefined>(initial.stock ? initial.stock.unit : medUnitOf(medIconOf(initial)));
  const [packSize, setPackSize] = useState(String(initial.stock?.packSize ?? (unit ? USUAL[unit].pack : 100)));
  const bottles = bottlesOf(initial.stock);
  const [full, setFull] = useState(String(bottles?.full ?? 1));
  const [rest, setRest] = useState(bottles?.rest ?? 0);
  const [open, setOpen] = useState<FoldId | null>(null);
  const [allForms, setAllForms] = useState(() => !FORMS.includes(medIconOf(initial)));
  const today = useToday();
  const { logs } = useMeds();
  const [expiresAt, setExpiresAt] = useState(initial.stock?.expiresAt ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const toggleSlot = (s: MedSlot) => {
    setSlots((cur) => (cur.includes(s) ? (cur.length > 1 ? cur.filter((x) => x !== s) : cur) : [...cur, s]));
  };

  const toggleDay = (d: number) => {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  };

  const measureIn = (next: MedUnit | undefined) => {
    setUnit(next);
    setPerDose(String(doseAmountOf(dosage, next) ?? (next ? USUAL[next].dose : 1)));
    setPackSize(String(next ? USUAL[next].pack : 100));
    setFull('1');
    setRest(0);
    setLowThreshold(undefined);
  };

  const chooseForm = (next: MedIconId) => {
    haptic('tap');
    setIcon(next);
    if (!PILLS.includes(next)) setVisualMode('symbols');
    if (medUnitOf(next) !== medUnitOf(icon)) measureIn(medUnitOf(next));
  };

  const changeDosage = (next: string) => {
    setDosage(next);
    const amount = doseAmountOf(next, unit);
    if (amount) setPerDose(String(amount));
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

  const canDesign = PILLS.includes(icon);
  const perNum = num(perDose) || 1;
  // unless someone says otherwise, liquids report three days ahead
  const low = lowThreshold ?? String(unit ? Math.ceil(perNum * 3 * (kind === 'daily' ? slots.length : 1)) : 7);

  const draft = (): Medication => {
    const pack = Math.max(1, Math.round(num(packSize)));
    return {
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
      stock: trackStock
        ? {
            ...(unit ? { unit, packSize: pack } : {}),
            remaining: unit ? Math.round(num(full)) * pack + Math.min(rest, pack) : num(remaining),
            perDose: perNum,
            lowThreshold: Math.round(num(low)),
            ...(expiresAt ? { expiresAt } : {}),
          }
        : undefined,
    };
  };
  const current = draft();

  const stockSummary = current.stock
    ? [bottlesText(current.stock), reachText(current, logs, today, true)].filter(Boolean).join(' · ')
    : t('meds.stockOff');
  const moreSummary =
    [
      kind === 'daily' &&
        current.schedule.days &&
        WEEKDAYS.filter((d) => days.includes(d))
          .map((d) => t(`meds.weekdays.d${d}`))
          .join(', '),
      kind === 'daily' &&
        endDate &&
        t('meds.courseUntil', { date: fmt(new Date(`${endDate}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }) }),
      notes.trim(),
    ]
      .filter(Boolean)
      .join(' · ') || t(kind === 'daily' ? 'meds.moreNone' : 'meds.moreNonePrn');

  const save = () => {
    if (canSave) onSave(current);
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
          <div className="event-field">
            <span>{t('meds.formLabel')}</span>
            <div className="med-icon-grid" role="radiogroup" aria-label={t('meds.formLabel')}>
              {(allForms ? MED_ICON_IDS : FORMS).map((id) => {
                const on = icon === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`med-icon-opt ${on ? 'on' : ''}`}
                    style={{ '--med-c': color } as CSSProperties}
                    onClick={() => chooseForm(id)}
                  >
                    <MedIcon icon={id} color={color} size={30} />
                    <span>{t(`meds.icons.${id}`)}</span>
                  </button>
                );
              })}
              {!allForms && (
                <button type="button" className="med-icon-opt" onClick={() => setAllForms(true)}>
                  <span aria-hidden>•••</span>
                  <span>{t('meds.moreForms')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('meds.nameLabel')}</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('meds.namePlaceholder')} />
            </label>
            <label className="event-field">
              <span>{t('meds.dosageLabel')}</span>
              <input
                type="text"
                value={dosage}
                onChange={(e) => changeDosage(e.target.value)}
                placeholder={medUnitOf(icon) ? t(`meds.dosageHint.${medUnitOf(icon)!}`) : t('meds.dosagePlaceholder')}
              />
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
          )}

          <div className="med-folds">
            <Fold
              id="stock"
              title={t('meds.stockTitle')}
              summary={stockSummary}
              symbol={<GlyphIcon name="prepping" glyph="📦" />}
              open={open}
              onOpen={setOpen}
            >
              <div className="med-fold-switch">
                <span>{t('meds.trackStock')}</span>
                <Switch checked={trackStock} onChange={setTrackStock} label={t('meds.trackStock')} />
              </div>
              {trackStock && (
                <>
                  {unit ? (
                    <div className="event-editor-grid">
                      <NumberField
                        label={`${t('meds.stockPerDose')} (${t(`meds.units.${unit}`)})`}
                        value={perDose}
                        min={0.5}
                        step={0.5}
                        onChange={setPerDose}
                      />
                      <NumberField
                        label={t(`meds.packSize.${unit}`)}
                        hint={unit === 'drops' ? t('meds.packSizeDrops') : undefined}
                        value={packSize}
                        min={1}
                        step={1}
                        onChange={setPackSize}
                      />
                      <NumberField
                        label={t(unit === 'puffs' ? 'meds.fullSprays' : 'meds.fullBottles')}
                        value={full}
                        min={0}
                        step={1}
                        onChange={setFull}
                      />
                      <label className="event-field">
                        <span>{t('meds.openedRest')}</span>
                        <span className="med-rest">
                          <input
                            type="range"
                            min={0}
                            max={num(packSize)}
                            step={1}
                            value={Math.min(rest, num(packSize))}
                            aria-valuetext={amountText(rest, unit)}
                            onChange={(e) => setRest(Number(e.target.value))}
                          />
                          <b>{rest ? amountText(Math.min(rest, num(packSize)), unit) : t('meds.openedNone')}</b>
                        </span>
                      </label>
                    </div>
                  ) : (
                    <>
                      <div className="event-editor-grid">
                        <NumberField label={t('meds.stockRemaining')} value={remaining} min={0} step={0.5} onChange={setRemaining} />
                        <NumberField label={t('meds.stockPerDose')} value={perDose} min={0.5} step={0.5} onChange={setPerDose} />
                      </div>
                      {medUnitOf(icon) && (
                        <button type="button" className="btn small" onClick={() => measureIn(medUnitOf(icon))}>
                          {t(`meds.measure.${medUnitOf(icon)!}`)}
                        </button>
                      )}
                    </>
                  )}
                  <div className="event-editor-grid">
                    <NumberField
                      label={`${t('meds.stockLowAt')}${unit ? ` (${t(`meds.units.${unit}`)})` : ''}`}
                      value={low}
                      min={0}
                      step={1}
                      onChange={setLowThreshold}
                    />
                    <label className="event-field">
                      <span>{t('meds.expiresAtLabel')}</span>
                      <div className="med-opt-date-row">
                        <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
                        {expiresAt && (
                          <button type="button" className="btn small" onClick={() => setExpiresAt('')}>
                            {t('common.remove')}
                          </button>
                        )}
                      </div>
                    </label>
                  </div>
                </>
              )}
            </Fold>

            <Fold
              id="look"
              title={t('meds.iconAndColor')}
              summary={activeDesign ? `${t(`meds.shapes.${pillShape}`)} · ${t(`meds.textures.${pillTexture}`)}` : t(`meds.icons.${icon}`)}
              symbol={<MedIcon icon={icon} color={color} design={activeDesign} size={26} />}
              open={open}
              onOpen={setOpen}
            >
              {canDesign && (
                <div className="med-visual-head">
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
              )}
              {visualMode === 'symbols' ? (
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
            </Fold>

            <Fold
              id="more"
              title={t('meds.moreTitle')}
              summary={moreSummary}
              symbol={<GlyphIcon name="edit" glyph="✎" />}
              open={open}
              onOpen={setOpen}
            >
              {kind === 'daily' && (
                <>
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
              <label className="event-field">
                <span>{t('calendar.local.notesLabel')}</span>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('meds.notesPlaceholder')} />
              </label>
            </Fold>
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
