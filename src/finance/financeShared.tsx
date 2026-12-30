import type { ReactNode } from 'react';
import { GlyphIcon } from '../components/Icon';
import { useModalClose } from '../components/Modal';
import { locale, t } from '../i18n';
import { dayKey, fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { parseYmd } from '../lib/dates';
import { playSound } from '../lib/sounds';
import { contrastInk } from '../lib/colors';
import type { FinancePerson } from '../lib/finance';
import type { Member } from '../types';

/** The family member behind a person of an entry. People from outside keep their name and get initials. */
export const memberOf = (ref: FinancePerson, memberById: ReadonlyMap<string, Member>): Member =>
  (ref.memberId && memberById.get(ref.memberId)) || {
    id: ref.id,
    name: ref.name,
    avatar: { type: 'initials' },
    color: 'var(--accent)',
  };

export const inkOn = (color: string) => (color.startsWith('#') ? contrastInk(color) : 'var(--accent-text)');

export const CHORE_ICONS = ['🗑️', '🍽️', '🧹', '🧽', '🪴', '🛏️', '🧺', '🐕', '🚗', '🌿', '🛒', '✨'] as const;

export const CHORE_PRESETS = [
  { key: 'trash', icon: '🗑️', cents: 100 },
  { key: 'dishwasher', icon: '🍽️', cents: 150 },
  { key: 'room', icon: '🧹', cents: 200 },
  { key: 'vacuum', icon: '🧽', cents: 250 },
  { key: 'plants', icon: '🪴', cents: 100 },
  { key: 'table', icon: '🍽️', cents: 50 },
] as const;

export const todayDate = () => dayKey(new Date());
export const compactDate = (date: string) => fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' });

const euroFormatters = new Map<string, Intl.NumberFormat>();
export const money = (cents: number) => {
  const loc = locale();
  let formatter = euroFormatters.get(loc);
  if (!formatter) {
    formatter = new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR' });
    euroFormatters.set(loc, formatter);
  }
  return formatter.format(cents / 100);
};

export function saved() {
  haptic('tap');
  playSound('eventSaved');
}

export function relativeDaysLabel(days: number): string {
  if (days === 0) return t('finance.dueToday');
  if (days === 1) return t('finance.dueTomorrow');
  if (days > 1) return t('finance.inDays', { n: days });
  if (days === -1) return t('finance.yesterday');
  return t('finance.daysAgo', { n: Math.abs(days) });
}

export function Empty({ title, hint, action, extra }: { title: string; hint: string; action?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="finance-empty">
      <span className="finance-orb" aria-hidden>
        <GlyphIcon name="finance" glyph="💶" />
      </span>
      <h3>{title}</h3>
      <p className="muted">{hint}</p>
      {action}
      {extra}
    </div>
  );
}

export function FormButtons({
  onClose,
  disabled,
  extra,
  submitLabel,
}: {
  onClose: () => void;
  disabled: boolean;
  extra?: ReactNode;
  submitLabel?: string;
}) {
  const close = useModalClose(onClose);
  return (
    <div className="modal-actions finance-form-actions">
      {extra}
      <button type="button" className="btn" onClick={close}>
        {t('common.cancel')}
      </button>
      <button type="submit" className="btn primary" disabled={disabled}>
        {submitLabel ?? t('common.save')}
      </button>
    </div>
  );
}
