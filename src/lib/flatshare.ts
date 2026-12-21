import { getLanguage } from '../i18n';
import { registerShoppingCatalogProvider } from '../modules/shoppingProviders';
import { uid } from './id';
import { isRecord, persisted, usePersisted } from './persisted';

const KEY = 'fc.flatshare';

export type FlatsharePresence = 'home' | 'uni' | 'focus' | 'away' | 'guests';
export const FLATSHARE_PRESENCES: readonly FlatsharePresence[] = ['home', 'uni', 'focus', 'away', 'guests'];

export const FLATSHARE_NOTE_COLORS = ['amber', 'rose', 'sky', 'emerald', 'violet'] as const;
export type FlatshareNoteColor = (typeof FLATSHARE_NOTE_COLORS)[number];

export const PRESENCE_EMOJI: Record<FlatsharePresence, string> = {
  home: '🏠',
  uni: '📚',
  focus: '🤫',
  away: '✈️',
  guests: '🎉',
};

export const NOTE_COLOR_HEX: Record<FlatshareNoteColor, string> = {
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#0ea5e9',
  emerald: '#10b981',
  violet: '#8b5cf6',
};

export interface FlatshareNote {
  id: string;
  text: string;
  color: FlatshareNoteColor;
  authorId?: string;
  pinned?: boolean;
  createdAt: number;
}

export interface FlatshareSupply {
  id: string;
  name: string;
  emoji: string;
  status: 'ok' | 'low';
  /** Optional resident who last bought it */
  lastBuyerId?: string;
}

export interface FlatshareRule {
  id: string;
  title: string;
  body: string;
  emoji: string;
}

export interface FlatshareState {
  supplies: FlatshareSupply[];
  rules: FlatshareRule[];
  /** Post-it notes pinned on the central WG board */
  notes: FlatshareNote[];
  /** memberId -> current flat presence status */
  presence: Record<string, FlatsharePresence>;
}

const PRESENCE_SET = new Set<string>(FLATSHARE_PRESENCES);
const NOTE_COLOR_SET = new Set<string>(FLATSHARE_NOTE_COLORS);

export function defaultFlatshareState(): FlatshareState {
  return {
    supplies: [],
    rules: [],
    notes: [],
    presence: {},
  };
}

function sanitizeSupply(raw: unknown): FlatshareSupply | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  return {
    id: raw.id,
    name,
    emoji: typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim() : '🧴',
    status: raw.status === 'low' ? 'low' : 'ok',
    lastBuyerId: typeof raw.lastBuyerId === 'string' && raw.lastBuyerId ? raw.lastBuyerId : undefined,
  };
}

function sanitizeRule(raw: unknown): FlatshareRule | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  return {
    id: raw.id,
    title,
    body: typeof raw.body === 'string' ? raw.body.trim() : '',
    emoji: typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim() : '📌',
  };
}

