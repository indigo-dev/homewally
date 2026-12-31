import { useState } from 'react';
import { GlyphIcon } from '../components/Icon';
import { useModalClose } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { dayKey, parseYmd } from '../lib/dates';
import { MAX_ANNOUNCEMENT_MS, initialNoteAuthor, upsertFlatshareNote, type FlatshareNote } from '../lib/flatshare';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';
import type { Draft } from './LevelLine';

const hhmm = (time: number) => {
  const d = new Date(time);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const moment = (date: string, time: string) => {
  const d = parseYmd(date);
  const [h, m] = time.split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
};

/** One editor for both: an announcement with a time, or a note without. */
export function NoteEditor({
  initial,
  draft,
  residents,
  onClose,
  onDelete,
  onSaved,
}: {
  initial?: FlatshareNote;
  /** time and direction for a new announcement */
  draft: Draft;
  residents: Member[];
  onClose: () => void;
  onDelete: (id: string) => void;
  onSaved: (id: string) => void;
}) {
  const close = useModalClose(onClose);
  const { deviceMemberId } = useStore();
  const now = useMinute().getTime();
  const time = initial?.level ? { from: initial.from!, to: initial.to!, level: initial.level } : draft;
  const [authorId, setAuthorId] = useState(() => initialNoteAuthor(initial, deviceMemberId, residents));
  const [text, setText] = useState(initial?.text ?? '');
  const [pinned, setPinned] = useState(!!initial?.pinned);
  const [kind, setKind] = useState<Draft['level'] | 'note'>(initial && !initial.level ? 'note' : time.level);
  const [from, setFrom] = useState({ date: dayKey(new Date(time.from)), time: hhmm(time.from) });
  const [to, setTo] = useState({ date: dayKey(new Date(time.to)), time: hhmm(time.to) });

  const start = from.date && from.time ? moment(from.date, from.time) : NaN;
  const end = to.date && to.time ? moment(to.date, to.time) : NaN;
  const timeError =
    kind === 'note' || (end > start && end - start <= MAX_ANNOUNCEMENT_MS && end > now)
      ? null
      : t(!(end > start) ? 'flatshare.endBeforeStart' : end <= now ? 'flatshare.endPast' : 'flatshare.tooLong');
  /** The end keeps its distance when the beginning moves. */
  const moveStart = (next: typeof from) => {
    setFrom(next);
    if (!next.date || !next.time || !(end > start)) return;
    const moved = moment(next.date, next.time) + end - start;
    setTo({ date: dayKey(new Date(moved)), time: hhmm(moved) });
  };

  return (
    <div className="modal event-editor wg-editor">
      <div className="event-editor-head">
        <h2>{t(initial ? 'flatshare.editNoteTitle' : 'flatshare.newNoteTitle')}</h2>
        <button type="button" className="icon-btn" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </div>
      <div className="event-editor-body">
        <OptionGroup
          label={t('flatshare.kindLabel')}
          value={kind}
          options={(['quiet', 'loud', 'note'] as const).map((value) => ({ value, label: t(`flatshare.level.${value}`) }))}
          onChange={setKind}
        />
        <label className="event-field">
          <span>{t('flatshare.noteTextLabel')}</span>
          <textarea
            rows={kind === 'note' ? 4 : 2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t(`flatshare.textPlaceholder.${kind}`)}
            autoFocus={!initial}
          />
        </label>
        {kind !== 'note' && (
          <>
            <div className="wg-times">
              <label className="event-field">
                <span>{t('flatshare.from')}</span>
                <input type="date" value={from.date} onChange={(e) => moveStart({ ...from, date: e.target.value })} />
              </label>
              <label className="event-field">
                <span>{t('flatshare.fromTime')}</span>
                <input type="time" value={from.time} onChange={(e) => moveStart({ ...from, time: e.target.value })} />
              </label>
              <label className="event-field">
                <span>{t('flatshare.to')}</span>
                <input type="date" value={to.date} min={from.date} onChange={(e) => setTo({ ...to, date: e.target.value })} />
              </label>
              <label className="event-field">
                <span>{t('flatshare.toTime')}</span>
                <input type="time" value={to.time} onChange={(e) => setTo({ ...to, time: e.target.value })} />
              </label>
            </div>
            <p className="wg-hint" role="status">
              {timeError}
            </p>
          </>
        )}
        {residents.length > 0 && (
          <div className="event-field">
            <span>{t('flatshare.noteAuthorLabel')}</span>
            <PersonPicker
              mode="single"
              label={t('flatshare.noteAuthorLabel')}
              members={residents}
              value={authorId}
              onChange={setAuthorId}
              allOption={{ label: t('common.all') }}
            />
          </div>
        )}
        {kind === 'note' && (
          <label className="wg-pin-check">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            {t('flatshare.notePinLabel')}
          </label>
        )}
      </div>
      <div className="event-editor-foot">
        {initial && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              onDelete(initial.id);
              close();
            }}
          >
            {t('common.delete')}
          </button>
        )}
        <button type="button" className="btn" onClick={close}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!text.trim() || !!timeError}
          onClick={() => {
            const id = upsertFlatshareNote({
              id: initial?.id,
              createdAt: initial?.createdAt,
              text,
              color: initial?.color ?? 'amber',
              authorId: authorId ?? undefined,
              pinned: kind === 'note' && pinned,
              ...(kind === 'note' ? {} : { from: start, to: end, level: kind }),
            });
            playSound('eventSaved');
            haptic('tap');
            if (id) onSaved(id);
            close();
          }}
        >
          {t('common.save')}
        </button>
      </div>
    </div>
  );
}
