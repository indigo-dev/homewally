import { registerPlugin } from '@capacitor/core';
import { parseBirthdayDateString, type ImportedBirthday } from '../lib/vcard';
import { capabilities } from './platform';

interface RawContactBirthday {
  name?: string;
  date?: string;
}

interface ContactsBridgePlugin {
  getBirthdayContacts(): Promise<{ contacts?: RawContactBirthday[] }>;
}

const ContactsBridge = registerPlugin<ContactsBridgePlugin>('ContactsBridge');

export type ContactsReadResult = { ok: true; contacts: ImportedBirthday[] } | { ok: false; reason: 'unsupported' | 'denied' | 'error' };

/** Reads contacts with birthdays from Android's ContactsContract (Android only, opt-in runtime permission). */
export async function readAndroidBirthdayContacts(): Promise<ContactsReadResult> {
  if (!capabilities.nativeContacts) return { ok: false, reason: 'unsupported' };
  try {
    const res = await ContactsBridge.getBirthdayContacts();
    const raw = Array.isArray(res?.contacts) ? res.contacts : [];
    const contacts: ImportedBirthday[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      const parsed = typeof item?.date === 'string' ? parseBirthdayDateString(item.date) : null;
      if (!name || !parsed) continue;
      const key = `${name.toLowerCase()}|${parsed.month}|${parsed.day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      contacts.push({ name, ...parsed });
    }
    return { ok: true, contacts };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('denied') || msg.includes('permission')) return { ok: false, reason: 'denied' };
    return { ok: false, reason: 'error' };
  }
}
