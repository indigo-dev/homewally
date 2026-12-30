// Firestore cannot store a list directly inside a list (e.g. the lesson grid of a timetable).
// Such inner lists travel as `{ '[]': [...] }` and are unpacked again on every device.
const LIST = '[]';

const isPacked = (value) => Array.isArray(value[LIST]) && Object.keys(value).length === 1;

export function encodePayload(value, inList = false) {
  if (Array.isArray(value)) {
    const list = value.filter((v) => v !== undefined).map((v) => encodePayload(v, true));
    return inList ? { [LIST]: list } : list;
  }
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, encodePayload(v)]),
  );
}

export function decodePayload(value) {
  if (Array.isArray(value)) return value.map(decodePayload);
  // Timestamps and other class instances stay as they are.
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  if (isPacked(value)) return value[LIST].map(decodePayload);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodePayload(v)]));
}

export const decodeRow = (row) => (row?.payload ? { ...row, payload: decodePayload(row.payload) } : row);
