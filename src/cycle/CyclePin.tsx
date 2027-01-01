import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PinCheck, PinLine } from '../components/PinAccess';
import { t } from '../i18n';
import { pruneCycleMember } from '../lib/cycle';
import { cyclePins, cyclePinStore, removePin, requestWipe } from '../lib/cyclePin';
import { fmt } from '../lib/dates';
import { usePersisted } from '../lib/persisted';
import type { PinResult } from '../lib/pins';
import type { Member } from '../types';

/** The closed door of one person. Forgetting the PIN never opens it; the only way out is an empty start a day later. */
export function CyclePinGate({ member, onOpen, onBack }: { member: Member; onOpen: (result: PinResult) => void; onBack: () => void }) {
  const wipeAt = usePersisted(cyclePinStore)[member.id]?.wipeAt;
  const [ask, setAsk] = useState<'request' | 'wipe' | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!wipeAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [wipeAt]);
  const due = wipeAt !== undefined && wipeAt <= now;
  return (
    <div className="cyc-private-gate cyc-pin-gate">
      <Avatar member={member} size={56} ring={false} />
      <PinCheck pins={cyclePins} member={member} onOpen={onOpen} />
      {wipeAt && (
        <p className="muted small">
          {due
            ? t('pin.wipeDue', { name: member.name })
            : t('pin.wipePlanned', {
                date: fmt(new Date(wipeAt), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }),
              })}
        </p>
      )}
      <div className="pin-actions">
        <button type="button" className="btn" onClick={onBack}>
          {t('common.back')}
        </button>
        {(!wipeAt || due) && (
          <button type="button" className={`btn ${due ? 'danger' : 'ghost'}`} onClick={() => setAsk(due ? 'wipe' : 'request')}>
            {due ? t('pin.wipeNow') : t('pin.forgot')}
          </button>
        )}
      </div>
      {ask && (
        <ConfirmDialog
          title={ask === 'wipe' ? t('pin.wipeNow') : t('pin.forgot')}
          confirmLabel={ask === 'wipe' ? t('common.delete') : t('pin.requestWipe')}
          onClose={() => setAsk(null)}
          onConfirm={() => {
            setAsk(null);
            if (ask === 'request') {
              requestWipe(member.id);
              setNow(Date.now());
              return;
            }
            // The right PIN may have stopped it on another tab in the meantime.
            const at = cyclePinStore.get()[member.id]?.wipeAt;
            if (!at || at > Date.now()) return;
            pruneCycleMember(member.id);
            removePin(member.id);
            onBack();
          }}
        >
          <p>{t(ask === 'wipe' ? 'pin.wipeText' : 'pin.forgotText', { name: member.name })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** One quiet line below the open profile: who can get in here? */
export function CyclePinLine({ member, onDone }: { member: Member; onDone: (text: string) => void }) {
  const intro = (['device', 'curious', 'forgotten', 'backup', 'calendar'] as const).map((id) => t(`pin.intro.${id}`));
  return <PinLine pins={cyclePins} intro={intro} member={member} onDone={onDone} />;
}
