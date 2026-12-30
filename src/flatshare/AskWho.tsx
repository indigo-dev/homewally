import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { useStore } from '../store';
import type { Member } from '../types';

/** The person this device belongs to, or the only one there is. A shared wall tablet knows nobody. */
export function useKnownPerson(residents: readonly Member[]): string | undefined {
  const { deviceMemberId } = useStore();
  if (residents.length === 1) return residents[0].id;
  return residents.some((m) => m.id === deviceMemberId) ? (deviceMemberId ?? undefined) : undefined;
}

/** Asks in place who is standing there. Nothing is stored before the answer. */
export function AskWho({
  residents,
  onPick,
  onCancel,
}: {
  residents: readonly Member[];
  onPick: (memberId: string) => void;
  onCancel: () => void;
}) {
  return (
    <div className="wg-ask">
      <strong>{t('flatshare.whoAsk')}</strong>
      <PersonPicker
        mode="single"
        label={t('flatshare.whoAsk')}
        members={residents}
        value={null}
        onChange={(id) => id && onPick(id)}
        className="chip-row wg-ask-row"
        avatarSize={28}
      />
      <button type="button" className="btn wg-quiet-btn" onClick={onCancel}>
        {t('common.cancel')}
      </button>
    </div>
  );
}
