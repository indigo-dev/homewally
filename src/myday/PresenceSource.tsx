import { useMemo, type ReactNode } from 'react';
import { usePersisted } from '../lib/persisted';
import { presenceStore, setPresence } from '../lib/presence';
import type { Presence } from '../modules/dataSources';

/** What "Mein Tag" offers to others: who said they are at home or out, and the way to say it. */
export default function PresenceSource({ children }: { children: (data: Presence | null) => ReactNode }) {
  const entries = usePersisted(presenceStore);
  const offer = useMemo(
    () => ({ entries, set: (memberId: string, status: Parameters<typeof setPresence>[1]) => setPresence(memberId, status) }),
    [entries],
  );
  return <>{children(offer)}</>;
}
