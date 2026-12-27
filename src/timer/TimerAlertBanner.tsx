import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { dismissTimer, fmtTimerClock, useTimer } from './store';

/**
 * Global banner shown inside the shared reminder stack whenever a timer finishes
 * while the user is in another Wapp (or during quiet hours when sound/TTS are muted).
 */
export function TimerAlertBanner({ onOpenTimer }: { onOpenTimer: () => void }) {
  const { activeTimers } = useTimer();
  const finished = activeTimers.filter((item) => item.done);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (finished.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [finished.length]);

  if (finished.length === 0) return null;

  return (
    <div className="event-reminders" role="region" aria-live="assertive" aria-label={t('titles.timer')}>
      {finished.map((item) => {
        const overdueSec = item.endsAt !== null ? Math.max(0, Math.floor((now - item.endsAt) / 1000)) : 0;
        return (
          <div key={item.id} className="reminder-banner clickable" role="status">
            <button type="button" className="reminder-open" onClick={onOpenTimer}>
              <span className="reminder-bar" style={{ background: 'var(--accent)' }} />
              <div className="reminder-body">
                <div className="reminder-meta">
                  <span className="reminder-when">{t('timer.done')}</span>
                  {overdueSec >= 5 && <span className="muted">· +{fmtTimerClock(overdueSec)}</span>}
                </div>
                <strong className="reminder-title">
                  <span aria-hidden>{item.icon} </span>
                  {item.label}
                </strong>
              </div>
            </button>
            <div className="reminder-actions">
              <button
                type="button"
                className="btn primary reminder-ok"
                onClick={() => {
                  dismissTimer(item.id);
                  playSound('shopPop');
                  haptic('tap');
                }}
              >
                ✓ {t('timer.dismiss')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
