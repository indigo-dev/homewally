import type { CSSProperties } from 'react';
import type { Member } from '../types';
import { fmt } from '../lib/dates';
import type { PinboardNote as Todo, NotePosition } from '../lib/pinboard';
import { t } from '../i18n';

/* Geometry of the to-do board: note size, placement and the shapes of the touch gestures. */

/** note size at scale 1 */
export const NOTE_W = 208;
export const NOTE_H = 168;
const GAP = 10;
export const PAD = 12;
const MIN_SIZE = 0.6;
const MAX_SIZE = 2.2;
export const clampSize = (s: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, s));

const tint = (c: string, pct = 16) => `color-mix(in srgb, ${c} ${pct}%, var(--surface))`;

export function noteStyle(members: Member[]): CSSProperties {
  const colors = members.map((m) => m.color);
  if (colors.length === 0) colors.push('var(--accent)');
  return {
    background: colors.length === 1 ? tint(colors[0]) : `linear-gradient(135deg, ${colors.map((c) => tint(c)).join(', ')})`,
    ['--note-c' as string]: colors[0],
    ['--note-strip' as string]: colors.length === 1 ? colors[0] : `linear-gradient(90deg, ${colors.join(', ')})`,
  };
}

export function dueInfo(due: string | undefined, today: Date): { label: string; tone: 'late' | 'today' | 'soon' | '' } | null {
  if (!due) return null;
  const [y, m, d] = due.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const diff = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (diff < 0)
    return {
      label: diff === -1 ? t('pinboard.sinceYesterday') : t('pinboard.since', { date: fmt(date, { day: 'numeric', month: 'numeric' }) }),
      tone: 'late',
    };
  if (diff === 0) return { label: t('common.today'), tone: 'today' };
  if (diff === 1) return { label: t('common.tomorrow'), tone: 'soon' };
  if (diff < 7) return { label: fmt(date, { weekday: 'long' }), tone: '' };
  return { label: fmt(date, { weekday: 'short', day: 'numeric', month: 'numeric' }), tone: '' };
}

/** board order for auto placement: due first, then newest */
export function sortOpen(a: Todo, b: Todo): number {
  if (a.due && b.due) return a.due.localeCompare(b.due) || b.createdAt - a.createdAt;
  if (a.due) return -1;
  if (b.due) return 1;
  return b.createdAt - a.createdAt;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;

export type Positions = Record<string, NotePosition>;

export const noteHeight = (size: number) => Math.max(122, NOTE_H * size);
export const noteWidth = (size: number) => Math.max(136, NOTE_W * size);

export function boardKey(width: number, height: number, ids: Set<string>) {
  const format = width < 560 ? 'phone' : width < height ? 'portrait' : height < 400 ? 'short' : 'wide';
  return ids.size > 1 ? null : ids.size === 1 ? format + ':' + [...ids][0] : format;
}

export function fitPosition(p: NotePosition, width: number): NotePosition {
  const size = Math.min(clampSize(Math.round(p.size * 100) / 100), Math.max(0.6, Math.floor((width / NOTE_W) * 100) / 100));
  return {
    x: Math.max(0, Math.min(Math.round(p.x), Math.floor(width - noteWidth(size)))),
    y: Math.max(0, Math.round(p.y)),
    size,
    z: p.z ?? 0,
  };
}

function rect(p: NotePosition): Rect {
  return { x: p.x, y: p.y, w: noteWidth(p.size), h: noteHeight(p.size) };
}

function savedPosition(t: Todo, key: string | null, temporary: Positions) {
  const p = key ? t.boards?.[key] : temporary[t.id];
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.size)) return p;
  // Preserve old free placements on the matching family board only.
  if (
    !Object.keys(t.boards ?? {}).some((scope) => !scope.includes(':')) &&
    (key === 'wide' || key === 'portrait' || key === 'phone') &&
    Number.isFinite(t.x) &&
    Number.isFinite(t.y)
  ) {
    return { x: t.x!, y: t.y!, size: Number.isFinite(t.size) ? clampSize(t.size!) : 1, z: t.z };
  }
  return undefined;
}

/** Keep deliberate overlaps. Only returning, displaced and new notes need a free spot. */
export function arrangeBoard(items: Todo[], width: number, key: string | null, temporary: Positions = {}, tidy = false) {
  const positions: Positions = Object.create(null),
    changes: Positions = Object.create(null);
  const taken: Rect[] = [];
  const defaultSize = width < 560 ? clampSize(Math.floor(((width - 2 * PAD - GAP) / 2 / NOTE_W) * 100) / 100) : 1;
  const stepX = Math.ceil(noteWidth(defaultSize)) + GAP,
    stepY = Math.ceil(noteHeight(defaultSize)) + GAP;
  const fresh: Todo[] = [],
    returning: Todo[] = [];
  const place = (id: string, p: NotePosition, write = true) => {
    positions[id] = p;
    if (write) changes[id] = p;
    taken.push(rect(p));
  };
  for (const t of items) {
    const p = savedPosition(t, key, temporary);
    if (tidy || !p || p.x < 0 || p.y < 0 || p.x + noteWidth(p.size) > width) {
      fresh.push(t);
      continue;
    }
    if (p.returning) {
      returning.push(t);
      continue;
    }
    const normalized = fitPosition(p, width);
    place(t.id, normalized, !!key && !t.boards?.[key]);
  }
  for (const t of returning) {
    const p = fitPosition(savedPosition(t, key, temporary)!, width);
    if (taken.some((other) => overlaps(other, rect(p)))) fresh.push(t);
    else place(t.id, p);
  }
  // Walk the grid once per size, even with a large number of new notes.
  const cursor = new Map<number, number>();
  for (const t of fresh.sort(sortOpen)) {
    const old = savedPosition(t, key, temporary);
    const size = old && noteWidth(old.size) <= width - 2 * PAD && (key === null || t.boards?.[key]) ? clampSize(old.size) : defaultSize;
    const cols = Math.max(1, 1 + Math.floor((width - 2 * PAD - noteWidth(size)) / stepX));
    let i = cursor.get(size) ?? 0;
    for (; ; i++) {
      const p = fitPosition({ x: PAD + (i % cols) * stepX, y: PAD + Math.floor(i / cols) * stepY, size }, width);
      const box = rect(p);
      if (!taken.some((other) => overlaps(other, box))) {
        place(t.id, p);
        cursor.set(size, i + 1);
        break;
      }
    }
  }
  return { positions, changes };
}

export function adjustPosition(p: NotePosition, action: string, width: number) {
  const step = 24;
  const result = { ...p };
  switch (action) {
    case 'ArrowRight':
      result.x += step;
      break;
    case 'ArrowLeft':
      result.x -= step;
      break;
    case 'ArrowUp':
      result.y -= step;
      break;
    case 'ArrowDown':
      result.y += step;
      break;
    case '+':
    case '=':
      result.size += 0.12;
      break;
    case '-':
      result.size -= 0.12;
      break;
    default:
      return null;
  }
  return fitPosition(result, width);
}

export interface Live {
  id: string;
  x: number;
  y: number;
  size: number;
  z: number;
}

export interface Gesture {
  id: string;
  mode: 'press' | 'drag' | 'pinch' | 'resize';
  pointers: Map<number, { x: number; y: number }>;
  /** pointer position when the current mode started */
  origin: { x: number; y: number };
  start: Live;
  startDist?: number;
  /** midpoint of the fingers relative to the note's top left (board px) when the pinch started */
  anchor?: { x: number; y: number };
}
