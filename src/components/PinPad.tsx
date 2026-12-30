import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { t } from '../i18n';
import { PIN_LENGTH } from '../lib/cyclePin';
import { haptic } from '../lib/haptics';
import './pinpad.css';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

/**
 * Digits for a PIN. `onPin` gets the complete PIN and returns the message to show when it is not accepted.
 * There is no text field on purpose: nothing is offered for saving and no keyboard covers the screen.
 */
export function PinPad({ label, paused = '', onPin }: { label: string; paused?: string; onPin: (pin: string) => string | undefined }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);

  // The last dot shows before the check, so that a wrong entry can be seen as one.
  useEffect(() => {
    if (pin.length < PIN_LENGTH) return;
    const id = window.setTimeout(() => {
      const message = onPin(pin);
      setPin('');
      if (message === undefined) return;
      haptic('error');
      setError(message);
    }, 140);
    return () => window.clearTimeout(id);
  }, [pin, onPin]);

  const add = (digit: string) => {
    if (paused || pin.length >= PIN_LENGTH) return;
    haptic('tap');
    setError('');
    setPin(pin + digit);
  };
  const back = () => setPin(pin.slice(0, -1));
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) add(e.key);
    else if (e.key === 'Backspace') back();
    else return;
    e.preventDefault();
  };

  return (
    <div className="pin-pad" ref={ref} role="group" aria-label={label} tabIndex={-1} onKeyDown={key}>
      <span className="visually-hidden" aria-live="polite">
        {pin && t('pin.count', { n: pin.length, of: PIN_LENGTH })}
      </span>
      <div className={`pin-dots ${error ? 'wrong' : ''}`} aria-hidden>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <i key={i} className={i < pin.length ? 'on' : ''} />
        ))}
      </div>
      <p className="pin-msg" role={paused ? undefined : 'status'}>
        {paused || error || label}
      </p>
      <div className="pin-keys">
        {KEYS.map((k) => (
          <button key={k} type="button" disabled={Boolean(paused)} onClick={() => add(k)}>
            {k}
          </button>
        ))}
        <button type="button" aria-label={t('pin.back')} disabled={Boolean(paused)} onClick={back}>
          ⌫
        </button>
      </div>
    </div>
  );
}