function sanitizeNote(raw: unknown): FlatshareNote | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!text) return null;
  const color: FlatshareNoteColor =
    typeof raw.color === 'string' && NOTE_COLOR_SET.has(raw.color) ? (raw.color as FlatshareNoteColor) : 'amber';
  return {
    id: raw.id,
    text,
    color,
    authorId: typeof raw.authorId === 'string' && raw.authorId ? raw.authorId : undefined,
    pinned: raw.pinned === true,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

export function parseFlatshareState(raw: unknown): FlatshareState {
  if (!isRecord(raw)) return defaultFlatshareState();
  const supplies = Array.isArray(raw.supplies) ? raw.supplies.map(sanitizeSupply).filter((x): x is FlatshareSupply => !!x) : [];
  const rules = Array.isArray(raw.rules) ? raw.rules.map(sanitizeRule).filter((x): x is FlatshareRule => !!x) : [];
  const notes = Array.isArray(raw.notes) ? raw.notes.map(sanitizeNote).filter((x): x is FlatshareNote => !!x) : [];
  const presence: Record<string, FlatsharePresence> = {};
  if (isRecord(raw.presence)) {
    for (const [k, v] of Object.entries(raw.presence)) {
      if (k && typeof v === 'string' && PRESENCE_SET.has(v)) presence[k] = v as FlatsharePresence;
    }
  }
  return { supplies, rules, notes, presence };
}

export const flatshareStore = persisted<FlatshareState>(KEY, parseFlatshareState);

/* ------------------------------------------------------------------ Starter Kit & Mutations */

/** Seeds a ready-to-use WG board with shared basics, house rules & starter notes. */
export function seedFlatshareStarter(memberIds: readonly string[], lang = getLanguage()): void {
  const isDe = lang === 'de';
  const pick = (i: number) => (memberIds.length > 0 ? memberIds[i % memberIds.length] : undefined);

  const starterSupplies: FlatshareSupply[] = [
    { id: uid(), name: isDe ? 'Toilettenpapier' : 'Toilet paper', emoji: '🧻', status: 'ok' },
    { id: uid(), name: isDe ? 'Spülmittel' : 'Dish soap', emoji: '🫧', status: 'low' },
    { id: uid(), name: isDe ? 'Spülmaschinentabs' : 'Dishwasher tabs', emoji: '🧼', status: 'ok' },
    { id: uid(), name: isDe ? 'Müllbeutel' : 'Trash bags', emoji: '🗑️', status: 'ok' },
    { id: uid(), name: isDe ? 'Küchenrolle' : 'Paper towels', emoji: '🧻', status: 'ok' },
    { id: uid(), name: isDe ? 'Allzweckreiniger' : 'All-purpose cleaner', emoji: '✨', status: 'ok' },
  ];

  const starterRules: FlatshareRule[] = [
    {
      id: uid(),
      emoji: '🌙',
      title: isDe ? 'Ruhezeiten unter der Woche' : 'Weeknight quiet hours',
      body: isDe
        ? 'Ab 22:30 Uhr Zimmerlautstärke – vor Klausuren kurz Bescheid sagen.'
        : 'Keep volume low after 10:30 pm — give a heads-up before exams.',
    },
    {
      id: uid(),
      emoji: '🍳',
      title: isDe ? 'Küche sauber hinterlassen' : 'Leave the kitchen tidy',
      body: isDe ? 'Töpfe & Pfannen nach dem Kochen direkt abspülen oder einräumen.' : 'Wash or load pans and dishes right after cooking.',
    },
    {
      id: uid(),
      emoji: '🔑',
      title: isDe ? 'Besuch kurz ankündigen' : 'Give a quick heads-up for guests',
      body: isDe
        ? 'Übernachtungsgäste einfach kurz auf der WG-Tafel vermerken.'
        : 'Pop a quick note on the board whenever overnight guests are coming.',
    },
  ];

  const starterNotes: FlatshareNote[] = [
    {
      id: uid(),
      text: isDe ? 'Paket für Zimmer 2 liegt im Flur beim Schuhregal 📦' : 'Package for Room 2 is in the hallway by the shoe rack 📦',
      color: 'amber',
      authorId: pick(0),
      pinned: true,
      createdAt: Date.now(),
    },
    {
      id: uid(),
      text: isDe ? 'Am Freitag kochen wir zusammen Pasta – wer ist dabei? 🍝' : 'Cooking pasta together on Friday — who is in? 🍝',
      color: 'sky',
      authorId: pick(1),
      pinned: false,
      createdAt: Date.now() - 3600_000,
    },
  ];

  flatshareStore.set((cur) => ({
    ...cur,
    supplies: cur.supplies.length > 0 ? cur.supplies : starterSupplies,
    rules: cur.rules.length > 0 ? cur.rules : starterRules,
    notes: cur.notes.length > 0 ? cur.notes : starterNotes,
  }));
}

export function setMemberPresence(memberId: string, status: FlatsharePresence | null): void {
  if (!memberId || (status !== null && !PRESENCE_SET.has(status))) return;
  flatshareStore.set((cur) => {
    const presence = { ...cur.presence };
    // Missing is a cleared status, also for older backups and family sync.
    if (status === null) delete presence[memberId];
    else presence[memberId] = status;
    return { ...cur, presence };
  });
}

export function flatshareResidents<T extends { id: string }>(members: T[], allowed?: readonly string[]) {
  return allowed?.length ? members.filter((m) => allowed.includes(m.id)) : members;
}

export function presenceSummary<T extends { id: string }>(members: readonly T[], presence: FlatshareState['presence']) {
  const atHome = members.filter(({ id }) => presence[id] === 'home' || presence[id] === 'guests');
  return {
    reported: members.filter(({ id }) => PRESENCE_SET.has(presence[id])).length,
    atHome,
  };
}

export function initialNoteAuthor(note: FlatshareNote | undefined, deviceId: string | null, residents: readonly { id: string }[]) {
  if (note) return note.authorId ?? null;
  return residents.some((m) => m.id === deviceId) ? deviceId : null;
}

export function boardNotes(notes: readonly FlatshareNote[]) {
  return [...notes].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.createdAt - a.createdAt);
}

export function toggleFlatshareSupply(id: string, buyerId?: string): 'ok' | 'low' {
  let nextStatus: 'ok' | 'low' = 'ok';
  flatshareStore.set((cur) => ({
    ...cur,
    supplies: cur.supplies.map((s) => {
      if (s.id !== id) return s;
      nextStatus = s.status === 'ok' ? 'low' : 'ok';
      return { ...s, status: nextStatus, lastBuyerId: nextStatus === 'ok' && buyerId ? buyerId : s.lastBuyerId };
    }),
  }));
  return nextStatus;
}

