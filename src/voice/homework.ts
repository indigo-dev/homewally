import { t } from '../i18n';
import { dayKey, fmt, parseYmd } from '../lib/dates';
import type { SchoolDayOverride, SchoolHomework } from '../lib/schoolExtras';
import { subjectDates } from '../lib/schoolOverview';
import { norm } from '../lib/shopping';
import type { Member, Subject } from '../types';
import { findMembers } from './apply';
import { EVERYONE, type HomeworkRequest } from './command';

export interface HomeworkPlan {
  entry: Pick<SchoolHomework, 'title' | 'memberId' | 'subjectId' | 'dueDate'>;
  /** what is shown and read out: child, subject, task and due date */
  text: string;
}

export interface HomeworkContext {
  members: Member[];
  subjects: Map<string, Subject>;
  now: Date;
  offOn: (kid: Member, date: Date) => string | undefined;
  dayOverrides?: readonly SchoolDayOverride[];
  deviceMemberId?: string | null;
}

/** Subjects in the timetable of a child. */
export const taughtSubjects = (kid: Member, subjects: Map<string, Subject>): Subject[] => {
  const ids = new Set([...(kid.timetable?.cells ?? []), ...(kid.timetable?.cellsB ?? [])].flat());
  return [...subjects.values()].filter((s) => ids.has(s.id));
};

/** "Mathe", "Mathematik" or "Ma": the name or short name, else the only name that begins alike. */
function findSubject(subjects: Subject[], spoken: string): Subject | undefined {
  const n = norm(spoken);
  if (!n) return undefined;
  const exact = subjects.find((s) => norm(s.name) === n) ?? subjects.find((s) => norm(s.short) === n);
  if (exact || n.length < 3) return exact;
  const alike = subjects.filter((s) => {
    const name = norm(s.name);
    return name.startsWith(n) || (name.length >= 3 && n.startsWith(name));
  });
  return alike.length === 1 ? alike[0] : undefined;
}

/**
 * Turns spoken homework into entries for the homework book, by the same rules as the note on the screen. Nothing is
 * guessed: whenever the child, the subject or the due date is open, it returns the question to ask and no entry at all.
 */
export function planHomework(requests: readonly HomeworkRequest[], ctx: HomeworkContext): { plans: HomeworkPlan[] } | { clarify: string } {
  const { members, subjects, now, offOn, dayOverrides } = ctx;
  const kids = members.filter((m) => m.timetable);
  if (!kids.length) return { clarify: t('voice.noSchoolKids') };
  const today = dayKey(now);
  const plans: HomeworkPlan[] = [];
  for (const req of requests) {
    const everyone = req.members.includes(EVERYONE);
    let who: Member[];
    if (everyone) {
      const having = kids.filter((kid) => findSubject(taughtSubjects(kid, subjects), req.subject));
      who = having.length ? having : kids;
    } else if (req.members.length) {
      // Every name has to be understood, otherwise one child would silently be left out.
      if (req.members.some((name) => !findMembers(members, [name]).length)) return { clarify: t('voice.whoQuestion') };
      who = findMembers(members, req.members);
      const other = who.find((m) => !m.timetable);
      if (other) return { clarify: t('voice.noTimetable', { name: other.name }) };
    } else {
      const owner = kids.find((kid) => kid.id === ctx.deviceMemberId);
      who = owner ? [owner] : kids.length === 1 ? kids : [];
    }
    if (!who.length) return { clarify: t('voice.whoQuestion') };
    if (req.due && req.due < today) return { clarify: t('voice.homeworkWhen') };

    for (const kid of who) {
      const subject = findSubject(taughtSubjects(kid, subjects), req.subject) ?? findSubject([...subjects.values()], req.subject);
      if (!subject) return { clarify: req.subject ? t('voice.homeworkNoSubject', { subject: req.subject }) : t('voice.homeworkWhich') };
      const dueDate = req.due ?? subjectDates(kid, subject.id, now, (date) => offOn(kid, date) !== undefined, dayOverrides)[0];
      if (!dueDate) return { clarify: t('voice.homeworkNoLesson', { subject: subject.name, name: kid.name }) };
      plans.push({
        entry: { title: req.task, memberId: kid.id, subjectId: subject.id, dueDate },
        text: t('voice.homeworkLine', {
          name: kid.name,
          subject: subject.name,
          task: req.task,
          day: fmt(parseYmd(dueDate), { weekday: 'long', day: 'numeric', month: 'long' }),
        }),
      });
    }
  }
  return { plans };
}
