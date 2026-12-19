import { beforeEach, describe, expect, it } from 'vitest';
import {
  addFlatshareSupply,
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
