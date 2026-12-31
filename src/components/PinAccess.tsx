import { useEffect, useEffectEvent, useReducer, useState } from 'react';
import { t } from '../i18n';
import { usePersisted } from '../lib/persisted';
import { PIN_IDLE_MS, type PinResult, type PinSet } from '../lib/pins';
import type { Member } from '../types';
import { Modal } from './Modal';
import { PinPad } from './PinPad';

/** A protected area closes when nobody touches it, the screen goes dark or the app is left. */
export function usePinIdle(locked: boolean, onClose: () => void) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!locked) return;
    let id = window.setTimeout(() => close(), PIN_IDLE_MS);
    const touched = () => {
      window.clearTimeout(id);
      id = window.setTimeout(() => close(), PIN_IDLE_MS);
    };
    const hidden = () => document.visibilityState === 'hidden' && close();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, touched, { passive: true }));
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.clearTimeout(id);
      events.forEach((e) => window.removeEventListener(e, touched));
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [locked]);
}

/** Asks for the PIN of one person, with the pause after too many wrong entries. */
export function PinCheck({ pins, member, onOpen }: { pins: PinSet; member: Member; onOpen: (result: PinResult) => void }) {
  usePersisted(pins.store);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const seconds = Math.ceil(pins.pinPause(member.id) / 1000);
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
        const result = pins.tryPin(member.id, pin);
        if (result === 'wrong' || result === 'paused') return t('pin.wrong');
        onOpen(result);
        return undefined;
      }}
    />
  );
}

type Step = 'intro' | 'current' | 'new' | 'repeat';

/** Sets, changes or removes the PIN. With a PIN in place the current one is always asked first. */
function PinDialog({
  pins,
  intro,
  member,
  remove,
  onClose,
  onDone,
}: {
  pins: PinSet;
  intro: readonly string[];
  member: Member;
  remove: boolean;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [step, setStep] = useState<Step>(() => (pins.hasPin(member.id) ? 'current' : 'intro'));
  const [first, setFirst] = useState('');
  const title = remove ? t('pin.remove') : step === 'current' ? t('pin.change') : t('pin.setup');
  return (
    <Modal onClose={onClose} label={title}>
      <div className="modal pin-dialog">
        <h2>{title}</h2>
        {step === 'intro' && (
          <>
            <ul>
              {intro.map((text) => (
                <li key={text}>{text}</li>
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
            pins={pins}
            member={member}
            onOpen={() => {
              if (!remove) return setStep('new');
              pins.removePin(member.id);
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
              pins.setPin(member.id, pin);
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
export function PinLine({
  pins,
  intro,
  member,
  onDone,
}: {
  pins: PinSet;
  /** what this PIN does and does not do, one sentence each */
  intro: readonly string[];
  member: Member;
  onDone: (text: string) => void;
}) {
  const locked = Boolean(usePersisted(pins.store)[member.id]);
  const [open, setOpen] = useState<'set' | 'remove' | null>(null);
  return (
    <div className="pin-line">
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
          pins={pins}
          intro={intro}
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
