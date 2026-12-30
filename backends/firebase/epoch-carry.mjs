/**
 * Hands the journal of the latest earlier epoch to a new one. Keys are `[projectId, epoch, uid, ...]`.
 * Reading, moving and deleting is one transaction, so an interruption can neither lose nor duplicate an edit.
 */
export function adoptPreviousEpoch(db, key, wrap) {
  const [projectId, epoch, ...rest] = key;
  if (epoch <= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('journals', 'readwrite');
    const store = tx.objectStore('journals');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error('Storage aborted'));
    const scan = store.getAllKeys();
    scan.onsuccess = () => {
      const same = (other) =>
        other.length === key.length && other[0] === projectId && other[1] <= epoch && rest.every((part, i) => other[i + 2] === part);
      const latest = scan.result.filter(same).sort((a, b) => b[1] - a[1])[0];
      if (!latest || latest[1] === epoch) return;
      const read = store.get(latest);
      read.onsuccess = () => {
        // Never confirmed for this device, or already emptied: nothing to take along.
        if (!read.result.role && !read.result.carry) return;
        store.put(wrap(read.result), key);
        store.delete(latest);
      };
    };
  });
}
