import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type Ref } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t } from '../i18n';
import { dayKey, daysBetweenYmd, fmt, fmtHHMM, parseYmd, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { minutes, schoolHours } from '../lib/school';
import { schoolDayText } from '../lib/schoolDay';
import {
  isSchoolFeatureEnabled,
  setSchoolFeatureEnabled,
  teachersForSubject,
  useSchoolExtras,
  useSchoolSettings,
  type SchoolExam,
  type SchoolHomework,
} from '../lib/schoolExtras';
import {
  bandAxis,
  placeCards,
  schoolAgenda,
  schoolBand,
  stepSchoolDay,
  type AgendaEntry,
  type AgendaGroup,
  type BandLesson,
  type SchoolBand,
} from '../lib/schoolOverview';
import { playSound } from '../lib/sounds';
import { CHECK_OFF_MS, useCheckOff } from '../lib/useCheckOff';
import { useLifeSign } from '../lib/useLifeSign';
import { useSchoolDays } from '../lib/useSchoolDays';
import type { DayMarks, Member, Subject } from '../types';
import { SchoolPackList } from './SchoolExtrasPanels';
import { SchoolNote, type NoteDraft, type SavedNote } from './SchoolNote';
import { dayLabel, SchoolEntryDetail, SchoolHistory } from './SchoolTaskDialogs';
import './school-overview.css';

const CARD_GAP = 12;
const LINK_HEIGHT = 30;
/** Below this width the day runs from top to bottom. */
const COLUMN_WIDTH = 540;

const stillLife = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Lets the checked thing glide into the school bag, if both are on screen. Purely decorative. */
function flyIntoBag(from: Element) {
  const text = from.querySelector('.so-item-title');
  const bag = document.querySelector('.so-bag-icon');
  if (!text || !bag || stillLife()) return;
  const a = text.getBoundingClientRect();
  const b = bag.getBoundingClientRect();
  if (b.top < 0 || b.bottom > window.innerHeight) return;
  const chip = document.createElement('span');
  chip.className = 'so-fly';
  chip.textContent = text.textContent;
  chip.setAttribute('aria-hidden', 'true');
  chip.style.left = `${a.left}px`;
  chip.style.top = `${a.top}px`;
  document.body.append(chip);
  const dx = b.left + b.width / 2 - a.left - chip.offsetWidth / 2;
  const dy = b.top + b.height * 0.3 - a.top - chip.offsetHeight / 2;
  // Up a little first, then down into the open bag. Lands when the check is stored.
  const flight = chip.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${Math.min(dy * 0.3, 0) - 26}px) scale(0.95)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.4 },
    ],
    { duration: CHECK_OFF_MS, easing: 'cubic-bezier(0.45, 0, 0.6, 1)' },
  );
  flight.onfinish = flight.oncancel = () => chip.remove();
}

