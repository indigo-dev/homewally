import { describe, expect, it } from 'vitest';
import { defaultConfig, demoMembers } from '../lib/config';
import { applyTimetableDraft, hasDraftChanges, paintLesson, type TimetableDraft } from './timetableDraft';

function setup() {
  const config = { ...defaultConfig(), members: demoMembers() };
  const child = config.members[2];
  const original = child.timetable!;
  const draft: TimetableDraft = { memberId: child.id, original, cells: original.cells, added: [] };
  return { config, draft };
}

describe('timetable draft', () => {
  it('keeps strokes local and recognises a fully undone change', () => {
    const { draft } = setup();
    const previous = draft.cells[0][0];
    const changed = paintLesson(draft, 0, 0, 'new');
    expect(draft.original.cells[0][0]).toBe(previous);
    expect(hasDraftChanges(changed)).toBe(true);
    expect(hasDraftChanges(paintLesson(changed, 0, 0, previous))).toBe(false);
  });

  it('saves new subjects together with their lessons, preserving sibling and family changes', () => {
    const { config, draft } = setup();
    const subject = { id: 'new', name: 'Robotics', short: 'Rob', color: '#123456' };
    draft.added.push(subject);
    expect(hasDraftChanges(draft)).toBe(true);
    expect(config.school.custom).toEqual([]);
    config.school.custom.push({ ...subject, id: 'other' });
    config.members[2].timetable = { ...draft.original, subjectRooms: { de: '23A' } };
    config.members[3].timetable!.cells[1][1] = 'other';
    config.members.reverse();
    const saved = applyTimetableDraft(config, paintLesson(draft, 1, 1, subject.id))!;
    expect(saved.members[0].timetable!.cells[1][1]).toBe('other');
    expect(saved.members[1].timetable!.cells[1][1]).toBe('new');
    expect(saved.members[1].timetable!.subjectRooms).toEqual({ de: '23A' });
    expect(saved.school.custom.map((s) => s.id)).toEqual(['other', 'new']);
  });

  it('refuses to overwrite a changed or removed timetable', () => {
    const { config, draft } = setup();
    const changed = paintLesson(draft, 0, 0, 'ma');
    config.members[2].timetable = { ...draft.original, schoolType: 'grundschule' };
    expect(applyTimetableDraft(config, changed)).toBeNull();
    delete config.members[2].timetable;
    expect(applyTimetableDraft(config, changed)).toBeNull();
  });
});
