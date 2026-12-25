import { describe, expect, it } from 'vitest';
import { returningPinboardNote, type PinboardNote as Todo } from '../lib/pinboard';
import { arrangeBoard, adjustPosition, boardKey, noteWidth, noteHeight, dueInfo, NOTE_H, NOTE_W, sortOpen } from './layout';

const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({ id, text: id, memberIds: ['m'], done: false, createdAt: 0, ...extra });
const today = new Date(2026, 10, 22);

describe('dueInfo', () => {
  it('labels late, today, tomorrow and later days', () => {
    expect(dueInfo('2026-11-21', today)).toEqual({ label: 'seit gestern', tone: 'late' });
    expect(dueInfo('2026-11-22', today)).toEqual({ label: 'Heute', tone: 'today' });
    expect(dueInfo('2026-11-23', today)).toEqual({ label: 'Morgen', tone: 'soon' });
    expect(dueInfo('2026-11-25', today)?.label).toBe('Mittwoch');
    expect(dueInfo(undefined, today)).toBeNull();
  });
});

describe('sortOpen', () => {
  it('puts due notes first (earliest first), then the newest', () => {
    const list = [
      todo('old', { createdAt: 1 }),
      todo('later', { due: '2026-12-01' }),
      todo('new', { createdAt: 5 }),
      todo('soon', { due: '2026-11-23' }),
    ];
    expect(list.sort(sortOpen).map((t) => t.id)).toEqual(['soon', 'later', 'new', 'old']);
  });
});

describe('arrangeBoard', () => {
  const rect = (p: Partial<Todo>) => ({ x: p.x!, y: p.y!, w: NOTE_W * p.size!, h: NOTE_H * p.size! });
  const apart = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) =>
    a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

  it('places new notes without overlapping each other or placed notes', () => {
    const placed = todo('placed', { x: 14, y: 14, size: 1 });
    const fresh = [1, 2, 3, 4, 5].map((n) => todo(`n${n}`, { createdAt: n }));
    const out = arrangeBoard([placed, ...fresh], 1000, 'wide').changes;
    const rects = [rect(placed), ...fresh.map((t) => rect(out[t.id]))];
    expect(out.placed).toMatchObject({ x: 14, y: 14, size: 1 });
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(apart(rects[i], rects[j])).toBe(true);
    rects.forEach((r) => expect(r.x + r.w).toBeLessThanOrEqual(1000));
  });

  it('makes notes smaller on a narrow phone board so two fit side by side', () => {
    const out = arrangeBoard([todo('a'), todo('b')], 380, 'phone').positions;
    expect(out.a.size).toBeLessThan(1);
    expect(out.a.y).toBe(out.b.y);
  });
});

describe('board scopes, stacking and rotation', () => {
  const p = { x: 22, y: 45, size: 1, z: 2 };
  const all = new Set<string>();
  it('separates the family and each person and never persists subsets', () => {
    expect(boardKey(1142, 644, all)).toBe('wide');
    expect(boardKey(630, 878, all)).toBe('portrait');
    expect(boardKey(360, 646, new Set(['m']))).toBe('phone:m');
    expect(boardKey(630, 878, new Set(['m', 'n']))).toBeNull();
    const a = todo('a', { boards: { wide: p, 'wide:m': { ...p, x: 735 } } });
    expect(arrangeBoard([a], 1142, 'wide:m').positions.a.x).toBe(735);
    expect(arrangeBoard([a], 360, 'phone').positions.a.x).toBe(12);
    expect(arrangeBoard([a], 1142, 'wide').positions.a).toEqual(p);
    expect(arrangeBoard([a], 1142, null, { a: { ...p, x: 503 } }).positions.a.x).toBe(503);
    expect(arrangeBoard([a], 1142, 'wide:m', {}, true).positions.a.x).toBe(12);
    expect(a.boards?.['wide:m'].x).toBe(735);
  });
  it('only relocates a returning note if its previous position is taken', () => {
    const a = todo('a', { boards: { wide: p } }),
      b = todo('b', { boards: { wide: { ...p, returning: true } } });
    expect(arrangeBoard([b], 840, 'wide').changes.b).toEqual(p);
    const back = arrangeBoard([b, a], 840, 'wide');
    expect(back.positions.b.x).toBeGreaterThanOrEqual(p.x + noteWidth(1));
    expect(back.changes.a).toBeUndefined();
    const legacy = returningPinboardNote(todo('old', p));
    expect(arrangeBoard([a, legacy], 840, 'wide').positions.old.x).toBeGreaterThan(p.x);
    expect(arrangeBoard([a, todo('c', { boards: { wide: p } })], 840, 'wide').changes).toEqual({});
  });
  it('fits a long board in two columns and keeps keyboard actions bounded', () => {
    const a = Array.from({ length: 80 }, (_, i) => todo('n' + i));
    const notes = Object.values(arrangeBoard(a, 330, 'phone').positions);
    expect(notes[1].y).toBe(notes[0].y);
    expect(notes[2].y).toBeGreaterThanOrEqual(notes[0].y + noteHeight(notes[0].size));
    expect(notes.every((n) => n.x + noteWidth(n.size) <= 330)).toBe(true);
    expect(adjustPosition(p, 'ArrowLeft', 330)?.x).toBe(0);
    expect(adjustPosition(p, 'ArrowDown', 330)?.y).toBe(69);
    expect(adjustPosition(p, 'Enter', 330)).toBeNull();
    const large = adjustPosition({ ...p, x: 100, size: 2 }, '+', 330)!;
    expect(large.x + noteWidth(large.size)).toBeLessThanOrEqual(330);
  });
});
