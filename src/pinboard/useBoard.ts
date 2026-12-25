import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSize } from '../lib/hooks';
import { savePinboardPositions, type PinboardNote as Todo } from '../lib/pinboard';
import { arrangeBoard, boardKey, type Positions } from './layout';

const empty: Positions = Object.create(null);

/** Family and individual layouts travel in backups, never in family sync.
 * Keep just the current multi-selection in memory, without generating a layout for every subset. */
export function useBoard(visible: Todo[], selected: Set<string>, active: boolean) {
  const [ref, box] = useSize<HTMLElement>();
  const width = Math.floor(box.width);
  const key = boardKey(width, box.height, selected);
  const scope = key ?? JSON.stringify([boardKey(width, box.height, new Set()), ...[...selected].sort()]);
  const [scratch, setScratch] = useState<{ scope: string; positions: Positions }>();
  const temporary = !key && scope === scratch?.scope ? scratch.positions : empty;
  const layout = useMemo(
    () => (active && width > 0 ? arrangeBoard(visible, width, key, temporary) : { positions: empty, changes: empty }),
    [visible, width, key, temporary, active],
  );
  const save = useCallback(
    (patch: Positions) => {
      if (key) savePinboardPositions(key, patch);
      else setScratch((prev) => ({ scope, positions: { ...(prev?.scope === scope ? prev.positions : {}), ...patch } }));
    },
    [key, scope],
  );
  useEffect(() => {
    if (key && Object.keys(layout.changes).length) savePinboardPositions(key, layout.changes);
  }, [key, layout]);
  // Derive the new scratch layout in the same render when its visible set changes.
  if (!key && active && width && (Object.keys(layout.changes).length || Object.keys(temporary).length !== visible.length)) {
    setScratch({ scope, positions: layout.positions });
  }
  const tidy = () => save(arrangeBoard(visible, width, key, temporary, true).positions);
  return { ref, width, scope, positions: layout.positions, save, tidy };
}
