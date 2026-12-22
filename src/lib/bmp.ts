import { uid } from './id';
import { DEFAULT_SLOT_TIMES, MED_ICON_COLORS, type MedIconId, type MedSlot, type Medication } from './meds';

function decodeXmlAttr(val: string): string {
  return val
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function parseAttributes(tagBody: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /\b([a-zA-Z0-9:_-]+)\s*=\s*"([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tagBody)) !== null) {
    attrs[m[1]] = decodeXmlAttr(m[2]);
  }
  return attrs;
}

function isActiveDose(raw?: string): boolean {
  if (!raw) return false;
  const s = raw.trim().replace(',', '.');
  if (!s || s === '0' || s === '0.0') return false;
  const num = Number(s);
  if (Number.isFinite(num)) return num > 0;
  return true; // fractional strings like "1/2" or "1/4"
}

function iconForForm(form?: string): MedIconId {
  const f = (form ?? '').trim().toUpperCase();
  if (/^(KAP|HKP|WKP|KAPS)/.test(f)) return 'capsule';
  if (/^(TRO|TR|LÖS|LOES|SFT|SIR)/.test(f)) return 'drops';
  if (/^(SPR|NAS|AER)/.test(f)) return 'spray';
  if (/^(INH|DA|PUL)/.test(f)) return 'inhaler';
  if (/^(SAL|CRE|GEL|LOT)/.test(f)) return 'ointment';
  if (/^(ATR|AUG)/.test(f)) return 'eyedrops';
  if (/^(PFL|TRA)/.test(f)) return 'patch';
  if (/^(INJ|PEN|FSP|AMP)/.test(f)) return 'syringe';
  if (/^(BRA|BTA)/.test(f)) return 'effervescent';
  if (/^(BTL|GRA)/.test(f)) return 'sachet';
  return 'tablet-round';
}

/**
 * Parses a German Bundeseinheitlicher Medikationsplan (BMP v2.x, KBV XML specification) payload
 * scanned from its DataMatrix barcode (or pasted as XML) into HomeWally `Medication` entries.
 */
export interface BmpReview {
  name: string;
  doses: { slot: MedSlot; amount: string }[];
}

export function parseBmpXml(xml: string, memberId?: string): { meds: Medication[]; review: BmpReview[] } {
  const review: BmpReview[] = [];
  const text = xml.trim();
  if (!text || !/<MP\b/i.test(text)) return { meds: [], review };

  const meds: Medication[] = [];
  const mRe = /<M\b([^>]*?)(?:\/>|>([\s\S]*?)<\/M>)/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = mRe.exec(text)) !== null) {
    const attrs = parseAttributes(match[1]);
    const inner = match[2] ?? '';

    const ingredients: { name: string; strength?: string }[] = [];
    const wRe = /<W\b([^>]*?)\/?\s*>/gi;
    let wm: RegExpExecArray | null;
    while ((wm = wRe.exec(inner)) !== null) {
      const wa = parseAttributes(wm[1]);
      if (wa.w) ingredients.push({ name: wa.w, strength: wa.s });
    }

    const tradeName = attrs.a || '';
    const activeNames = ingredients.map((i) => i.name).join(' / ');
    const name = (tradeName || activeNames).trim();
    if (!name) continue;

    const strengths = ingredients
      .map((i) => i.strength)
      .filter(Boolean)
      .join(' / ');
    const slots: MedSlot[] = [];
    const slotDoses: string[] = [];
    const mapping: [string, MedSlot][] = [
      ['m', 'morning'],
      ['d', 'noon'],
      ['v', 'evening'],
      ['h', 'night'],
    ];
    for (const [key, slot] of mapping) {
      if (isActiveDose(attrs[key])) {
        slots.push(slot);
        slotDoses.push(attrs[key]);
      }
    }

    const unit = attrs.du || attrs.f || '';
    if (new Set(slotDoses).size > 1) {
      review.push({ name, doses: slots.map((slot, i) => ({ slot, amount: `${slotDoses[i]} ${unit}`.trim() })) });
      continue;
    }
    const doseSummary =
      slots.length > 0
        ? [strengths, `${slotDoses[0]}${unit ? ` ${unit}` : ''}`].filter(Boolean).join(' · ')
        : [strengths, attrs.t].filter(Boolean).join(' · ') || '1×';

    const noteParts: string[] = [];
    if (tradeName && activeNames && tradeName.toLowerCase() !== activeNames.toLowerCase()) {
      noteParts.push(activeNames);
    }
    if (attrs.t) noteParts.push(attrs.t);
    if (attrs.i) noteParts.push(attrs.i);
    if (attrs.r) noteParts.push(attrs.r);

    meds.push({
      id: uid(),
      name,
      dosage: doseSummary.slice(0, 60),
      icon: iconForForm(attrs.f),
      color: MED_ICON_COLORS[idx++ % MED_ICON_COLORS.length],
      ...(memberId ? { memberId } : {}),
      ...(noteParts.length > 0 ? { notes: noteParts.join(' · ') } : {}),
      active: true,
      schedule:
        slots.length > 0
          ? {
              kind: 'daily',
              slots,
              times: Object.fromEntries(slots.map((s) => [s, DEFAULT_SLOT_TIMES[s]])),
            }
          : {
              kind: 'prn',
              slots: [],
            },
      createdAt: Date.now(),
    });
  }

  return { meds, review };
}
