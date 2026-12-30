import { describe, expect, it, vi } from 'vitest';
import { newTimetable, subjectMap } from '../lib/school';
import type { Member, Subject } from '../types';
import { applyCommand, type ApplyDeps } from './apply';
import { buildPrompt, EVERYONE, isEmpty, parseCommand, type HomeworkRequest } from './command';
import { planHomework, type HomeworkContext } from './homework';

const paint = { shade: (c: string) => c } as Parameters<typeof subjectMap>[1];
const subjects: Map<string, Subject> = subjectMap({ colors: {}, custom: [] }, paint);
const person = (id: string, name: string): Member => ({ id, name, color: '#000', avatar: { type: 'initials' } });
/** days: subject ids per weekday from Monday on */
const kid = (id: string, name: string, days: (string | null)[][]): Member => ({
  ...person(id, name),
  timetable: { ...newTimetable('gymnasium'), cells: days },
});
const lena = kid('l', 'Lena', [['ma', 'de'], ['en'], ['ma'], ['bi'], ['ma']]);
const max = kid('m', 'Max', [['de'], ['ma'], ['de'], [], ['su']]);
const papa = person('p', 'Papa');
// a Wednesday
const ctx = (patch: Partial<HomeworkContext> = {}): HomeworkContext => ({
  members: [papa, lena, max],
  subjects,
  now: new Date(2026, 8, 16, 15),
  offOn: () => undefined,
  ...patch,
});
const ask = (patch: Partial<HomeworkRequest> = {}): HomeworkRequest => ({
  subject: 'Mathe',
  task: 'S. 42 Nr. 1–4',
  members: ['Lena'],
  ...patch,
});
const entries = (req: HomeworkRequest, patch?: Partial<HomeworkContext>) => {
  const res = planHomework([req], ctx(patch));
  return 'plans' in res ? res.plans.map((p) => p.entry) : res.clarify;
};

describe('spoken homework', () => {
  it('is parsed, drops entries without a task and is explained to the model in both languages', () => {
    const cmd = parseCommand({ addHomework: [{ subject: 'Mathe', task: ' S. 42 ', due: 'bald' }, { subject: 'Deutsch' }] });
    expect(cmd.addHomework).toEqual([{ subject: 'Mathe', task: 'S. 42', members: [], due: undefined }]);
    expect(isEmpty(cmd)).toBe(false);
    for (const lang of ['de', 'en'] as const) {
      const prompt = buildPrompt({ now: new Date(), members: [], places: [], pantry: [], schoolSubjects: ['Mathe', 'Bio'] }, lang);
      expect(prompt).toContain('- addHomework:');
      expect(prompt).toContain('Mathe, Bio');
    }
  });

  it('is due in the next lesson of the subject and skips days off and cancelled lessons', () => {
    expect(entries(ask())).toEqual([{ title: 'S. 42 Nr. 1–4', memberId: 'l', subjectId: 'ma', dueDate: '2026-09-18' }]);
    expect(entries(ask(), { offOn: (_, d) => (d.getDate() === 18 ? 'Ferien' : undefined) })).toMatchObject([{ dueDate: '2026-09-21' }]);
    const dayOverrides = [{ id: 'o', memberId: 'l', date: '2026-09-18', cancelledPeriods: [0] }];
    expect(entries(ask(), { dayOverrides })).toMatchObject([{ dueDate: '2026-09-21' }]);
    expect(entries(ask({ due: '2026-09-25' }))).toMatchObject([{ dueDate: '2026-09-25' }]);
  });

  it('understands other names of a subject', () => {
    for (const subject of ['mathe', 'Mathematik']) expect(entries(ask({ subject }))).toMatchObject([{ subjectId: 'ma' }]);
    expect(entries(ask({ subject: 'Bio' }))).toMatchObject([{ subjectId: 'bi' }]);
  });

  it('knows the child without being told only when there is no doubt', () => {
    const nobody = ask({ members: [] });
    expect(entries(nobody)).toBe('Für wen?');
    expect(entries(nobody, { deviceMemberId: 'm' })).toMatchObject([{ memberId: 'm', dueDate: '2026-09-22' }]);
    expect(entries(nobody, { deviceMemberId: 'p' })).toBe('Für wen?');
    expect(entries(nobody, { members: [papa, lena] })).toMatchObject([{ memberId: 'l' }]);
  });

  it('gives every child its own entry and its own due date', () => {
    expect(entries(ask({ members: [EVERYONE] }))).toMatchObject([
      { memberId: 'l', dueDate: '2026-09-18' },
      { memberId: 'm', dueDate: '2026-09-22' },
    ]);
    expect(entries(ask({ members: [EVERYONE], subject: 'Bio' }))).toMatchObject([{ memberId: 'l' }]);
  });

  it('asks instead of guessing and then saves nothing at all', () => {
    expect(entries(ask({ members: ['Lena', 'Zoe'] }))).toBe('Für wen?');
    expect(entries(ask({ members: ['Papa'] }))).toContain('Papa');
    expect(entries(ask({ subject: '' }))).toBe('In welchem Fach?');
    expect(entries(ask({ subject: 'Quidditch' }))).toContain('Quidditch');
    expect(entries(ask({ subject: 'Latein' }))).toContain('Stundenplan von Lena');
    expect(entries(ask({ subject: 'Latein', due: '2026-09-25' }))).toMatchObject([{ subjectId: 'la' }]);
    expect(entries(ask({ due: '2026-09-01' }))).toContain('vorbei');
    expect(entries(ask(), { members: [papa] })).toEqual(expect.any(String));
    expect(planHomework([ask(), ask({ subject: 'Quidditch' })], ctx())).not.toHaveProperty('plans');
  });

  it('is written to the book, read out with its due date and can be undone', () => {
    const res = planHomework([ask()], ctx());
    const removeHomework = vi.fn();
    const addHomework = vi.fn(() => ({ id: 'h1' }));
    const deps = {
      items: [],
      list: [],
      members: [lena],
      todos: [],
      homework: 'plans' in res ? res.plans : [],
      addHomework,
      removeHomework,
    };
    const applied = applyCommand(parseCommand({}), deps as unknown as ApplyDeps);
    expect(addHomework).toHaveBeenCalledTimes(1);
    expect(applied.speech).toEqual(['Lena, Mathe: S. 42 Nr. 1–4 – bis Freitag, 18. September']);
    applied.undo!();
    expect(removeHomework).toHaveBeenCalledWith('h1');
  });
});
