import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import jsQR from 'jsqr';
import { Modal, useModalClose } from '../components/Modal';
import { GlyphIcon } from '../components/Icon';
import { t, useLanguage } from '../i18n';
import { openAppInfo } from '../native/launcher';

export function WappScanner({ onCode, onClose }: { onCode: (code: string) => boolean; onClose: () => void }) {
  return createPortal(
    <Modal onClose={onClose} label={t('wappsStore.scan')} layerClass="modal-backdrop wapp-scanner-layer">
      <ScannerBody onCode={onCode} onClose={onClose} />
    </Modal>,
    document.body,
  );
}

function ScannerBody({ onCode, onClose }: { onCode: (code: string) => boolean; onClose: () => void }) {
  useLanguage();
  const [mode, setMode] = useState<'camera' | 'link'>('camera');
  const [cameraAttempt, setCameraAttempt] = useState<number | null>(null);
  const [link, setLink] = useState('');
  const [invalid, setInvalid] = useState(false);
  const close = useModalClose(onClose);
  const handle = (code: string) => {
    const recognized = onCode(code);
    if (!recognized) setInvalid(true);
    return recognized;
  };
  const changeMode = () => {
    setCameraAttempt(null);
    setInvalid(false);
    setMode(mode === 'camera' ? 'link' : 'camera');
  };
  return (
    <div className="modal wapp-scanner">
      <header className="wapp-scanner-header">
        <span className="wapps-store-app-icon" aria-hidden>
          <GlyphIcon glyph="▦" name="wappQr" />
        </span>
        <div>
          <h3>{t(mode === 'camera' ? 'wappsStore.scan' : 'wappsStore.pasteLink')}</h3>
          <p>{t(mode === 'camera' ? 'wappsStore.scanGuide' : 'wappsStore.linkGuide')}</p>
        </div>
        <button className="wapp-action wapp-action--icon" type="button" aria-label={t('common.close')} onClick={close}>
          <GlyphIcon glyph="×" name="wappClose" />
        </button>
      </header>
      <div className="wapp-scanner-body">
        {mode === 'camera' ? (
          cameraAttempt !== null ? (
            <CameraPreview
              key={cameraAttempt}
              onCode={handle}
              onRetry={() => {
                setCameraAttempt(cameraAttempt + 1);
                setInvalid(false);
              }}
            />
          ) : (
            <div className="wapp-viewfinder">
              <span className="wapp-viewfinder-frame" aria-hidden />
              <button type="button" className="wapp-action wapp-action--accent wapp-viewfinder-start" onClick={() => setCameraAttempt(0)}>
                <GlyphIcon glyph="▦" name="wappQr" /> {t('wappsStore.camera')}
              </button>
            </div>
          )
        ) : (
          <form
            className="wapp-scanner-link"
            onSubmit={(event) => {
              event.preventDefault();
              handle(link);
            }}
          >
            <label htmlFor="wapp-scanner-link">{t('wappsStore.pasteLink')}</label>
            <div>
              <input
                id="wapp-scanner-link"
                className="wapp-store-input"
                type="url"
                required
                value={link}
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={invalid}
                aria-describedby={invalid ? 'wapp-scan-invalid' : undefined}
                onChange={(event) => {
                  setLink(event.target.value);
                  setInvalid(false);
                }}
              />
              <button className="wapp-action wapp-action--accent" type="submit">
                <GlyphIcon glyph="›" name="forward" /> {t('wappsStore.openLink')}
              </button>
            </div>
          </form>
        )}
        {invalid && (
          <p className="wapp-scanner-message" id="wapp-scan-invalid" role="status">
            {t('wappsStore.invalidLink')}
          </p>
        )}
      </div>
      <footer className="wapp-scanner-footer">
        <button type="button" className="wapp-action" onClick={changeMode}>
          <GlyphIcon glyph={mode === 'camera' ? '↗' : '▦'} name={mode === 'camera' ? 'wappLink' : 'wappQr'} />
          {t(mode === 'camera' ? 'wappsStore.useLink' : 'wappsStore.scan')}
        </button>
      </footer>
    </div>
  );
}

function CameraPreview({ onCode, onRetry }: { onCode: (code: string) => boolean; onRetry: () => void }) {
  const [state, setState] = useState<'starting' | 'ready' | 'failed'>('starting');
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(onCode);
  useEffect(() => {
    callback.current = onCode;
  }, [onCode]);
  useEffect(() => {
    const player = video.current;
    if (!player) return;
    let active = true;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let lastCode = '';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const readFrame = () => {
      if (!active || !ctx) return;
      if (player.readyState >= 2 && player.videoWidth > 0) {
        const width = Math.min(player.videoWidth, 480);
        const height = Math.round((player.videoHeight * width) / player.videoWidth);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        ctx.drawImage(player, 0, 0, width, height);
        const code = jsQR(ctx.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: 'dontInvert' });
        if (code && code.data !== lastCode) {
          lastCode = code.data;
          if (callback.current(code.data)) return;
        }
      }
      timer = window.setTimeout(readFrame, 180);
    };

    void (async () => {
      try {
        if (!ctx || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable.');
        const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } });
        if (!active) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        player.srcObject = stream;
        await player.play();
        if (active) setState('ready');
        readFrame();
      } catch {
        stream?.getTracks().forEach((track) => track.stop());
        if (active) setState('failed');
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      player.srcObject = null;
    };
  }, []);

  return state === 'failed' ? (
    <div className="wapp-camera-error">
      <p role="status">{t('wappsStore.cameraError')}</p>
      <div>
        <button type="button" className="wapp-action" onClick={onRetry}>
          {t('common.retry')}
        </button>
        {Capacitor.getPlatform() === 'android' && (
          <button
            type="button"
            className="wapp-action"
            onClick={() => {
              void openAppInfo('io.github.indigodev.homewally').catch(() => {});
            }}
          >
            {t('common.settings')}
          </button>
        )}
      </div>
    </div>
  ) : (
    <div className="wapp-viewfinder">
      <video ref={video} className="wapp-scanner-preview" muted playsInline aria-label={t('wappsStore.camera')} />
      <span className={`wapp-viewfinder-frame${state === 'ready' ? ' is-scanning' : ''}`} aria-hidden />
      {state === 'starting' && (
        <p className="wapp-viewfinder-status" role="status">
          {t('wappsStore.cameraStarting')}
        </p>
      )}
    </div>
  );
}
