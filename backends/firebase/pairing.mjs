import { encodeInvitation } from './invitation.mjs';
import qr from 'qrcode-generator';
import jsQR from 'jsqr';
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { projectId as localProject } from './pilot.mjs';

const formats = {
  invite: /^[0-9a-f]{48}$/,
  owner: /^[A-Za-z0-9_-]{1,128}$/,
};
function payload(kind, value, projectId = localProject) {
  if (!Object.hasOwn(formats, kind) || typeof value !== 'string' || !formats[kind].test(value)) throw Error('Invalid QR value');
  return JSON.stringify({ v: 1, projectId, kind, value });
}
export function parsePayload(text, kind, projectId = localProject) {
  if (typeof text !== 'string' || text.length > 256) throw Error('Invalid QR size');
  const data = JSON.parse(text);
  if (text !== payload(kind, data?.value, projectId)) throw Error('Unexpected QR format or project');
  return data.value;
}

// Raster with four quiet modules on each side. The pilot passes only pixels between devices.
export function renderCode(kind, value, projectId = localProject) {
  return renderText(payload(kind, value, projectId));
}
export function renderInvitation(config, id) {
  return renderText(encodeInvitation(config, id));
}
function renderText(text) {
  const symbol = qr(0, 'M');
  symbol.addData(text, 'Byte');
  symbol.make();
  const scale = 5;
  const n = symbol.getModuleCount();
  const width = (n + 8) * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!symbol.isDark(y, x)) continue;
      for (let i = 0; i < scale; i++)
        for (let j = 0; j < scale; j++) {
          const offset = 4 * (((y + 4) * scale + i) * width + (x + 4) * scale + j);
          data.fill(0, offset, offset + 3);
        }
    }
  return { data, width, height: width };
}
export function scanCode(image, kind, projectId = localProject) {
  return parsePayload(readImage(image), kind, projectId);
}
export function readImage({ data, width, height }) {
  if (
    !(data instanceof Uint8ClampedArray) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 21 ||
    height < 21 ||
    width > 2048 ||
    height > 2048 ||
    data.length !== width * height * 4
  )
    throw Error('Invalid QR image');
  return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data;
}
const inviteRef = (device, id) => doc(device.db, 'invites', id);
function hex(bytes) {
  return Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
}
async function comparison(id, uid, projectId = localProject) {
  const data = new TextEncoder().encode(JSON.stringify([projectId, id, uid]));
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
    .slice(0, 10)
    .toUpperCase();
}
export async function invite(admin, ttl = 600) {
  const id = hex(crypto.getRandomValues(new Uint8Array(24)));
  await setDoc(inviteRef(admin, id), { issuer: admin.uid, state: 'open', createdAt: serverTimestamp(), ttl });
  return { id, image: renderCode('invite', id, admin.projectId) };
}
export async function requestPairing(device, image) {
  return submitRequest(device, scanCode(image, 'invite', device.projectId));
}
export async function submitRequest(device, id) {
  if (!formats.invite.test(id)) throw Error('Invalid invitation');
  await updateDoc(inviteRef(device, id), { state: 'pending', candidate: device.uid });
  return comparison(id, device.uid, device.projectId);
}
export async function approvedCode(device) {
  const member = (await getDocFromServer(doc(device.db, 'devices', device.uid))).data();
  if (member?.active && member.role === 'admin') return 'owner';
  if (!member?.active || !['reader', 'editor'].includes(member.role) || !formats.invite.test(member.inviteId)) throw Error('Not approved');
  return comparison(member.inviteId, device.uid, device.projectId);
}
export async function inspect(admin, id) {
  const data = (await getDocFromServer(inviteRef(admin, id))).data();
  if (data?.state !== 'pending') throw Error('No pending request');
  return { uid: data.candidate, code: await comparison(id, data.candidate, admin.projectId) };
}
export async function approve(admin, id, confirmedCode, role) {
  const ref = inviteRef(admin, id);
  await runTransaction(admin.db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data?.state !== 'pending' || data.issuer !== admin.uid) throw Error('No pending request');
    if (confirmedCode !== (await comparison(id, data.candidate, admin.projectId))) throw Error('Comparison failed');
    tx.set(doc(admin.db, 'devices', data.candidate), { role, active: true, inviteId: id });
    tx.update(ref, { state: 'used' });
  });
}
export const cancel = (admin, id) => updateDoc(inviteRef(admin, id), { state: 'cancelled' });
export const listDevices = async (admin) =>
  (await getDocsFromServer(collection(admin.db, 'devices'))).docs.map((d) => ({ uid: d.id, ...d.data() }));
export const setRole = (admin, uid, role) => updateDoc(doc(admin.db, 'devices', uid), { role });
export const revoke = (admin, uid) => updateDoc(doc(admin.db, 'devices', uid), { active: false });
