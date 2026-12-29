import { beforeEach, describe, expect, it } from 'vitest';
import {
  addFlatshareSupply,
  boardNotes,
  deleteBoardItem,
  flatshareResidents,
  initialNoteAuthor,
  parseFlatshareState,
  presenceSummary,
  saveFlatshareSupply,
  defaultFlatshareState,
  flatshareStore,
  pruneFlatshareMember,
  removeFlatshareNote,
  removeFlatshareRule,
  removeFlatshareSupply,
  seedFlatshareStarter,
  setMemberPresence,
  toggleFlatshareNotePin,
  toggleFlatshareSupply,
  upsertFlatshareNote,
  upsertFlatshareRule,
} from './flatshare';

describe('flatshare (WG-Tafel)', () => {
  beforeEach(() => {
    localStorage.clear();
    flatshareStore.restore(defaultFlatshareState());
  });

  const residents = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }, { id: 'm4' }];

  it('keeps missing and cleared reports distinct from being home, including on restore', () => {
    const group = flatshareResidents(residents, ['m1', 'm2', 'm3']);
    expect(flatshareResidents(residents, ['removed'])).toEqual([]);
    expect(flatshareResidents(residents, [])).toEqual([]);
    expect(flatshareResidents(residents)).toEqual(residents);
    expect(presenceSummary(group, {})).toEqual({ reported: 0, atHome: [] });
    flatshareStore.restore({ presence: { m1: 'home', m2: 'guests', m3: 'focus', m4: 'home', unknown: 'invalid' } });
    expect(presenceSummary(group, flatshareStore.get().presence)).toEqual({ reported: 3, atHome: group.slice(0, 2) });
    setMemberPresence('m1', null);
    setMemberPresence('m2', 'uni');
    setMemberPresence('', 'home');
    const restored = parseFlatshareState(JSON.parse(localStorage.getItem('fc.flatshare')!));
    expect(restored.presence).toEqual({ m2: 'uni', m3: 'focus', m4: 'home' });
    expect(presenceSummary(group, restored.presence)).toEqual({ reported: 2, atHome: [] });
  });

  it('only suggests a device member for a new note within their WG', () => {
    expect(initialNoteAuthor(undefined, 'm2', residents)).toBe('m2');
    expect(initialNoteAuthor(undefined, 'removed', residents)).toBeNull();
    expect(initialNoteAuthor(undefined, null, residents)).toBeNull();
    upsertFlatshareNote({ text: 'Alle', color: 'amber', pinned: false });
    const note = flatshareStore.get().notes[0];
    expect(initialNoteAuthor(note, 'm2', residents)).toBeNull();
    expect(initialNoteAuthor({ ...note, authorId: 'm1' }, 'm2', residents)).toBe('m1');
  });

  it('sorts pinned notes first and newest first within each group without mutating storage', () => {
    const notes = [1, 4, 3, 2].map((createdAt) => ({
      createdAt,
      id: String(createdAt),
      text: 'Post',
      color: 'amber' as const,
      pinned: createdAt < 3,
    }));
    expect(boardNotes(notes).map((n) => n.createdAt)).toEqual([2, 1, 4, 3]);
    expect(notes.map((n) => n.createdAt)).toEqual([1, 4, 3, 2]);
  });

  it('edits supplies in place and rejects blank names and stale edits', () => {
    addFlatshareSupply('Seife');
    const { id } = flatshareStore.get().supplies[0];
    toggleFlatshareSupply(id, 'm1');
    const item = flatshareStore.get().supplies[0];
    saveFlatshareSupply({ ...item, name: '  Handseife  ', emoji: '🧼' });
    saveFlatshareSupply({ ...item, name: ' ' });
    saveFlatshareSupply({ ...item, id: 'deleted' });
    expect(flatshareStore.get().supplies).toEqual([{ id, name: 'Handseife', emoji: '🧼', status: 'ok', lastBuyerId: 'm1' }]);
  });

  it.each(['notes', 'supplies', 'rules'] as const)('restores a deleted entry in %s without undoing other changes', (kind) => {
    seedFlatshareStarter(['m1', 'm2'], 'de');
    const before = flatshareStore.get()[kind];
    const item = before[0];
    const undo = deleteBoardItem(kind, item.id);
    expect(deleteBoardItem(kind, item.id)).toBeUndefined();
    setMemberPresence('m1', 'away');
    undo?.();
    undo?.();
    expect(flatshareStore.get()[kind]).toEqual(before);
    expect(flatshareStore.get().presence.m1).toBe('away');
  });

  it('keeps a replacement from another resident when undoing deletion', () => {
    upsertFlatshareRule({ id: 'r', title: 'Küche', body: 'Vorher', emoji: '🍝' });
    const undo = deleteBoardItem('rules', 'r');
    upsertFlatshareRule({ id: 'r', title: 'Küche', body: 'Neu', emoji: '🍝' });
    undo?.();
    expect(flatshareStore.get().rules.map((r) => r.body)).toEqual(['Neu']);
  });

  it('seeds WG starter supplies, house rules, and pinboard notes', () => {
    seedFlatshareStarter(['m1', 'm2'], 'de');
    const st = flatshareStore.get();
    expect(st.supplies.length).toBeGreaterThan(0);
    expect(st.rules.length).toBeGreaterThan(0);
    expect(st.notes.length).toBeGreaterThan(0);
  });

  it('manages presence, supplies, house rules, post-it notes, and prunes removed members', () => {
    setMemberPresence('m1', 'focus');
    setMemberPresence('m2', 'guests');
    expect(flatshareStore.get().presence).toEqual({ m1: 'focus', m2: 'guests' });

    addFlatshareSupply('Hafermilch', '🥛');
    const supId = flatshareStore.get().supplies[0].id;
    expect(flatshareStore.get().supplies[0].status).toBe('low');
    expect(toggleFlatshareSupply(supId, 'm1')).toBe('ok');
    expect(flatshareStore.get().supplies[0].lastBuyerId).toBe('m1');

    upsertFlatshareRule({ title: 'WLAN', body: 'WG-Netz-5G', emoji: '📶' });
    const ruleId = flatshareStore.get().rules[0].id;
    expect(flatshareStore.get().rules).toHaveLength(1);

    upsertFlatshareNote({ text: 'Paket im Flur', color: 'amber', authorId: 'm1', pinned: false });
    const noteId = flatshareStore.get().notes[0].id;
    toggleFlatshareNotePin(noteId);
    expect(flatshareStore.get().notes[0].pinned).toBe(true);

    pruneFlatshareMember('m1');
    expect(flatshareStore.get().presence.m1).toBeUndefined();
    expect(flatshareStore.get().supplies[0].lastBuyerId).toBeUndefined();
    expect(flatshareStore.get().notes[0].authorId).toBeUndefined();

    removeFlatshareNote(noteId);
    removeFlatshareRule(ruleId);
    removeFlatshareSupply(supId);
    expect(flatshareStore.get().notes).toHaveLength(0);
    expect(flatshareStore.get().rules).toHaveLength(0);
    expect(flatshareStore.get().supplies).toHaveLength(0);
  });
});
