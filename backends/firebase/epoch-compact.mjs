// Copies the active documents of one epoch to the next, so old tombstones disappear without losing an edit.
// Devices may write to the old epoch until `config/family` names the next one. From then on the rules close it.
import { EXTENDED_DOMAINS } from './domain-sync.mjs';

const MAX_ROUNDS = 5;
const text = (field) => field?.stringValue;
const int = (field) => Number(field?.integerValue ?? NaN);
const integer = (value) => ({ integerValue: String(value) });
const active = (doc) => text(doc.fields?.state) === 'active';
const REMOVED = { stringValue: 'removed' };

export async function listFirestoreDocs(client, baseDocUrl, collectionPath) {
  const docs = [];
  let pageToken;
  let pages = 0;
  do {
    const search = new URLSearchParams({ pageSize: '300' });
    if (pageToken) search.set('pageToken', pageToken);
    const { body } = await client.request(baseDocUrl + '/' + collectionPath + '?' + search);
    if (Array.isArray(body?.documents)) docs.push(...body.documents);
    pageToken = body?.nextPageToken;
    if (++pages >= 50 && pageToken) throw Error('incomplete');
  } while (pageToken);
  return docs;
}

export async function commitBatches(client, baseDocUrl, writes, batchSize = 200) {
  for (let i = 0; i < writes.length; i += batchSize) {
    const slice = writes.slice(i, i + batchSize);
    const { body } = await client.request(baseDocUrl + ':commit', { method: 'POST', body: { writes: slice } });
    if (body?.writeResults?.length !== slice.length) throw Error('commit');
  }
}

export function epochCompaction({ client, baseUrl, docRoot }) {
  const pathOf = (epoch, relative) => docRoot + '/epochs/' + epoch + '/' + relative;
  const byPath = (docs, epoch) => new Map(docs.map((d) => [d.name.slice(pathOf(epoch, '').length), d]));
  const list = (epoch, relative) => listFirestoreDocs(client, baseUrl, 'epochs/' + epoch + '/' + relative);

  async function readRows(epoch) {
    const lists = [await list(epoch, 'shopping')];
    for (const domain of EXTENDED_DOMAINS) lists.push(await list(epoch, 'domains/' + domain + '/records'));
    const rows = lists.flat();
    if (rows.some((d) => !['active', 'removed'].includes(text(d.fields?.state)))) throw Error('incomplete');
    return byPath(rows, epoch);
  }

  /** `seq` 0 marks a copy that no device has touched in the new epoch yet. */
  function copyOf(relative, doc, previous) {
    const f = doc.fields;
    const revision = previous ? int(previous.fields.revision) + 1 : 1;
    const common = { generation: f.generation, revision: integer(revision), updatedAt: f.updatedAt, writer: f.writer, seq: integer(0) };
    const gone = !active(doc);
    if (!relative.startsWith('shopping/')) return { ...common, state: f.state, ...(gone ? {} : { payload: f.payload }) };
    const continued = previous && text(previous.fields.generation) === text(f.generation);
    return {
      ...common,
      state: f.state,
      kind: f.kind,
      createdRevision: continued ? previous.fields.createdRevision : integer(revision),
      qty: gone ? integer(0) : f.qty,
      addedAt: f.addedAt,
      ...(!gone && text(f.kind) === 'named' && f.label ? { label: f.label } : {}),
    };
  }

  function difference(oldRows, newRows, next) {
    const writes = [];
    for (const [relative, doc] of oldRows) {
      const copy = newRows.get(relative);
      const write = (currentDocument) =>
        writes.push({ update: { name: pathOf(next, relative), fields: copyOf(relative, doc, copy) }, currentDocument });
      if (!copy) {
        if (active(doc)) write({ exists: false });
        continue;
      }
      // A device already continued from the copy. Its newer edit wins.
      if (int(copy.fields.seq) !== 0) continue;
      const settled = active(doc)
        ? active(copy) && copy.fields.updatedAt?.timestampValue === doc.fields.updatedAt?.timestampValue
        : text(copy.fields.state) === REMOVED.stringValue;
      if (!settled) write({ updateTime: copy.updateTime });
    }
    return writes;
  }

  return {
    readRows,
    /** Fills the not yet active epoch. Leftovers of an interrupted run are cleared first. */
    async copy(epoch, next) {
      const cursors = await list(epoch, 'cursors');
      const rows = await readRows(epoch);
      const leftovers = [...(await readRows(next)).values(), ...(await list(next, 'cursors'))];
      await commitBatches(
        client,
        baseUrl,
        leftovers.map((d) => ({ delete: d.name })),
      );
      const writes = difference(rows, new Map(), next);
      // Lets a device recognize that its last shopping action arrived although the reply got lost.
      for (const [relative, { fields }] of byPath(cursors, epoch)) {
        const row = rows.get('shopping/' + text(fields?.itemId));
        if (row && active(row) && int(fields.seq) > 0)
          writes.push({
            update: { name: pathOf(next, relative), fields: { ...fields, revision: integer(1) } },
            currentDocument: { exists: false },
          });
      }
      await commitBatches(client, baseUrl, writes);
    },
    /** Carries over what devices still wrote while the copy was running. Only valid once `epoch` is closed. */
    async settle(epoch, next) {
      let late = 0;
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const writes = difference(await readRows(epoch), await readRows(next), next);
        if (!writes.length) return late;
        for (const write of writes) {
          try {
            await commitBatches(client, baseUrl, [write]);
            late++;
          } catch {
            // A device changed the copy in this moment. The next round looks at the new state.
          }
        }
      }
      throw Error('commit');
    },
    async prune(epoch) {
      const docs = [...(await list(epoch, 'cursors')), ...(await list(epoch, 'domainCursors')), ...(await readRows(epoch)).values()];
      await commitBatches(
        client,
        baseUrl,
        docs.map((d) => ({ delete: d.name })),
      );
      return docs.length;
    },
  };
}
