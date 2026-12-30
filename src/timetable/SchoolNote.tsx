import { useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { addDays, dayKey, daysBetweenYmd, fmt, parseYmd } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor } from '../lib/school';
import { useSchoolExtras } from '../lib/schoolExtras';
import { recentSubjects, subjectDates } from '../lib/schoolOverview';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';
import { dayLabel, Dialog } from './SchoolTaskDialogs';

type EntryKind = 'homework' | 'exam' | 'presentation';

export interface NoteDraft {
  memberId?: string;
  subjectId?: string;
  date?: string;
}

export interface SavedNote {
  id: string;
  kind: EntryKind;
  title: string;
  color?: string;
  /** where the note was on the screen, so that it can fly into the book from there */
  from?: DOMRect;
}

/** What homework usually is. Each template has a word and the numbers that go with it; "free" is plain text. */
const TEMPLATES = {
  book: ['page', 'number'],
  sheet: ['number'],
  vocab: ['page'],
  reading: ['page'],
  free: [],
} as const satisfies Record<string, readonly ('page' | 'number')[]>;
type Template = keyof typeof TEMPLATES;
const TEMPLATE_IDS = Object.keys(TEMPLATES) as Template[];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '–', ',', 'a', 'b', 'c'];
/** An exam is rarely announced for the very next lesson. */
const EXAM_LEAD_DAYS = 6;

