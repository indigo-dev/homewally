import { openAndroidSettings } from '../native/launcher';
import { platform } from '../native/platform';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { pilot, pilotRuntime } from '../lib/familyPilot';

export function InvitationCamera({ close }: { close: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const onClose = useRef(close);
  useEffect(() => {
    const video = ref.current!;
    let stream: MediaStream | undefined,
      closed = false,
      timer: number | undefined;
    function stop() {
      closed = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
    function hide() {
      if (document.hidden) {
        stop();
        onClose.current();
      }
    }
    document.addEventListener('visibilitychange', hide);
    async function scan() {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      if (closed) return stop();
      video.srcObject = stream;
      await video.play();
      const { readImage } = await pilotRuntime();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const started = Date.now();
      function frame() {
        if (closed) return;
        try {
          if (Date.now() - started > 60000 || !stream?.active) throw Error('Camera stopped');
          if (video.readyState >= 2) {
            const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
            const w = Math.round(video.videoWidth * scale),
              h = Math.round(video.videoHeight * scale);
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
            ctx.drawImage(video, 0, 0, w, h);
            const text = readImage(ctx.getImageData(0, 0, w, h));
            if (text) {
              stop();
              onClose.current();
              void pilot('scan', text);
              return;
            }
          }
          timer = window.setTimeout(frame, 220);
        } catch {
          stop();
          setFailed(true);
        }
      }
      frame();
    }
    void scan().catch(() => {
      if (!closed) {
        stop();
        setFailed(true);
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, []);
  return (
    <section className="fs-camera-box">
      {failed ? (
        <>
          <p role="alert" className="fs-alert danger">
            {t('familyPilot.cameraError')}
          </p>
          {platform === 'android' && (
            <button type="button" className="btn" onClick={() => void openAndroidSettings('app').catch(() => {})}>
              {t('voice.openAppSettings')}
            </button>
          )}
        </>
      ) : (
        <video ref={ref} muted playsInline aria-label={t('familyPilot.camera')} />
      )}
      <div className="fs-actions">
        <button type="button" className="btn ghost" onClick={close}>
          {t('common.cancel')}
        </button>
      </div>
    </section>
  );
}
