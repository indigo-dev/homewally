import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { PersonPicker } from '../components/PersonPicker';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { dayKey, fmt, parseYmd } from '../lib/dates';
import {
  CATEGORY_META,
  WORKOUT_CATEGORIES,
  WORKOUT_FEELINGS,
  plannedLog,
  type WorkoutCategory,
  type WorkoutFeeling,
  type WorkoutLog,
  type WorkoutPlanItem,
} from '../lib/training';
import type { Member } from '../types';
import { dayName, facts, rhythm } from './wording';

export type LogDraft = Omit<WorkoutLog, 'id' | 'loggedAt'>;

function parseDistance(raw: string): number | undefined {
  const n = Number(raw.trim().replace(',', '.'));
  return raw.trim() && Number.isFinite(n) && n >= 0.1 && n <= 500 ? Math.round(n * 10) / 10 : undefined;
}

export function DialogHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="event-editor-head">
      <h2>{title}</h2>
      <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
        ✕
      </button>
    </div>
  );
}

/** "What did you do?" One tap on an own item is enough, everything else is optional. */
export function LogDialog({
  log,
  plan,
  logs,
  members,
  memberId,
  allowGeneral,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  /** an existing entry to complete or correct */
  log?: WorkoutLog;
  plan: WorkoutPlanItem[];
  logs: WorkoutLog[];
  members: Member[];
  memberId?: string;
  allowGeneral: boolean;
  today: Date;
  onSave: (draft: LogDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const todayKey = dayKey(today);
  // '' = not chosen yet, null = nobody in particular
  const [who, setWho] = useState<string | null>(log ? (log.memberId ?? null) : (memberId ?? (members.length ? '' : null)));
  const [planId, setPlanId] = useState(log?.planId);
  const [title, setTitle] = useState(log?.title ?? '');
  const [category, setCategory] = useState<WorkoutCategory>(log?.category ?? 'cardio');
  const [date, setDate] = useState(log?.date ?? todayKey);
  const [minutes, setMinutes] = useState(String(log?.durationMin ?? 30));
  const [distance, setDistance] = useState(log?.distanceKm === undefined ? '' : String(log.distanceKm));
  const [feeling, setFeeling] = useState<WorkoutFeeling | undefined>(log?.feeling);
  const [notes, setNotes] = useState(log?.notes ?? '');
  const [asking, setAsking] = useState(false);

  const owner = who || undefined;
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= todayKey;
  const own = log ? [] : plan.filter((p) => p.memberId === owner && who !== '' && !(validDate && plannedLog(logs, p, date)));
  const link = log ? planId : own.find((p) => p.id === planId)?.id;
  const known = who === null ? allowGeneral || !!log : members.some((m) => m.id === who) || (!!log && who === log.memberId);
  const valid = title.trim() !== '' && validDate && known;

  if (asking && onDelete)
    return (
      <ConfirmDialog
        title={t('training.deleteLog')}
        confirmLabel={t('common.delete')}
        onConfirm={onDelete}
        onClose={() => setAsking(false)}
      >
        <p>
          {title} · {fmt(parseYmd(date), { day: 'numeric', month: 'long' })}
        </p>
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={log ? t('training.editLogTitle') : t('training.logTitle')}>
      <form
        className="modal event-editor trn-dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          onSave({
            ...(log?.source ? { source: log.source } : {}),
            ...(log?.externalId ? { externalId: log.externalId } : {}),
            date,
            planId: link,
            title: title.trim(),
            category,
            durationMin: Math.max(1, Math.min(360, Math.round(Number(minutes) || 30))),
            distanceKm: parseDistance(distance),
            feeling,
            memberId: owner,
            notes: notes.trim() || undefined,
          });
        }}
      >
        <DialogHead title={log ? t('training.editLogTitle') : t('training.logTitle')} onClose={onClose} />
        <div className="event-editor-body">
          {!log && !memberId && members.length > 0 && (
            <div className="event-field">
              <span>{t('training.personLabel')}</span>
              <PersonPicker
                mode="single"
                label={t('training.personLabel')}
                members={members}
                value={who}
                onChange={(id) => {
                  setWho(id);
                  setPlanId(undefined);
                }}
                allOption={allowGeneral ? { label: t('training.personNone') } : undefined}
              />
            </div>
          )}
          {own.length > 0 && (
            <div className="chip-row trn-own">
              {own.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`chip ${link === item.id ? 'on' : ''}`}
                  aria-pressed={link === item.id}
                  onClick={() => {
                    setPlanId(item.id);
                    setTitle(item.title);
                    setCategory(item.category);
                    setMinutes(String(item.durationMin));
                  }}
                >
                  {CATEGORY_META[item.category].icon} {item.title}
                </button>
              ))}
            </div>
          )}
          <label className="event-field">
            <span>{t('training.whatLabel')}</span>
            <input
              type="text"
              value={title}
              maxLength={80}
              placeholder={t('training.adHocPlaceholder')}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!log) setPlanId(undefined);
              }}
            />
          </label>
          {!link && <CategoryPicker value={category} onChange={setCategory} />}
          <div className="trn-fields">
            <label className="event-field">
              <span>{t('training.dateLabel')}</span>
              <input type="date" max={todayKey} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('training.durationLabel')}</span>
              <input type="number" inputMode="numeric" min={1} max={360} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('training.distanceLabel')}</span>
              <input type="text" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} />
            </label>
          </div>
          <div className="event-field">
            <span>{t('training.feelingLabel')}</span>
            <div className="chip-row">
              {WORKOUT_FEELINGS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`chip ${feeling === f ? 'on' : ''}`}
                  aria-pressed={feeling === f}
                  onClick={() => setFeeling(feeling === f ? undefined : f)}
                >
                  {t(`training.feelings.${f}`)}
                </button>
              ))}
            </div>
          </div>
          <label className="event-field">
            <span>{t('training.notesLabel')}</span>
            <input
              type="text"
              maxLength={240}
              value={notes}
              placeholder={t('training.logNotesPlaceholder')}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </div>
        <div className="event-editor-foot">
          {onDelete && (
            <button type="button" className="btn danger" onClick={() => setAsking(true)}>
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
  );
}

