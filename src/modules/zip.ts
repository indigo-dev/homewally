import { sanitizeArchivePath } from './manifest';

/** Resource bounds for `.wma` Mini-App archives to protect wall tablets from oversized/malicious files. */
export const MAX_WMA_BYTES = 10 * 1024 * 1024;
export const MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
export const MAX_ZIP_FILES = 200;

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function inflateRaw(compressed: Uint8Array, limit: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Deflate decompression is not supported in this browser.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        throw new Error('Mini-app archive exceeds uncompressed size limit.');
      }
      chunks.push(value);
    }
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    out.set(ch, off);
    off += ch.byteLength;
  }
  return out;
}

/** Reads a `.wma` (ZIP) buffer safely into a path -> bytes map (supports STORED and DEFLATE). */
export async function readZip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  if (bytes.byteLength > MAX_WMA_BYTES) {
    throw new Error('Mini-app file exceeds the 10 MB size limit.');
  }
  if (bytes.byteLength < 22) {
    throw new Error('File is not a valid .wma (ZIP) archive.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (scanning backwards up to max 64 KB comment size)
  const minOff = Math.max(0, bytes.byteLength - 65557);
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= minOff; i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid .wma archive: missing ZIP directory.');

  const totalEntries = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (totalEntries > MAX_ZIP_FILES) {
    throw new Error(`Mini-app archive contains too many files (max ${MAX_ZIP_FILES}).`);
  }
  if (cdOffset + cdSize > eocd) {
    throw new Error('Invalid .wma archive: corrupted directory bounds.');
  }

  const decoder = new TextDecoder();
  const files = new Map<string, Uint8Array>();
  let totalUncompressed = 0;
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > cdOffset + cdSize || view.getUint32(pos, true) !== CD_SIG) {
      throw new Error('Invalid .wma archive: malformed ZIP entry.');
    }
    const method = view.getUint16(pos + 10, true);
    const expectedCrc = view.getUint32(pos + 16, true);
    const compSize = view.getUint32(pos + 20, true);
    const uncompSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOff = view.getUint32(pos + 42, true);

    const rawName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (rawName.endsWith('/')) continue;
    const path = sanitizeArchivePath(rawName);
    if (!path) throw new Error(`Invalid file path inside mini-app archive: "${rawName}".`);

    const remainingBudget = MAX_UNCOMPRESSED_BYTES - totalUncompressed;
    if (uncompSize > remainingBudget) {
      throw new Error('Mini-app archive exceeds uncompressed size limit.');
    }

    if (localOff + 30 > cdOffset || view.getUint32(localOff, true) !== LOCAL_SIG) {
      throw new Error(`Invalid local header for "${path}".`);
    }
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > cdOffset) {
      throw new Error(`Truncated file data for "${path}".`);
    }

    const slice = bytes.subarray(dataStart, dataStart + compSize);
    let content: Uint8Array;
    if (method === 0) {
      if (compSize !== uncompSize) throw new Error(`Corrupted stored entry size for "${path}".`);
      content = new Uint8Array(slice);
    } else if (method === 8) {
      content = await inflateRaw(slice, remainingBudget);
    } else {
      throw new Error(`Unsupported compression method (${method}) for "${path}".`);
    }
    if (content.byteLength !== uncompSize) {
      throw new Error(`Uncompressed size mismatch for "${path}".`);
    }
    if (crc32(content) !== expectedCrc) {
      throw new Error(`CRC mismatch for "${path}".`);
    }
    totalUncompressed += content.byteLength;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('Mini-app archive exceeds uncompressed size limit.');
    }
    files.set(path, content);
  }

  return files;
}

/** Creates an uncompressed (STORED) `.wma` ZIP archive from file entries (used by tests & pack CLI). */
export function createZip(entries: readonly ZipEntry[]): Uint8Array {
  const enc = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const cdChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const clean = sanitizeArchivePath(entry.name);
    if (!clean) throw new Error(`Invalid entry path "${entry.name}".`);
    const nameBytes = enc.encode(clean);
    const crc = crc32(entry.data);
    const len = entry.data.byteLength;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, LOCAL_SIG, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORED
    lv.setUint32(14, crc, true);
    lv.setUint32(18, len, true);
    lv.setUint32(22, len, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, CD_SIG, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, len, true);
    cv.setUint32(24, len, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localChunks.push(lh, entry.data);
    cdChunks.push(cd);
    offset += lh.byteLength + len;
  }

  const cdSize = cdChunks.reduce((s, c) => s + c.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, EOCD_SIG, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + 22;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const ch of localChunks) {
    out.set(ch, pos);
    pos += ch.byteLength;
  }
  for (const ch of cdChunks) {
    out.set(ch, pos);
    pos += ch.byteLength;
  }
  out.set(eocd, pos);
  return out;
}
