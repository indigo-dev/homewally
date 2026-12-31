import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PinCheck, PinLine } from '../components/PinAccess';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { healthPins, healthPinStore } from '../lib/healthPin';
import { usePersisted } from '../lib/persisted';
import type { PinResult } from '../lib/pins';
import type { Member } from '../types';

export const resetLabel = (at: number) =>
  fmt(new Date(at), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** The closed door of one person. The emergency card stays within reach if the person released it. */
export function HealthPinGate({
  member,
  onOpen,
  onBack,
  onEmergency,
}: {
  member: Member;
  onOpen: (result: PinResult) => void;
  onBack: () => void;
  onEmergency?: () => void;
}) {
  const resetAt = usePersisted(healthPinStore)[member.id]?.wipeAt;
  const [ask, setAsk] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!resetAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [resetAt]);
  const due = resetAt !== undefined && resetAt <= now;
  return (
    <div className="hlth-gate">
      <Avatar member={member} size={56} ring={false} />
      <PinCheck pins={healthPins} member={member} onOpen={onOpen} />
      {resetAt && (
        <p className="muted small">
          {due ? t('health.pin.resetDue', { name: member.name }) : t('health.pin.resetPlanned', { date: resetLabel(resetAt) })}
        </p>
      )}
      <div className="pin-actions">
        <button type="button" className="btn" onClick={onBack}>
          {t('common.back')}
        </button>
        {onEmergency && (
          <button type="button" className="btn" onClick={onEmergency}>
            {t('health.emergency.card')}
          </button>
        )}
        {(!resetAt || due) && (
          <button type="button" className="btn ghost" onClick={() => setAsk(true)}>
            {due ? t('health.pin.resetNow') : t('pin.forgot')}
          </button>
        )}
      </div>
      {ask && (
        <ConfirmDialog
          title={due ? t('health.pin.resetNow') : t('pin.forgot')}
          confirmLabel={due ? t('health.pin.resetNow') : t('health.pin.requestReset')}
          onClose={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false);
            if (!due) {
              healthPins.requestReset(member.id);
              setNow(Date.now());
              return;
            }
            // The right PIN may have stopped it on another tab in the meantime.
            const at = healthPinStore.get()[member.id]?.wipeAt;
            if (!at || at > Date.now()) return;
            healthPins.removePin(member.id);
            onOpen('ok');
          }}
        >
          <p>{t(due ? 'health.pin.resetText' : 'health.pin.forgotText', { name: member.name })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export function HealthPinLine({ member, onDone }: { member: Member; onDone: (text: string) => void }) {
  const intro = (['what', 'device', 'curious', 'forgotten', 'backup'] as const).map((id) => t(`health.pin.intro.${id}`));
  return <PinLine pins={healthPins} intro={intro} member={member} onDone={onDone} />;
}
