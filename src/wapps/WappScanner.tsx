import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import jsQR from 'jsqr';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import { openAppInfo } from '../native/launcher';

export function WappScanner({ onCode, onClose }: { onCode: (code: string) => boolean; onClose: () => void }) {
  return (
    <Modal onClose={onClose} label={t('wappsStore.scan')}>
      <ScannerBody onCode={onCode} onClose={onClose} />
    </Modal>
  );
}

function ScannerBody({ onCode, onClose }: { onCode: (code: string) => boolean; onClose: () => void }) {
  const [recording, setRecording] = useState(false);
  const [link, setLink] = useState('');
  const [invalid, setInvalid] = useState(false);
  const close = useModalClose(onClose);
  const handle = (code: string) => {
    const recognized = onCode(code);
    setInvalid(!recognized);
    return recognized;
  };
  return (
    <div className="modal wapp-scanner">
      <h3>{t('wappsStore.scan')}</h3>
      {recording ? (
        <CameraPreview onCode={handle} />
      ) : (
        <button type="button" className="btn primary" onClick={() => setRecording(true)}>
          {t('wappsStore.camera')}
        </button>
      )}
      <form
        className="wapp-scanner-link"
        onSubmit={(event) => {
          event.preventDefault();
          handle(link);
        }}
      >
        <label htmlFor="wapp-scanner-link">{t('wappsStore.pasteLink')}</label>
        <input
          id="wapp-scanner-link"
          className="wapp-store-input"
          type="url"
          required
          value={link}
          onChange={(event) => setLink(event.target.value)}
        />
        <button className="btn" type="submit">
          {t('wappsStore.openLink')}
        </button>
      </form>
      {invalid && <p role="status">{t('wappsStore.invalidLink')}</p>}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={close}>
          {t('common.close')}
        </button>
      </div>
    </div>
  );
}

function CameraPreview({ onCode }: { onCode: (code: string) => boolean }) {
  const [failed, setFailed] = useState(false);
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
        if (code && callback.current(code.data)) return;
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
        readFrame();
      } catch {
        stream?.getTracks().forEach((track) => track.stop());
        if (active) setFailed(true);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      player.srcObject = null;
    };
  }, []);

  return failed ? (
    <div role="status">
      <p>{t('wappsStore.cameraError')}</p>
      {Capacitor.getPlatform() === 'android' && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            void openAppInfo('io.github.indigodev.homewally').catch(() => {});
          }}
        >
          {t('common.settings')}
        </button>
      )}
    </div>
  ) : (
    <video ref={video} className="wapp-scanner-preview" muted playsInline aria-label={t('wappsStore.camera')} />
  );
}
