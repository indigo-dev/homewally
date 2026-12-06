import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { locale, t } from '../i18n';
import { buildBatteryChart, useBattery } from '../lib/battery';
import { getDeviceInfo, openAndroidSettings, type DeviceInfo } from '../native/launcher';

function formatUptime(ms: number): string {
  const totalMin = Math.max(1, Math.floor(ms / 60_000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return t('apps.device.uptimeDays', { d: days, h: hours });
  if (hours > 0) return t('apps.device.uptimeHours', { h: hours, m: mins });
  return t('apps.device.uptimeMins', { m: mins });
}

function fmtOneDec(n: number): string {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
}

function fmtGbFromMb(mb: number): string {
  return fmtOneDec(mb / 1024);
}

function fmtGb(gb: number): string {
  return fmtOneDec(gb);
}

export function DeviceInfoModal({ appCount, onClose }: { appCount: number; onClose: () => void }) {
  const [info, setInfo] = useState<DeviceInfo | null>(null);
  const { status: battery, history } = useBattery();

  useEffect(() => {
    let alive = true;
    void getDeviceInfo().then((d) => {
      if (alive && d) setInfo(d);
    });
    return () => {
      alive = false;
    };
  }, []);

  const deviceTitle = useMemo(() => {
    if (!info) return t('apps.device.androidTablet');
    const mfr = info.manufacturer.trim();
    const model = info.model.trim();
    if (!mfr) return model || t('apps.device.androidTablet');
    if (model.toLowerCase().startsWith(mfr.toLowerCase())) return model;
    return `${mfr.charAt(0).toUpperCase()}${mfr.slice(1)} ${model}`.trim();
  }, [info]);

  const ramUsedMb = info?.ramTotalMb && info.ramAvailMb != null ? Math.max(0, info.ramTotalMb - info.ramAvailMb) : null;
  const ramPct = info?.ramTotalMb && ramUsedMb != null ? Math.min(100, Math.round((ramUsedMb / info.ramTotalMb) * 100)) : null;

  const storageUsedGb = info?.storageTotalGb && info.storageAvailGb != null ? Math.max(0, info.storageTotalGb - info.storageAvailGb) : null;
  const storagePct =
    info?.storageTotalGb && storageUsedGb != null ? Math.min(100, Math.round((storageUsedGb / info.storageTotalGb) * 100)) : null;

  const [nowMs] = useState(() => Date.now());
  const chart = useMemo(() => buildBatteryChart(history, nowMs, 360, 86), [history, nowMs]);

  return (
    <Modal onClose={onClose} label={t('apps.device.title')}>
      <div className="modal dev-modal">
        <div className="dev-head">
          <div className="dev-hero-graphic" aria-hidden>
            <svg viewBox="0 0 64 46" width="56" height="40">
              <rect x="3" y="3" width="58" height="40" rx="7" fill="none" stroke="currentColor" strokeWidth="3" />
              <rect x="8" y="8" width="48" height="30" rx="3" fill="currentColor" fillOpacity="0.16" />
              <circle cx="58" cy="23" r="1.5" fill="currentColor" />
              <path
                d="M18 27l7-7 6 5 9-10 6 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="dev-head-text">
            <h2>{deviceTitle}</h2>
            <div className="dev-head-pills">
              {info?.androidVersion && (
                <span className="dev-pill accent">
                  Android {info.androidVersion} · API {info.sdkInt}
                </span>
              )}
              {info?.uptimeMs != null && <span className="dev-pill">⏱ {formatUptime(info.uptimeMs)}</span>}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="dev-body">
          {/* Battery & 24h Curve – styled consistently with RAM & Storage cards */}
          <section className="dev-card dev-bat-card">
            <div className="dev-meter-head">
              <span>
                🔋 {t('apps.device.battery')}
                {battery?.charging && (
                  <span className="dev-bat-bolt" aria-hidden>
                    {' '}
                    ⚡
                  </span>
                )}
              </span>
              <strong className="dev-bat-val">{battery ? `${battery.level}%` : '—'}</strong>
            </div>
            <div className="dev-meter-track">
              <i style={{ width: `${battery?.level ?? 0}%` }} />
            </div>
            <div className="dev-bat-sub">
              <span>
                {battery
                  ? battery.full
                    ? t('apps.device.batFull')
                    : battery.charging
                      ? t('apps.device.batCharging')
                      : t('apps.device.batDischarging')
                  : t('apps.device.batUnavailable')}
              </span>
              {battery?.tempC != null && <span>· {fmtOneDec(battery.tempC)} °C</span>}
              {battery?.chargeTimeMin != null && <span>· {t('apps.device.batRemaining', { n: battery.chargeTimeMin })}</span>}
            </div>

            {chart && chart.segments.length > 0 && (
              <div className="dev-bat-chart">
                <div className="dev-chart-label muted small">{t('apps.device.batHistory')}</div>
                <div className="dev-bat-chart-box">
                  <svg viewBox="0 0 360 86" className="dev-bat-svg" preserveAspectRatio="none" aria-hidden>
                    <line x1="0" y1="22" x2="360" y2="22" className="dev-chart-grid" />
                    <line x1="0" y1="43" x2="360" y2="43" className="dev-chart-grid" />
                    <line x1="0" y1="64" x2="360" y2="64" className="dev-chart-grid" />
                    {chart.bridges.map((d, i) => (
                      <path key={`b-${i}`} d={d} className="dev-chart-grid" fill="none" />
                    ))}
                    {chart.segments.map((seg, i) => (
                      <g key={i}>
                        {seg.area && <path d={seg.area} className="dev-chart-area" />}
                        <path d={seg.line} className="dev-chart-line" />
                      </g>
                    ))}
                  </svg>
                </div>
              </div>
            )}
          </section>

          {/* RAM & Storage visual meters */}
          {(ramPct != null || storagePct != null) && (
            <div className="dev-meters-grid">
              {ramPct != null && info?.ramTotalMb && ramUsedMb != null && (
                <section className="dev-card dev-meter-card">
                  <div className="dev-meter-head">
                    <span>🧠 {t('apps.device.ram')}</span>
                    <strong>{ramPct}%</strong>
                  </div>
                  <div className="dev-meter-track">
                    <i style={{ width: `${ramPct}%` }} />
                  </div>
                  <span className="muted small">
                    {fmtGbFromMb(ramUsedMb)} / {fmtGbFromMb(info.ramTotalMb)} GB
                  </span>
                </section>
              )}
              {storagePct != null && info?.storageTotalGb && storageUsedGb != null && (
                <section className="dev-card dev-meter-card">
                  <div className="dev-meter-head">
                    <span>💾 {t('apps.device.storage')}</span>
                    <strong>{storagePct}%</strong>
                  </div>
                  <div className="dev-meter-track">
                    <i style={{ width: `${storagePct}%` }} />
                  </div>
                  <span className="muted small">
                    {fmtGb(storageUsedGb)} / {fmtGb(info.storageTotalGb)} GB ({fmtGb(info.storageAvailGb ?? 0)} GB {t('apps.device.free')})
                  </span>
                </section>
              )}
            </div>
          )}

          {/* Hardware & System Specs */}
          <section className="dev-card dev-specs-grid">
            <div className="dev-spec">
              <span className="muted small">{t('apps.device.chip')}</span>
              <strong>{info?.socModel || info?.hardware || '—'}</strong>
            </div>
            <div className="dev-spec">
              <span className="muted small">{t('apps.device.cpu')}</span>
              <strong>
                {info?.cpuCores ? `${info.cpuCores} ${t('apps.device.cores')}` : '—'}
                {info?.abi ? ` · ${info.abi}` : ''}
              </strong>
            </div>
            <div className="dev-spec">
              <span className="muted small">{t('apps.device.display')}</span>
              <strong>
                {info?.screenWidthPx && info?.screenHeightPx
                  ? `${info.screenWidthPx} × ${info.screenHeightPx} px`
                  : `${window.screen.width} × ${window.screen.height}`}
                {info?.refreshRateHz ? ` · ${info.refreshRateHz} Hz` : ''}
                {info?.densityDpi ? ` · ${info.densityDpi} dpi` : ''}
              </strong>
            </div>
            <div className="dev-spec">
              <span className="muted small">{t('apps.device.securityPatch')}</span>
              <strong>{info?.securityPatch || '—'}</strong>
            </div>
            <div className="dev-spec">
              <span className="muted small">{t('apps.device.deviceCode')}</span>
              <strong>{info?.device || '—'}</strong>
            </div>
            <div className="dev-spec">
              <span className="muted small">{t('apps.device.installedApps')}</span>
              <strong>{appCount}</strong>
            </div>
          </section>
        </div>

        <div className="dev-foot">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              void openAndroidSettings();
            }}
          >
            ⚙ {t('apps.systemSettings')}
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