/** A note for the homework book: subject, what to do, done. The timetable knows until when. */
export function SchoolNote({
  kids,
  initial,
  now,
  offOn,
  onSaved,
  onClose,
}: {
  kids: Member[];
  initial: NoteDraft;
  now: Date;
  offOn: (kid: Member, date: Date) => string | undefined;
  onSaved: (note: SavedNote) => void;
  onClose: () => void;
}) {
  const { school, paint } = useStore();
  const { addExam, addHomework, dayOverrides } = useSchoolExtras();
  const [kind, setKind] = useState<EntryKind>('homework');
  const [memberId, setMemberId] = useState(initial.memberId ?? kids[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState(initial.subjectId ?? '');
  const [picked, setPicked] = useState(initial.date ?? null);
  const [template, setTemplate] = useState<Template>('book');
  const [values, setValues] = useState(['', '']);
  const [active, setActive] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  /** 0: subjects just had, 1: all of the timetable, 2: every subject there is */
  const [range, setRange] = useState(0);
  const [saved, setSaved] = useState({ count: 0, title: '' });
  const slip = useRef<HTMLDivElement>(null);

  const today = dayKey(now);
  const kid = kids.find((k) => k.id === memberId) ?? kids[0];
  const isOff = (date: Date) => offOn(kid, date) !== undefined;
  const subjects = subjectMap(school, paint);
  const subject = subjectId ? subjects.get(subjectId) : undefined;

  const recent = recentSubjects(kid, now, isOff, dayOverrides);
  const all = kid.timetable ? subjectsFor(kid.timetable.schoolType, school, paint) : [...subjects.values()];
  const own = new Set([...(kid.timetable?.cells ?? []), ...(kid.timetable?.cellsB ?? [])].flat());
  const taught = all.filter((s) => own.has(s.id));
  const steps = [recent ? recent.ids.flatMap((id) => subjects.get(id) ?? []) : [], taught, all].filter(
    (list, i, lists) => list.length > (lists[i - 1]?.length ?? 0),
  );
  const level = Math.min(range, steps.length - 1);
  const offered = steps[level] ?? all;
  const shown = subject && !offered.some((s) => s.id === subject.id) ? [subject, ...offered] : offered;

  const dates = subjectDates(kid, subjectId || undefined, now, isOff, dayOverrides);
  const tomorrow = dayKey(addDays(now, 1));
  const usual =
    kind === 'homework'
      ? dates[0]
      : (dates.find((d) => daysBetweenYmd(today, d) >= EXAM_LEAD_DAYS) ?? dayKey(addDays(now, EXAM_LEAD_DAYS + 1)));
  const date = picked ?? usual ?? tomorrow;
  const earlier = dates.filter((d) => d < date).at(-1);
  const later = dates.find((d) => d > date);

  const holes: readonly ('page' | 'number')[] = kind === 'homework' ? TEMPLATES[template] : [];
  const word = template === 'book' || template === 'free' ? '' : t(`schoolNote.templates.${template}`);
  const freeText = kind !== 'homework' || template === 'free';

  const compose = () => {
    const typed = text.trim();
    if (kind !== 'homework') {
      if (!subject) return typed;
      if (!typed) return subject.name;
      return typed.toLowerCase().includes(subject.name.toLowerCase()) ? typed : `${subject.name}: ${typed}`;
    }
    if (template === 'free') return typed;
    const numbers = holes.flatMap((hole, i) => (values[i].trim() ? t(`schoolNote.${hole}Value`, { value: values[i].trim() }) : []));
    return [word, ...numbers].filter(Boolean).join(' ');
  };

  const save = (more: boolean) => {
    const title = compose();
    if (!title) {
      setError(t(freeText ? 'schoolNote.missingText' : 'schoolNote.missingNumber'));
      haptic('tap');
      return;
    }
    const base = { title, memberId: memberId || undefined, subjectId: subjectId || undefined };
    const entry = kind === 'homework' ? addHomework({ ...base, dueDate: date, showInCalendar: true }) : addExam({ ...base, date, kind });
    playSound('eventSaved');
    haptic('match');
    if (!more) {
      onSaved({ id: entry.id, kind, title, color: subject?.color, from: slip.current?.getBoundingClientRect() });
      return;
    }
    setSaved((s) => ({ count: s.count + 1, title }));
    setSubjectId('');
    setPicked(null);
    setTemplate('book');
    setValues(['', '']);
    setActive(0);
    setText('');
  };

  const write = (next: string) => {
    setError('');
    setValues((v) => v.map((old, i) => (i === active ? next.slice(0, 14) : old)));
  };
  const chooseTemplate = (id: Template) => {
    haptic('tap');
    setTemplate(id);
    setValues(['', '']);
    setActive(0);
    setError('');
  };

  return (
    <Dialog
      title={t('schoolNote.title')}
      onClose={onClose}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        save(false);
      }}
      foot={
        <>
          <button type="button" className="btn" onClick={() => save(true)}>
            {t('schoolNote.more')}
          </button>
          <p className={`so-note-status ${error ? 'error' : ''}`} aria-live="polite">
            {error || (saved.count > 0 && t('schoolNote.saved', { title: saved.title }))}
          </p>
          <button type="submit" className="btn primary">
            {t('schoolNote.save')}
          </button>
        </>
      }
    >
      <OptionGroup<EntryKind>
        label={t('schoolOverview.kind')}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setPicked(null);
          setError('');
        }}
        options={[
          { value: 'homework', label: t('schoolOverview.homework') },
          { value: 'exam', label: t('schoolExtras.exam') },
          { value: 'presentation', label: t('schoolExtras.presentation') },
        ]}
      />
      {kids.length > 1 && (
        <div className="sx-kid-pills" role="group" aria-label={t('timetable.kids')}>
          {[...kids, null].map((k) => (
            <button
              key={k?.id ?? 'all'}
              type="button"
              className={`chip ${memberId === (k?.id ?? '') ? 'on' : 'off'}`}
              aria-pressed={memberId === (k?.id ?? '')}
              onClick={() => {
                setMemberId(k?.id ?? '');
                setPicked(null);
                setRange(0);
              }}
            >
              {k && <Avatar member={k} size={22} ring={false} />}
              {k ? k.name : t('schoolExtras.forAllKids')}
            </button>
          ))}
        </div>
      )}
      <div className="field">
        <span>
          {level > 0 || !recent
            ? t('schoolExtras.subjectLabel')
            : recent.date === today
              ? t('schoolNote.hadToday')
              : t('schoolNote.hadLast', { day: fmt(parseYmd(recent.date), { weekday: 'long' }) })}
        </span>
        <div className="so-subjects">
          {shown.map((s) => (
            <button
              key={s.id}
              type="button"
              className="so-subject"
              aria-pressed={s.id === subjectId}
              style={{ '--c': s.color } as CSSProperties}
              onClick={() => {
                haptic('tap');
                setSubjectId(s.id === subjectId ? '' : s.id);
                setPicked(null);
                setError('');
              }}
            >
              {s.name}
            </button>
          ))}
          {level < steps.length - 1 && (
            <button type="button" className="btn ghost" onClick={() => setRange(level + 1)}>
              {t('schoolOverview.moreSubjects')}
            </button>
          )}
        </div>
      </div>

      <div ref={slip} key={saved.count} className="so-slip" style={{ '--c': subject?.color ?? 'var(--muted)' } as CSSProperties}>
        {kind === 'homework' && (
          <div className="so-templates" role="group" aria-label={t('schoolNote.what')}>
            {TEMPLATE_IDS.map((id) => (
              <button key={id} type="button" aria-pressed={template === id} onClick={() => chooseTemplate(id)}>
                {t(`schoolNote.templates.${id}`)}
              </button>
            ))}
          </div>
        )}
        {freeText ? (
          <input
            type="text"
            className="so-slip-text"
            aria-label={t('schoolNote.what')}
            autoFocus={kind === 'homework'}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            placeholder={t(
              kind === 'homework'
                ? 'schoolNote.freePlaceholder'
                : kind === 'exam'
                  ? 'schoolExtras.examTitlePlaceholder'
                  : 'schoolExtras.presTitlePlaceholder',
            )}
          />
        ) : (
          <>
            <div className="so-slip-line">
              {word && <strong>{word}</strong>}
              {holes.map((hole, i) => (
                <label key={`${template}-${hole}`} className={active === i ? 'on' : ''}>
                  <span>{t(`schoolNote.${hole}Short`)}</span>
                  {/* The big keys below replace the on-screen keyboard; a real keyboard works as well. */}
                  <input
                    type="text"
                    inputMode="none"
                    autoComplete="off"
                    aria-label={t(`schoolNote.${hole}`)}
                    autoFocus={i === 0}
                    value={values[i]}
                    size={Math.max(3, values[i].length)}
                    onFocus={() => setActive(i)}
                    onClick={() => setActive(i)}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
              ))}
            </div>
            <div className="so-keys" role="group" aria-label={t('schoolNote.keys')}>
              {KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => {
                    haptic('tap');
                    write(values[active] + key);
                  }}
                >
                  {key}
                </button>
              ))}
              <button
                type="button"
                aria-label={t('schoolNote.erase')}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  haptic('tap');
                  write(values[active].slice(0, -1));
                }}
              >
                ⌫
              </button>
            </div>
          </>
        )}
        <div className="so-due">
          <button
            type="button"
            className="icon-btn"
            aria-label={t('schoolNote.earlier')}
            disabled={!earlier}
            onClick={() => setPicked(earlier ?? null)}
          >
            <GlyphIcon glyph="‹" name="wappLeft" />
          </button>
          <span className="so-due-text" aria-live="polite">
            <strong>
              {t(kind === 'homework' ? 'schoolNote.until' : 'schoolNote.on', {
                day: daysBetweenYmd(today, date) < 2 ? dayLabel(date, today).toLocaleLowerCase() : dayLabel(date, today),
              })}
            </strong>
            <span className="muted small">
              {subject && dates.length > 0 && (kind === 'homework' || !dates.includes(date))
                ? t(date === dates[0] ? 'schoolNote.nextLesson' : dates.includes(date) ? 'schoolNote.laterLesson' : 'schoolNote.noLesson', {
                    subject: subject.name,
                  })
                : fmt(parseYmd(date), { weekday: 'long', day: 'numeric', month: 'long' })}
            </span>
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('schoolNote.later')}
            disabled={!later}
            onClick={() => setPicked(later ?? null)}
          >
            <GlyphIcon glyph="›" name="wappRight" />
          </button>
          <input
            type="date"
            aria-label={t('schoolNote.otherDay')}
            value={date}
            min={today}
            onChange={(e) => e.target.value && setPicked(e.target.value)}
          />
        </div>
      </div>
    </Dialog>
  );
}
