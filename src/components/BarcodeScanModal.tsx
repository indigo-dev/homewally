import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';
import { t } from '../i18n';

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue?: string }[]>;
}

interface BarcodeDetectorCtor {
  new (opts?: { formats?: string[] }): BarcodeDetectorLike;
}

const FORMATS_BY_MODE: Record<'barcode' | 'bmp', string[]> = {
  barcode: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
  bmp: ['data_matrix', 'qr_code'],
};

/**
 * Reusable camera + manual-entry scanner modal for EAN/UPC product barcodes and German BMP DataMatrix codes.
 * Uses the native WebView/browser BarcodeDetector when available and always offers a manual fallback.
 */
export function BarcodeScanModal({
  mode,
  title,
  hint,
  manualLabel,
  manualPlaceholder,
  confirmLabel,
  busy = false,
  error,
  onDetected,
  onClose,
}: {
  mode: 'barcode' | 'bmp';
  title: string;
  hint: string;
  manualLabel: string;
  manualPlaceholder: string;
  confirmLabel: string;
  busy?: boolean;
  error?: string | null;
  onDetected: (value: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manual, setManual] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  // Allow scanning another code once a previous lookup finishes or reports an error while the modal stays open.
  useEffect(() => {
    if (!busy) detectedRef.current = false;
  }, [busy, error]);

  const hasDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  useEffect(() => {
    if (!hasDetector || !navigator.mediaDevices?.getUserMedia) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;

    const start = async () => {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: BarcodeDetectorCtor }).BarcodeDetector;
        const detector = new Ctor({ formats: FORMATS_BY_MODE[mode] });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setCameraActive(true);

        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          if (!detectedRef.current) {
            try {
              const codes = await detector.detect(videoRef.current);
              const hit = codes.find((c) => typeof c.rawValue === 'string' && c.rawValue.trim());
              if (hit?.rawValue) {
                detectedRef.current = true;
                onDetectedRef.current(hit.rawValue.trim());
              }
            } catch {
              /* ignore transient frame decode errors */
            }
          }
          if (!cancelled) timer = window.setTimeout(() => void tick(), 260);
        };
        timer = window.setTimeout(() => void tick(), 350);
      } catch {
        if (!cancelled) setCameraNotice(t('common.cameraUnavailable'));
      }
    };

    void start();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [hasDetector, mode]);

  return (
    <Modal onClose={onClose} label={title}>
      <div className="modal event-editor">
        <div className="event-editor-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <p className="muted small">{hint}</p>
          {mode === 'barcode' && (
            <p className="muted small">
              {t('prepping.barcodeSource')}{' '}
              <a href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">
                Open Food Facts
              </a>{' '}
              (ODbL)
            </p>
          )}
          {hasDetector && (
            <div
              style={{
                borderRadius: 12,
                overflow: 'hidden',
                background: '#000',
                aspectRatio: '16 / 9',
                display: cameraActive ? 'block' : 'none',
              }}
            >
              <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          {cameraNotice && <p className="muted small">{cameraNotice}</p>}

          <label className="event-field">
            <span>{manualLabel}</span>
            {mode === 'bmp' ? (
              <textarea rows={4} value={manual} onChange={(e) => setManual(e.target.value)} placeholder={manualPlaceholder} />
            ) : (
              <input
                type="text"
                inputMode="numeric"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                placeholder={manualPlaceholder}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && manual.trim() && !busy) {
                    e.preventDefault();
                    onDetected(manual.trim());
                  }
                }}
              />
            )}
          </label>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="event-editor-foot">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!manual.trim() || busy} onClick={() => onDetected(manual.trim())}>
            {busy ? t('waste.icsSubLoading') : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