export function addFlatshareSupply(name: string, emoji = '🧴'): void {
  saveFlatshareSupply({ name, emoji, status: 'low' });
}

export function saveFlatshareSupply(supply: Omit<FlatshareSupply, 'id'> & { id?: string }) {
  const entry = sanitizeSupply({ ...supply, id: supply.id ?? uid() });
  if (!entry) return;
  flatshareStore.set((cur) => ({
    ...cur,
    supplies: supply.id ? cur.supplies.map((s) => (s.id === entry.id ? entry : s)) : [...cur.supplies, entry],
  }));
}

export function removeFlatshareSupply(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, supplies: cur.supplies.filter((s) => s.id !== id) }));
}

export function upsertFlatshareRule(rule: Omit<FlatshareRule, 'id'> & { id?: string }): void {
  const cleanTitle = rule.title.trim();
  if (!cleanTitle) return;
  const entry: FlatshareRule = {
    id: rule.id || uid(),
    title: cleanTitle,
    body: rule.body.trim(),
    emoji: rule.emoji.trim() || '📌',
  };
  flatshareStore.set((cur) => ({
    ...cur,
    rules: cur.rules.some((r) => r.id === entry.id) ? cur.rules.map((r) => (r.id === entry.id ? entry : r)) : [...cur.rules, entry],
  }));
}

export function removeFlatshareRule(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, rules: cur.rules.filter((r) => r.id !== id) }));
}

export function upsertFlatshareNote(note: Omit<FlatshareNote, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): void {
  const cleanText = note.text.trim();
  if (!cleanText) return;
  const entry: FlatshareNote = {
    id: note.id || uid(),
    text: cleanText,
    color: NOTE_COLOR_SET.has(note.color) ? note.color : 'amber',
    authorId: note.authorId || undefined,
    pinned: note.pinned === true,
    createdAt: note.createdAt ?? Date.now(),
  };
  flatshareStore.set((cur) => ({
    ...cur,
    notes: cur.notes.some((n) => n.id === entry.id) ? cur.notes.map((n) => (n.id === entry.id ? entry : n)) : [entry, ...cur.notes],
  }));
}

export function toggleFlatshareNotePin(id: string): void {
  flatshareStore.set((cur) => ({
    ...cur,
    notes: cur.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
  }));
}

export function removeFlatshareNote(id: string): void {
  flatshareStore.set((cur) => ({ ...cur, notes: cur.notes.filter((n) => n.id !== id) }));
}

/** Undo restores only this item. Never roll back edits from another member. */
export function deleteBoardItem(kind: 'notes' | 'supplies' | 'rules', id: string) {
  const list = flatshareStore.get()[kind];
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) return;
  const item = list[index];
  if (kind === 'notes') removeFlatshareNote(id);
  else if (kind === 'supplies') removeFlatshareSupply(id);
  else removeFlatshareRule(id);
  return () =>
    flatshareStore.set((current) => {
      const entries = [...current[kind]];
      if (entries.some((entry) => entry.id === id)) return current;
      entries.splice(index, 0, item);
      return { ...current, [kind]: entries };
    });
}

export function pruneFlatshareMember(memberId: string): void {
  flatshareStore.set((cur) => {
    const presence = { ...cur.presence };
    delete presence[memberId];
    return {
      ...cur,
      presence,
      supplies: cur.supplies.map((s) => (s.lastBuyerId === memberId ? { ...s, lastBuyerId: undefined } : s)),
      notes: cur.notes.map((n) => (n.authorId === memberId ? { ...n, authorId: undefined } : n)),
    };
  });
}

export function useFlatshare() {
  const state = usePersisted(flatshareStore);
  return {
    state,
    setPresence: setMemberPresence,
    toggleSupply: toggleFlatshareSupply,
    addSupply: addFlatshareSupply,
    removeSupply: removeFlatshareSupply,
    upsertRule: upsertFlatshareRule,
    removeRule: removeFlatshareRule,
    upsertNote: upsertFlatshareNote,
    toggleNotePin: toggleFlatshareNotePin,
    removeNote: removeFlatshareNote,
  };
}

/* ------------------------------------------------------------------ Shopping Integration */

export const flatshareShoppingItemId = (supplyId: string) => `ext:flatshare:${supplyId}`;

registerShoppingCatalogProvider({
  moduleId: 'flatshare',
  subscribe: (fn) => flatshareStore.subscribe(fn),
  getSnapshot: () => flatshareStore.get().supplies,
  getItems: () =>
    flatshareStore.get().supplies.map((s) => ({
      id: flatshareShoppingItemId(s.id),
      name: s.name,
      emoji: s.emoji,
      cat: 'household' as const,
      sourceModuleId: 'flatshare' as const,
    })),
});
