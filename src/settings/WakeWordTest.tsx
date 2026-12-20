import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { GlyphIcon } from '../components/Icon';
import { t } from '../i18n';
import { uid } from '../lib/id';
import { openAndroidSettings } from '../native/launcher';
import { stopSpeaking } from '../native/speech';
import { onWakeWordTest } from '../native/wakeword';
import { Row } from './controls';
import './wake-word-test.css';

export interface WakeWordTestControls {
  quiet: boolean;
  voiceBusy: boolean;
  error: { id: string; permission: boolean } | null;
  onSessionChange: Dispatch<SetStateAction<string | null>>;
}

export function WakeWordTest({ controls }: { controls: WakeWordTestControls }) {
  const [open, setOpen] = useState(false);
  const hint = controls.quiet ? 'quiet' : controls.voiceBusy ? 'busy' : 'hint';
  return (
    <>
      <Row label={t('settings.voice.wakeTest.title')} hint={t(`settings.voice.wakeTest.${hint}`)}>
        <button
          type="button"
          className={open ? 'btn primary' : 'btn'}
          disabled={!open && (controls.quiet || controls.voiceBusy)}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? t('common.done') : t('settings.voice.wakeTest.start')}
        </button>
      </Row>
      {open && <TestPanel controls={controls} onClose={() => setOpen(false)} />}
    </>
  );
}

function TestPanel({ controls, onClose }: { controls: WakeWordTestControls; onClose: () => void }) {
  const [sessionId] = useState(uid);
  const [status, setStatus] = useState<'starting' | 'ready' | 'failed'>('starting');
  const [hits, setHits] = useState(0);
  const { quiet, onSessionChange } = controls;
  const startError = controls.error?.id === sessionId ? controls.error : null;

  useEffect(() => {
    if (quiet || startError) return;
    let active = true;
    let failed = false;
    let stopListening: (() => void) | undefined;
    const stopSession = () => onSessionChange((id) => (id === sessionId ? null : id));
    const fail = () => {
      if (!active) return;
      failed = true;
      window.clearTimeout(timeout);
      setStatus('failed');
      stopSession();
    };

    stopSpeaking();
    const timeout = window.setTimeout(fail, 30_000);
    void onWakeWordTest(sessionId, (event) => {
      if (!active || failed) return;
      window.clearTimeout(timeout);
      if (event === 'failed') fail();
      else {
        setStatus('ready');
        if (event === 'detected') setHits((count) => count + 1);
      }
    }).then((unsubscribe) => {
      if (!active || failed) {
        unsubscribe();
        return;
      }
      stopListening = unsubscribe;
      onSessionChange(sessionId);
    }, fail);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      stopListening?.();
      stopSession();
    };
  }, [quiet, sessionId, onSessionChange, startError]);

  const statusKey = quiet ? 'quiet' : startError?.permission ? 'permission' : startError ? 'failed' : status;
  const detected = statusKey === 'ready' && hits > 0;
  return (
    <div className="wake-word-test-inline">
      <p className="muted">{t('settings.voice.wakeTest.instructions')}</p>
      <div className="wake-word-test-result" data-detected={detected} role="status">
        <span className="wake-word-test-orb" aria-hidden>
          <GlyphIcon name="voice" glyph="🎙️" />
        </span>
        <div>
          <strong>{t(`settings.voice.wakeTest.${detected ? 'detected' : statusKey}`)}</strong>
          <div className="muted">{t('settings.voice.wakeTest.hits', { n: hits })}</div>
        </div>
      </div>
      {startError?.permission && (
        <div className="row-actions">
          <button type="button" className="btn" onClick={() => void openAndroidSettings('app')}>
            {t('voice.openAppSettings')}
          </button>
          <button type="button" className="btn primary" onClick={onClose}>
            {t('common.done')}
          </button>
        </div>
      )}
    </div>
  );
}
