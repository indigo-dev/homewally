import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';

// Only the open settings session owns drafts. Never serialize them into session storage or backups.
export type SettingsDrafts = Record<string, string>;
export const DraftContext = createContext<{ values: SettingsDrafts; set: Dispatch<SetStateAction<SettingsDrafts>> } | null>(null);
/** Something typed but not saved yet, so its form must stay visible. */
export function useHasDraft(prefix: string) {
  const ctx = useContext(DraftContext);
  return Object.keys(ctx?.values ?? {}).some((id) => id.startsWith(prefix));
}
export function useSettingsDraft(id: string, initial = '') {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error('Settings draft outside settings');
  const change = (value: string | undefined) =>
    ctx.set((previous) => {
      const next = { ...previous };
      if (value === undefined || value === initial) delete next[id];
      else next[id] = value;
      return next;
    });
  return [ctx.values[id] ?? initial, change, () => change(undefined)] as const;
}