export function CategoryPicker({ value, onChange }: { value: WorkoutCategory; onChange: (c: WorkoutCategory) => void }) {
  return (
    <div className="event-field">
      <span>{t('training.categoryLabel')}</span>
      <OptionGroup<WorkoutCategory>
        label={t('training.categoryLabel')}
        value={value}
        onChange={onChange}
        options={WORKOUT_CATEGORIES.map((c) => ({ value: c, label: `${CATEGORY_META[c].icon} ${t(`training.categories.${c}`)}` }))}
      />
    </div>
  );
}

const PAGE = 60;

/** Everything that was done, newest first. Also the way to entries that are hard to hit on the track. */
export function HistoryDialog({
  logs,
  memberById,
  showPerson,
  today,
  onOpen,
  onClose,
}: {
  logs: WorkoutLog[];
  memberById: Map<string, Member>;
  showPerson: boolean;
  today: Date;
  onOpen: (log: WorkoutLog) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt - a.loggedAt);
  const months = new Map<string, WorkoutLog[]>();
  for (const log of sorted.slice(0, shown)) {
    const month = log.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), log]);
  }
  return (
    <Modal onClose={onClose} label={t('training.historyBtn')}>
      <div className="modal event-editor trn-dialog">
        <DialogHead title={t('training.historyBtn')} onClose={onClose} />
        <div className="event-editor-body">
          {!sorted.length && <p className="muted">{t('training.historyEmpty')}</p>}
          {[...months].map(([month, list]) => (
            <section key={month} className="trn-month">
              <h3>{fmt(parseYmd(`${month}-01`), { month: 'long', year: 'numeric' })}</h3>
              {list.map((log) => {
                const member = showPerson && log.memberId ? memberById.get(log.memberId) : undefined;
                return (
                  <button key={log.id} type="button" className="trn-row" onClick={() => onOpen(log)}>
                    <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
                      {CATEGORY_META[log.category].icon}
                    </span>
                    <span className="trn-row-copy">
                      <strong>{log.title}</strong>
                      <small>
                        {dayName(log.date, today)} · {facts(log)}
                      </small>
                    </span>
                    {member && <Avatar member={member} size={28} ring={false} />}
                  </button>
                );
              })}
            </section>
          ))}
          {sorted.length > shown && (
            <button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>
              {t('training.showMore')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** What everyone has set out to do. Opens the editor in the same place. */
export function PlansDialog({
  plan,
  memberById,
  onOpen,
  onAdd,
  onClose,
}: {
  plan: WorkoutPlanItem[];
  memberById: Map<string, Member>;
  onOpen: (item: WorkoutPlanItem) => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} label={t('training.plansBtn')}>
      <div className="modal event-editor trn-dialog">
        <DialogHead title={t('training.plansBtn')} onClose={onClose} />
        <div className="event-editor-body">
          {!plan.length && <p className="muted">{t('training.plansEmpty')}</p>}
          {plan.map((item) => {
            const member = item.memberId ? memberById.get(item.memberId) : undefined;
            return (
              <button key={item.id} type="button" className={`trn-row ${item.active ? '' : 'is-off'}`} onClick={() => onOpen(item)}>
                <span className="hw-tile hw-tile--sm hw-tile--obj" aria-hidden>
                  {CATEGORY_META[item.category].icon}
                </span>
                <span className="trn-row-copy">
                  <strong>{item.title}</strong>
                  <small>{item.active ? rhythm(item) : t('training.itemPaused')}</small>
                </span>
                {member && <Avatar member={member} size={28} ring={false} />}
              </button>
            );
          })}
        </div>
        <div className="event-editor-foot">
          <div style={{ flex: 1 }} />
          <button type="button" className="btn primary" onClick={onAdd}>
            {t('training.addPlanBtn')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
