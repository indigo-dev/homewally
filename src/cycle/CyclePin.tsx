import { useEffect, useReducer, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { PinPad } from '../components/PinPad';
import { t } from '../i18n';
import { pruneCycleMember } from '../lib/cycle';
import { cyclePinStore, pinPause, removePin, requestWipe, setPin, tryPin, type PinResult } from '../lib/cyclePin';
import { fmt } from '../lib/dates';
import { usePersisted } from '../lib/persisted';
import type { Member } from '../types';

/** Asks for the PIN of one person, with the pause after too many wrong entries. */
export function PinCheck({ member, onOpen }: { member: Member; onOpen: (result: PinResult) => void }) {
  usePersisted(cyclePinStore);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const seconds = Math.ceil(pinPause(member.id) / 1000);
  useEffect(() => {
    if (!seconds) return;
    const id = window.setTimeout(tick, 1000);
    return () => window.clearTimeout(id);
  }, [seconds]);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <PinPad
      label={t('pin.of', { name: member.name })}
      paused={seconds ? t('pin.paused', { time: clock }) : ''}
      onPin={(pin) => {
        const result = tryPin(member.id, pin);
        if (result === 'wrong' || result === 'paused') return t('pin.wrong');
        onOpen(result);
        return undefined;
      }}
    />
  );
}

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
      <PinCheck member={member} onOpen={onOpen} />
      {wipeAt && (
        <p className="muted small">
          {due
            ? t('pin.wipeDue', { name: member.name })
            : t('pin.wipePlanned', {
                date: fmt(new Date(wipeAt), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }),
              })}
        </p>
      )}
      <div className="cyc-pin-actions">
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

type Step = 'intro' | 'current' | 'new' | 'repeat';

/** Sets, changes or removes the PIN. With a PIN in place the current one is always asked first. */
function PinDialog({
  member,
  remove,
  onClose,
  onDone,
}: {
  member: Member;
  remove: boolean;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [step, setStep] = useState<Step>(() => (cyclePinStore.get()[member.id] ? 'current' : 'intro'));
  const [first, setFirst] = useState('');
  const title = remove ? t('pin.remove') : step === 'current' ? t('pin.change') : t('pin.setup');
  return (
    <Modal onClose={onClose} label={title}>
      <div className="modal cyc-pin-dialog">
        <h2>{title}</h2>
        {step === 'intro' && (
          <>
            <ul>
              {(['device', 'curious', 'forgotten', 'backup', 'calendar'] as const).map((id) => (
                <li key={id}>{t(`pin.intro.${id}`)}</li>
              ))}
            </ul>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={onClose}>
                {t('common.cancel')}
              </button>
              <button type="button" className="btn primary" onClick={() => setStep('new')}>
                {t('pin.choose')}
              </button>
            </div>
          </>
        )}
        {step === 'current' && (
          <PinCheck
            member={member}
            onOpen={() => {
              if (!remove) return setStep('new');
              removePin(member.id);
              onDone(t('pin.removed'));
            }}
          />
        )}
        {step === 'new' && (
          <PinPad
            key="new"
            label={t('pin.new')}
            onPin={(pin) => {
              setFirst(pin);
              setStep('repeat');
              return undefined;
            }}
          />
        )}
        {step === 'repeat' && (
          <PinPad
            key="repeat"
            label={t('pin.repeat')}
            onPin={(pin) => {
              if (pin !== first) return t('pin.mismatch');
              setPin(member.id, pin);
              onDone(t('pin.saved'));
              return undefined;
            }}
          />
        )}
        {step !== 'intro' && (
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => (step === 'repeat' ? setStep('new') : onClose())}>
              {step === 'repeat' ? t('common.back') : t('common.cancel')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** One quiet line below the open profile: who can get in here? */
export function CyclePinLine({ member, onDone }: { member: Member; onDone: (text: string) => void }) {
  const locked = Boolean(usePersisted(cyclePinStore)[member.id]);
  const [open, setOpen] = useState<'set' | 'remove' | null>(null);
  return (
    <div className="cyc-pin-line">
      <span className="muted small">{locked ? t('pin.on') : t('pin.off')}</span>
      <button type="button" className="btn" onClick={() => setOpen('set')}>
        {locked ? t('pin.change') : t('pin.setup')}
      </button>
      {locked && (
        <button type="button" className="btn" onClick={() => setOpen('remove')}>
          {t('pin.remove')}
        </button>
      )}
      {open && (
        <PinDialog
          member={member}
          remove={open === 'remove'}
          onClose={() => setOpen(null)}
          onDone={(text) => {
            setOpen(null);
            onDone(text);
          }}
        />
      )}
    </div>
  );
}