/** The finished note flies from the dialog into its row of the homework book. */
function flyIntoBook({ id, title, color, from }: SavedNote) {
  const row = document.querySelector<HTMLElement>(`[data-entry="${CSS.escape(id)}"]`);
  if (!row || !from || stillLife()) return;
  const list = row.closest('.so-agenda');
  if (list && list.scrollHeight > list.clientHeight) row.scrollIntoView({ block: 'nearest' });
  const to = row.getBoundingClientRect();
  // On the phone the book is further down: a toast tells the rest.
  if (to.top < 0 || to.bottom > window.innerHeight) return;
  const note = document.createElement('span');
  note.className = 'so-fly note';
  note.textContent = title;
  note.setAttribute('aria-hidden', 'true');
  note.style.setProperty('--c', color ?? 'var(--muted)');
  note.style.left = `${from.left + from.width / 2 - to.width / 2}px`;
  note.style.top = `${from.top + from.height / 2 - to.height / 2}px`;
  note.style.width = `${to.width}px`;
  note.style.height = `${to.height}px`;
  document.body.append(note);
  const dx = to.left - from.left - from.width / 2 + to.width / 2;
  const dy = to.top - from.top - from.height / 2 + to.height / 2;
  const flight = note.animate(
    [
      { transform: 'scale(1.5, 2)', opacity: 0.9 },
      { transform: `translate(${dx * 0.55}px, ${Math.min(dy * 0.4, dy) - 40}px) rotate(5deg) scale(1.15)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px)`, opacity: 1 },
    ],
    { duration: 620, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' },
  );
  flight.onfinish = flight.oncancel = () => note.remove();
  row.animate([{ opacity: 0 }, { opacity: 0, offset: 0.92 }, { opacity: 1 }], { duration: 660 });
}

type EntryRef = Pick<AgendaEntry, 'type' | 'id'>;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      setWidth(Math.floor(el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function SchoolOverview({
  kids,
  marks,
  dialog,
  onDialog,
  onSelectKid,
  onOpenSubjects,
}: {
  kids: Member[];
  marks: Map<string, DayMarks>;
  /** opened from the toolbar */
  dialog: 'new' | 'history' | null;
  onDialog: (next: null) => void;
  onSelectKid: (id: string) => void;
  onOpenSubjects?: () => void;
}) {
  const { feed, now, offOn, current, schoolToday, nextSchoolDate, subjects } = useSchoolDays(kids, marks);
  const { settings } = useSchoolSettings();
  const extras = useSchoolExtras();
  const { homework, exams, packHints, packChecked, dayOverrides, teachers, toggleHomework, togglePackChecked } = extras;
  const tasksOn = isSchoolFeatureEnabled(settings, 'tasks');
  const packOn = isSchoolFeatureEnabled(settings, 'pack');
  const { trigger, isCompleting } = useCheckOff();
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [detail, setDetail] = useState<EntryRef | null>(null);
  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const [landed, setLanded] = useState<SavedNote | null>(null);
  const [checked, setChecked] = useState(false);
  const [packList, setPackList] = useState(false);
  const [stageRef, width] = useWidth();
  const [backwards, setBackwards] = useState(false);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!landed) return;
    flyIntoBook(landed);
    const timer = window.setTimeout(() => setLanded(null), 6000);
    return () => window.clearTimeout(timer);
  }, [landed]);

  const today = dayKey(now);
  const todayDate = startOfDay(now);
  // As long as someone still has lessons today, today counts. Afterwards the next school day moves up.
  const upcoming = kids.flatMap((kid) => nextSchoolDate(kid) ?? []).sort((a, b) => a.getTime() - b.getTime())[0];
  const autoDate = kids.some(schoolToday) ? now : (upcoming ?? now);
  const auto = dayKey(autoDate);
  const ymd = picked ?? auto;
  const date = parseYmd(ymd);
  const ahead = daysBetweenYmd(today, ymd);

  const bands = kids.map((kid) => {
    const day = parseYmd(ymd);
    return schoolBand(kid, day, offOn(kid, day), {
      homework: tasksOn ? homework : [],
      exams: tasksOn ? exams : [],
      packHints: packOn ? packHints : {},
      packChecked,
      dayOverrides,
    });
  });
  const groups = tasksOn ? schoolAgenda(kids, { homework, exams }, today) : [];

  const hasSchool = (day: Date) =>
    kids.some((kid) => offOn(kid, day) === undefined && Boolean(schoolHours(kid.timetable!, day.getDay() - 1, day)));
  const previous = stepSchoolDay(date, -1, hasSchool, Math.max(0, Math.min(63, daysBetweenYmd(today, ymd))));
  const next = stepSchoolDay(date, 1, hasSchool);
  const show = (day: string | null) => {
    setBackwards((day ?? auto) < ymd);
    setPicked(day === auto ? null : day);
    setFocus(null);
  };
  const go = (day?: Date) => {
    if (!day) return;
    haptic('tap');
    show(dayKey(day));
  };

  const single = kids.length === 1;
  const live = ymd === today;
  const minute = live ? now.getHours() * 60 + now.getMinutes() : null;
  const axis = bandAxis(bands);

  const checkHomework = (hw: SchoolHomework) => {
    if (!hw.done) {
      setChecked(true);
      trigger(hw.id, () => toggleHomework(hw.id));
      return;
    }
    toggleHomework(hw.id);
    playSound('shopPop');
    haptic('tap');
  };
  const checkPack = (kid: Member, subjectId: string, done: boolean, from: Element) => {
    const commit = () => togglePackChecked(kid.id, ymd, subjectId, todayDate);
    if (!done) {
      if (!isCompleting(`${kid.id}|${ymd}|${subjectId}`)) flyIntoBag(from);
      trigger(`${kid.id}|${ymd}|${subjectId}`, commit);
      return;
    }
    commit();
    playSound('shopPop');
    haptic('tap');
  };

  const examNote = (exam: SchoolExam) => {
    const sessions = exam.studyPlan?.sessions ?? [];
    if (sessions.length) return t('schoolOverview.studied', { done: sessions.filter((s) => s.done).length, total: sessions.length });
    if (exam.kind === 'presentation') {
      const steps = Object.values(exam.presentationSteps ?? {});
      return t('schoolOverview.prepared', { done: steps.filter(Boolean).length, total: 4 });
    }
    return exam.notes;
  };

  const attachments = (
    kid: Member,
    { homework: hws, exams: exs }: { homework: SchoolHomework[]; exams: SchoolExam[] },
    lesson?: BandLesson,
  ) => (
    <>
      {exs.map((exam) => {
        const note = examNote(exam);
        return (
          <button key={exam.id} type="button" className="so-exam" onClick={() => setDetail({ type: 'exam', id: exam.id })}>
            <span className="so-kind">{exam.kind === 'presentation' ? t('schoolExtras.presentation') : t('schoolExtras.exam')}</span>
            <strong>{exam.title}</strong>
            {note && <span className="muted small">{note}</span>}
          </button>
        );
      })}
      {hws.map((hw) => {
        const done = hw.done || isCompleting(hw.id);
        return (
          <div key={hw.id} className={`so-item ${done ? 'is-done' : ''}`}>
            <button
              type="button"
              className="so-check"
              aria-pressed={done}
              aria-label={`${hw.title} · ${done ? t('common.done') : t('schoolExtras.markDone')}`}
              onClick={() => checkHomework(hw)}
            />
            <button type="button" className="so-item-text" onClick={() => setDetail({ type: 'homework', id: hw.id })}>
              <span className="so-kind">{t('schoolOverview.homework')}</span>
              <span className="so-item-title">{hw.title}</span>
            </button>
          </div>
        );
      })}
      {lesson?.pack && packItem(kid, lesson.id, lesson.pack)}
    </>
  );
  const packItem = (kid: Member, subjectId: string, hint: string) => {
    const stored = packChecked?.[`${kid.id}|${ymd}`]?.includes(subjectId) ?? false;
    const done = stored || isCompleting(`${kid.id}|${ymd}|${subjectId}`);
    return (
      <button
        type="button"
        className={`so-item so-pack ${done ? 'is-done' : ''}`}
        aria-pressed={done}
        onClick={(e) => checkPack(kid, subjectId, stored, e.currentTarget)}
      >
        <span className="so-check" aria-hidden />
        <span className="so-item-text">
          <span className="so-kind">{t('schoolOverview.packing')}</span>
          <span className="so-item-title">{hint}</span>
        </span>
      </button>
    );
  };

  const toggleFocus = (id: string) => {
    haptic('tap');
    setFocus((cur) => (cur === id ? null : id));
  };
  const dim = (subjectId?: string) => (focus && subjectId !== focus ? 'is-dim' : '');

  return (
    <main className={`so-view ${tasksOn ? '' : 'solo'}`} data-vt-section>
      {feed}
      <div
        className="so-stage"
        ref={stageRef}
        onPointerDown={(e: PointerEvent) => {
          swipe.current = e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
        }}
        onPointerUp={(e: PointerEvent) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start || start.id !== e.pointerId) return;
          const dx = e.clientX - start.x;
          if (Math.abs(dx) < 70 || Math.abs(e.clientY - start.y) > 50) return;
          go(dx < 0 ? next : previous);
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        <header className="so-head">
          <div className="so-title">
            <h2>{dayLabel(ymd, today)}</h2>
            <span className="muted">
              {/* the heading already names the weekday from the day after tomorrow on */}
              {fmt(date, { ...(ahead > 1 || ahead < -1 ? {} : { weekday: 'long' }), day: 'numeric', month: 'long' })}
            </span>
          </div>
          <div className="so-nav">
            <button
              type="button"
              className="icon-btn"
              aria-label={t('schoolOverview.previousDay')}
              disabled={!previous}
              onClick={() => go(previous)}
            >
              <GlyphIcon glyph="‹" name="wappLeft" />
            </button>
            <button type="button" className="icon-btn" aria-label={t('schoolOverview.nextDay')} disabled={!next} onClick={() => go(next)}>
              <GlyphIcon glyph="›" name="wappRight" />
            </button>
          </div>
          {picked !== null && picked !== auto && (
            <button type="button" className="btn small so-back" onClick={() => show(null)}>
              {dayLabel(auto, today)}
            </button>
          )}
          {single && bands[0].end && (
            <div className="so-end">
              <strong>{fmtHHMM(bands[0].end)}</strong>
              <span className="muted">{t('schoolOverview.schoolEnd')}</span>
            </div>
          )}
        </header>

        <div className={`so-days ${backwards ? 'back' : ''}`} key={ymd}>
          {single ? (
            <SingleDay
              band={bands[0]}
              axis={axis}
              minute={minute}
              width={width}
              focus={focus}
              dim={dim}
              onFocus={toggleFocus}
              subjects={subjects}
              roomFor={(id) => bands[0].kid.timetable?.subjectRooms?.[id] ?? teachersForSubject(teachers, kids[0].id, id)[0]?.room}
              status={live ? schoolDayText(current[0], subjects).title : undefined}
              attachments={(part, lesson) => attachments(kids[0], part, lesson)}
            />
          ) : (
            bands.map((band, i) => (
              <section key={band.kid.id} className="so-kid" style={{ '--kid': band.kid.color } as CSSProperties}>
                <button type="button" className="so-kid-head" onClick={() => onSelectKid(band.kid.id)}>
                  <Avatar member={band.kid} size={32} ring={false} />
                  <strong>{band.kid.name}</strong>
                  <span className="muted so-kid-status">
                    {band.note ?? (live && band.lessons.length ? schoolDayText(current[i], subjects).title : '')}
                  </span>
                  {band.end && (
                    <span className="so-kid-end">
                      <span className="muted">{t('schoolOverview.schoolEnd')}</span> <strong>{fmtHHMM(band.end)}</strong>
                    </span>
                  )}
                  <GlyphIcon glyph="›" name="wappRight" />
                </button>
                {band.lessons.length && axis ? (
                  <Band band={band} axis={axis} minute={minute} width={width - 38} subjects={subjects} compact />
                ) : (
                  <p className="muted so-free">{band.off ?? t('schoolOverview.noLessons')}</p>
                )}
                <div className="so-strip">
                  {band.lessons.map((lesson) => (
                    <Linked key={lesson.start + lesson.id + lesson.cancelled} color={subjects.get(lesson.id)?.color}>
                      {hasAttachment(lesson) && attachments(band.kid, lesson, lesson)}
                    </Linked>
                  ))}
                  {attachments(band.kid, band.loose)}
                </div>
              </section>
            ))
          )}
        </div>

        {single && focus && (
          <FocusBar
            subject={subjects.get(focus)}
            teacher={teachersForSubject(teachers, kids[0].id, focus)[0]?.name}
            room={kids[0].timetable?.subjectRooms?.[focus] ?? teachersForSubject(teachers, kids[0].id, focus)[0]?.room}
            onAdd={tasksOn ? () => setDraft({ memberId: kids[0].id, subjectId: focus, date: ymd > today ? ymd : undefined }) : undefined}
            onOpen={onOpenSubjects}
          />
        )}
        {packOn && single && bands[0].lessons.some((l) => !l.cancelled) && <Bag band={bands[0]} onOpen={() => setPackList(true)} />}
        {!tasksOn && (
          <button type="button" className="btn ghost so-enable" onClick={() => setSchoolFeatureEnabled('tasks', true)}>
            {t('schoolOverview.enableTasks')}
          </button>
        )}
      </div>

      {tasksOn && (
        <aside className="so-rail">
          <h3>{t('schoolOverview.agenda')}</h3>
          {!groups.some((g) => g.entries.some((e) => e.type === 'homework')) && (
            <BookClosed closing={checked} schoolAhead={kids.some(schoolToday)} />
          )}
          <Agenda
            groups={groups}
            today={today}
            selected={ymd}
            focus={focus}
            kids={kids}
            subjects={subjects}
            isCompleting={isCompleting}
            onCheck={checkHomework}
            onSelect={(entry) => {
              haptic('tap');
              show(entry.date);
              const id = entry.item.subjectId;
              setFocus(single && id ? id : null);
            }}
          />
        </aside>
      )}

      {detail && <SchoolEntryDetail entry={detail} onClose={() => setDetail(null)} />}
      {(draft || dialog === 'new') && (
        <SchoolNote
          kids={kids}
          initial={draft ?? {}}
          now={now}
          offOn={offOn}
          onSaved={(note) => {
            setLanded(note);
            setDraft(null);
            onDialog(null);
          }}
          onClose={() => {
            setDraft(null);
            onDialog(null);
          }}
        />
      )}
      {landed && (
        <OverlayToast
          onClose={() => setLanded(null)}
          action={
            landed.kind !== 'homework' && (
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  setDetail({ type: 'exam', id: landed.id });
                  setLanded(null);
                }}
              >
                {t('schoolNote.prepare')}
              </button>
            )
          }
        >
          {t('schoolNote.saved', { title: landed.title })}
        </OverlayToast>
      )}
      {dialog === 'history' && <SchoolHistory kids={kids} onClose={() => onDialog(null)} />}
      {packList && (
        <Modal onClose={() => setPackList(false)} label={t('schoolOverview.packList')}>
          <div className="modal event-editor so-dialog">
            <div className="event-editor-head">
              <h2>{t('schoolOverview.packList')}</h2>
              <button type="button" className="icon-btn" onClick={() => setPackList(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <SchoolPackList kids={kids} dateFor={() => date} />
            </div>
            <div className="event-editor-foot">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => setPackList(false)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}

const hasAttachment = (part: { homework: unknown[]; exams: unknown[]; pack?: string }) =>
  part.homework.length > 0 || part.exams.length > 0 || Boolean(part.pack);

function Linked({ color, children }: { color?: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="so-linked" style={{ '--c': color ?? 'var(--line-strong)' } as CSSProperties}>
      {children}
    </div>
  );
}

const share = (value: number, axis: { from: number; to: number }) => ((value - axis.from) / (axis.to - axis.from)) * 100;

/** The school day as a band: every lesson as long as it lasts. */
function Band({
  band,
  axis,
  minute,
  width,
  subjects,
  compact,
  dim,
  focus,
  onFocus,
  roomFor,
}: {
  band: SchoolBand;
  axis: { from: number; to: number };
  minute: number | null;
  /** width of the whole band in px */
  width: number;
  subjects: Map<string, Subject>;
  compact?: boolean;
  dim?: (id: string) => string;
  focus?: string | null;
  onFocus?: (id: string) => void;
  roomFor?: (id: string) => string | undefined;
}) {
  const teaching = minute !== null && band.lessons.some((l) => !l.cancelled && minutes(l.start) <= minute && minute < minutes(l.end));
  const nowAt = minute !== null && minute >= axis.from && minute <= axis.to ? share(minute, axis) : null;
  return (
    <div className={`so-band ${compact ? 'compact' : ''}`}>
      {band.lessons.map((lesson) => {
        const subject = subjects.get(lesson.id);
        const from = minutes(lesson.start);
        const to = minutes(lesson.end);
        const running = minute !== null && !lesson.cancelled && from <= minute && minute < to;
        const past = minute !== null && to <= minute;
        const room = roomFor?.(lesson.id);
        const name = subject?.name ?? lesson.id;
        // Short code only where the full name would not fit.
        const fits = name.length * 9.4 + 24 <= ((share(to, axis) - share(from, axis)) / 100) * width;
        const style = {
          '--c': subject?.color ?? 'var(--muted)',
          left: `${share(from, axis)}%`,
          width: `${share(to, axis) - share(from, axis)}%`,
          ...(running ? { '--done': `${((minute - from) / (to - from)) * 100}%` } : {}),
        } as CSSProperties;
        const className = `so-lesson ${running ? 'now' : ''} ${past ? 'past' : ''} ${lesson.cancelled ? 'cancelled' : ''} ${dim?.(lesson.id) ?? ''}`;
        const content = (
          <span className="so-lesson-in">
            <strong>{fits ? name : (subject?.short ?? name.slice(0, 3))}</strong>
            {!compact && (
              <span className="so-lesson-meta">
                {lesson.cancelled ? t('schoolOverview.cancelled') : fmtHHMM(lesson.start)}
                {room && !lesson.cancelled && <span className="so-room"> · {room}</span>}
              </span>
            )}
          </span>
        );
        return onFocus && !lesson.cancelled ? (
          <button
            key={`${lesson.first}-${lesson.id}`}
            type="button"
            className={className}
            style={style}
            aria-pressed={focus === lesson.id}
            aria-label={`${name}, ${fmtHHMM(lesson.start)}`}
            onClick={() => onFocus(lesson.id)}
          >
            {content}
          </button>
        ) : (
          <div key={`${lesson.first}-${lesson.id}`} className={className} style={style} title={name}>
            {content}
          </div>
        );
      })}
      {nowAt !== null && <span className={`so-now ${teaching ? 'pin' : ''}`} style={{ left: `${nowAt}%` }} aria-hidden />}
    </div>
  );
}

function SingleDay({
  band,
  axis,
  minute,
  width,
  focus,
  dim,
  onFocus,
  subjects,
  roomFor,
  status,
  attachments,
}: {
  band: SchoolBand;
  axis: { from: number; to: number } | null;
  minute: number | null;
  width: number;
  focus: string | null;
  dim: (id?: string) => string;
  onFocus: (id: string) => void;
  subjects: Map<string, Subject>;
  roomFor: (id: string) => string | undefined;
  status?: string;
  attachments: (part: { homework: SchoolHomework[]; exams: SchoolExam[] }, lesson?: BandLesson) => ReactNode;
}) {
  const loose = hasAttachment(band.loose);
  const looseCard = loose && (
    <div className="so-card loose">
      <span className="so-card-title muted">{t('schoolOverview.alsoDue')}</span>
      {attachments(band.loose)}
    </div>
  );
  const notes = (band.note || status) && (
    <p className="so-status">
      {band.note && <strong>{band.note}</strong>}
      {status && <span>{status}</span>}
    </p>
  );
  if (!band.lessons.length || !axis)
    return (
      <>
        {notes}
        <div className="so-empty">
          <strong>{band.off ?? t('schoolOverview.noLessons')}</strong>
        </div>
        {looseCard}
      </>
    );

  if (width > 0 && width < COLUMN_WIDTH)
    return (
      <>
        {notes}
        <ol className="so-column">
          {band.lessons.map((lesson) => {
            const subject = subjects.get(lesson.id);
            const running = minute !== null && !lesson.cancelled && minutes(lesson.start) <= minute && minute < minutes(lesson.end);
            const past = minute !== null && minutes(lesson.end) <= minute;
            const room = roomFor(lesson.id);
            const double = lesson.last > lesson.first;
            return (
              <li
                key={`${lesson.first}-${lesson.id}`}
                className={`${running ? 'now' : ''} ${past ? 'past' : ''} ${lesson.cancelled ? 'cancelled' : ''} ${double ? 'double' : ''} ${dim(lesson.id)}`}
                style={{ '--c': subject?.color ?? 'var(--muted)' } as CSSProperties}
              >
                <span className="so-time muted">{fmtHHMM(lesson.start)}</span>
                <div className="so-column-body">
                  <button
                    type="button"
                    className="so-column-lesson"
                    aria-pressed={focus === lesson.id}
                    disabled={lesson.cancelled}
                    onClick={() => onFocus(lesson.id)}
                  >
                    <strong>{subject?.name ?? lesson.id}</strong>
                    <span className="muted">{lesson.cancelled ? t('schoolOverview.cancelled') : room}</span>
                  </button>
                  {hasAttachment(lesson) && <div className="so-card">{attachments(lesson, lesson)}</div>}
                </div>
              </li>
            );
          })}
        </ol>
        {looseCard}
      </>
    );

  const linked = band.lessons.filter(hasAttachment);
  const centers = linked.map((l) => ((share(minutes(l.start), axis) + share(minutes(l.end), axis)) / 200) * width);
  if (loose) centers.push(width);
  const count = centers.length;
  const card = Math.min(250, Math.floor((width - (count - 1) * CARD_GAP) / Math.max(1, count)));
  const left = card >= 150 ? placeCards(centers, card, CARD_GAP, width) : null;
  const cards = [
    ...linked.map((lesson) => ({
      key: `${lesson.first}`,
      lesson,
      color: subjects.get(lesson.id)?.color ?? 'var(--muted)',
    })),
    ...(loose ? [{ key: 'loose', lesson: undefined, color: 'var(--line-strong)' }] : []),
  ];
  return (
    <>
      {notes}
      <Band
        band={band}
        axis={axis}
        minute={minute}
        width={width}
        subjects={subjects}
        dim={dim}
        focus={focus}
        onFocus={onFocus}
        roomFor={roomFor}
      />
      {left && linked.length > 0 && (
        <svg className="so-links" width={width} height={LINK_HEIGHT} aria-hidden>
          {linked.map((lesson, i) => {
            const to = left[i] + card / 2;
            const mid = LINK_HEIGHT / 2;
            return (
              <path
                key={`${lesson.first}-${band.ymd}`}
                className={dim(lesson.id)}
                pathLength={1}
                d={`M${centers[i]} 0C${centers[i]} ${mid} ${to} ${mid} ${to} ${LINK_HEIGHT}`}
                style={{ '--c': subjects.get(lesson.id)?.color ?? 'var(--muted)' } as CSSProperties}
              />
            );
          })}
        </svg>
      )}
      <div className={`so-cards ${left ? 'placed' : ''}`}>
        {cards.map(({ key, lesson, color }, i) => (
          <div
            key={key}
            className={`so-card ${lesson ? dim(lesson.id) : 'loose'}`}
            style={
              {
                '--c': color,
                ...(left ? { width: card, marginLeft: left[i] - (i ? left[i - 1] + card : 0) } : {}),
              } as CSSProperties
            }
          >
            {(!left || !lesson) && (
              <span className="so-card-title muted">{lesson ? subjects.get(lesson.id)?.name : t('schoolOverview.alsoDue')}</span>
            )}
            {lesson ? attachments(lesson, lesson) : attachments(band.loose)}
          </div>
        ))}
      </div>
    </>
  );
}

function FocusBar({
  subject,
  teacher,
  room,
  onAdd,
  onOpen,
}: {
  subject?: Subject;
  teacher?: string;
  room?: string;
  onAdd?: () => void;
  onOpen?: () => void;
}) {
  if (!subject) return null;
  return (
    <div className="so-focus" style={{ '--c': subject.color } as CSSProperties}>
      <span className="so-dot" aria-hidden />
      <span className="so-row-text">
        <strong>{subject.name}</strong>
        <span className="muted small">{[teacher, room].filter(Boolean).join(' · ')}</span>
      </span>
      {onAdd && (
        <button type="button" className="btn" onClick={onAdd}>
          {t('schoolOverview.add')}
        </button>
      )}
      {onOpen && (
        <button type="button" className="btn" onClick={onOpen}>
          {t('schoolOverview.openSubject')}
        </button>
      )}
    </div>
  );
}

/** School bag of the shown day. The flap closes as soon as everything is inside. */
function Bag({ band, onOpen }: { band: SchoolBand; onOpen: () => void }) {
  const total = band.pack.length;
  const done = band.pack.filter((p) => p.done).length;
  const full = total > 0 && done === total;
  const icon = useRef<SVGSVGElement>(null);
  const before = useRef({ day: band.ymd, done });
  const pencil = useLifeSign(full, () => 'pencil');
  // The bag gives a little when something lands in it.
  useEffect(() => {
    const last = before.current;
    before.current = { day: band.ymd, done };
    if (last.day !== band.ymd || done <= last.done || stillLife()) return;
    icon.current?.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(3px) scale(1.1, 0.9)' },
        { transform: 'translateY(-2px) scale(0.97, 1.05)' },
        { transform: 'none' },
      ],
      { duration: 380, easing: 'ease-out' },
    );
  }, [band.ymd, done]);
  return (
    <button type="button" className={`so-bag ${full ? 'is-full' : ''}`} onClick={onOpen}>
      <BagIcon ref={icon} pencil={pencil !== null} />
      <span className="so-row-text">
        <strong aria-live="polite">
          {full ? t('schoolOverview.packed') : total ? t('schoolOverview.packProgress', { done, total }) : t('schoolOverview.packList')}
        </strong>
        {total > 0 && (
          <span className="so-bag-bar" aria-hidden>
            <i style={{ width: `${(done / total) * 100}%` }} />
          </span>
        )}
      </span>
      <GlyphIcon glyph="›" name="wappRight" />
    </button>
  );
}

function BagIcon({ ref, pencil }: { ref: Ref<SVGSVGElement>; pencil: boolean }) {
  return (
    <svg ref={ref} className={`so-bag-icon ${pencil ? 'peek' : ''}`} viewBox="0 0 48 48" width="48" height="48" fill="none" aria-hidden>
      <g className="pencil">
        <path d="M31 24V7l3-5 3 5v17z" />
        <path d="M31 7h6" />
      </g>
      <path d="M18 13v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3" className="line" />
      <path d="M9 21a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8v17a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" className="body" />
      <path d="M15 32h18v10H15z" className="pocket" />
      <path d="M9 21a8 8 0 0 1 8-8h14a8 8 0 0 1 8 8v4a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" className="flap" />
      <path d="M24 25v5" className="line clasp" />
    </svg>
  );
}

/** No homework left: the book is closed for today. */
function BookClosed({ closing, schoolAhead }: { closing: boolean; schoolAhead: boolean }) {
  return (
    <div className={`so-finished ${closing ? 'closing' : ''}`} role="status">
      <svg viewBox="0 0 64 56" width="64" height="56" fill="none" aria-hidden>
        <path d="M18 8h30a4 4 0 0 1 4 4v32a4 4 0 0 1-4 4H18z" className="page" />
        <path d="M27 19h17M27 26h17M27 33h11" className="line" />
        <g className="cover">
          <path d="M18 6h30a5 5 0 0 1 5 5v34a5 5 0 0 1-5 5H18z" className="body" />
          <path d="M29 18h14v9H29z" className="label" />
          <path d="M23 6v44" className="line" />
        </g>
      </svg>
      <span className="so-row-text">
        <strong>{t(schoolAhead ? 'schoolNote.allDone' : 'schoolNote.finished')}</strong>
        <span className="muted small">{t('schoolNote.nothingOpen')}</span>
      </span>
    </div>
  );
}

function Agenda({
  groups,
  today,
  selected,
  focus,
  kids,
  subjects,
  isCompleting,
  onCheck,
  onSelect,
}: {
  groups: AgendaGroup[];
  today: string;
  selected: string;
  focus: string | null;
  kids: Member[];
  subjects: Map<string, Subject>;
  isCompleting: (id: string) => boolean;
  onCheck: (hw: SchoolHomework) => void;
  onSelect: (entry: AgendaEntry) => void;
}) {
  return (
    <div className="so-agenda">
      {groups.map((group) => (
        <section key={group.key} className={group.key === 'overdue' ? 'overdue' : ''}>
          <h4>{group.key === 'overdue' ? t('schoolExtras.overdue') : dayLabel(group.key, today)}</h4>
          {group.entries.map((entry) => {
            const subject = entry.item.subjectId ? subjects.get(entry.item.subjectId) : undefined;
            const kid = kids.length > 1 ? kids.find((k) => k.id === entry.item.memberId) : undefined;
            const done = isCompleting(entry.id);
            const linked = focus ? focus === entry.item.subjectId : entry.date === selected;
            return (
              <div
                key={entry.id}
                data-entry={entry.id}
                className={`so-row ${entry.type} ${done ? 'is-done' : ''} ${linked ? 'is-linked' : ''}`}
                style={{ '--c': subject?.color ?? 'var(--line-strong)' } as CSSProperties}
              >
                {entry.type === 'homework' ? (
                  <button
                    type="button"
                    className="so-check"
                    aria-pressed={done}
                    aria-label={`${entry.item.title} · ${t('schoolExtras.markDone')}`}
                    onClick={() => onCheck(entry.item)}
                  />
                ) : (
                  <span className="so-flag" aria-hidden />
                )}
                <button type="button" className="so-row-main" onClick={() => onSelect(entry)}>
                  <span className="so-row-text">
                    <span className="so-row-title">{entry.item.title}</span>
                    <span className="muted small">
                      {subject && <span className="so-dot" aria-hidden />}
                      {entry.type === 'exam'
                        ? entry.item.kind === 'presentation'
                          ? t('schoolExtras.presentation')
                          : t('schoolExtras.exam')
                        : (subject?.name ?? t('schoolOverview.homework'))}
                    </span>
                  </span>
                  {kid && <Avatar member={kid} size={24} ring={false} />}
                </button>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
