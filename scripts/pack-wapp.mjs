#!/usr/bin/env node
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function walk(dir, list = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || /\.(wapp|wma)$/i.test(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, list);
    else if (entry.isFile()) list.push(full);
    else throw new Error(`Unsupported entry in Wapp: ${full}`);
  }
  return list;
}

function buildZip(entries) {
  const enc = new TextEncoder();
  const locals = [];
  const cds = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const len = entry.data.byteLength;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, len, true);
    lv.setUint32(22, len, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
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

    locals.push(lh, entry.data);
    cds.push(cd);
    offset += lh.byteLength + len;
  }

  const cdSize = cds.reduce((s, c) => s + c.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + cdSize + 22);
  let pos = 0;
  for (const ch of locals) {
    out.set(ch, pos);
    pos += ch.byteLength;
  }
  for (const ch of cds) {
    out.set(ch, pos);
    pos += ch.byteLength;
  }
  out.set(eocd, pos);
  return out;
}

export function packWapp(srcDir) {
  const files = walk(srcDir)
    .map((file) => ({ name: relative(srcDir, file).split('\\').join('/'), file }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name === b.name ? 0 : 1))
    .map(({ name, file }) => ({ name, data: readFileSync(file) }));
  return { files, archive: buildZip(files) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const srcArg = process.argv[2];
  if (!srcArg) {
    console.error('Usage: node scripts/pack-wapp.mjs <wapp-folder> [output.wapp]');
    process.exit(1);
  }
  const srcDir = resolve(srcArg);
  const { files, archive } = packWapp(srcDir);
  const manifest = JSON.parse(files.find(({ name }) => name === 'manifest.json')?.data.toString('utf8') ?? 'null');
  if (!manifest || !/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(manifest.id) || !manifest.entry) {
    throw new Error('manifest.json must contain a valid "id" and "entry".');
  }
  const outFile = resolve(process.argv[3] || join(srcDir, `${manifest.id}.wapp`));
  writeFileSync(outFile, archive);
  console.log(`Packed ${files.length} files (${archive.byteLength} bytes) -> ${outFile}`);
}
