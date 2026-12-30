import { useMemo, type ReactNode } from 'react';
import { flatshareResidents, flatshareStore, placeOf } from '../lib/flatshare';
import { usePersisted } from '../lib/persisted';
import type { Presence } from '../modules/dataSources';
import { useMiniApps } from '../modules/miniAppsStore';
import { useStore } from '../store';

/** What the board offers to others: who said they are at home or out. Nobody is guessed. */
export default function FlatsharePresenceSource({ children }: { children: (data: Presence | null) => ReactNode }) {
  const { presence } = usePersisted(flatshareStore);
  const { members } = useStore();
  const allowed = useMiniApps().builtInMembers?.flatshare;
  const offer = useMemo(() => {
    const ids = flatshareResidents(members, allowed).map((m) => m.id);
    const at = (place: 'in' | 'out') => ids.filter((id) => placeOf(presence[id]) === place);
    return { home: at('in'), out: at('out') };
  }, [allowed, members, presence]);
  return <>{children(offer)}</>;
}
