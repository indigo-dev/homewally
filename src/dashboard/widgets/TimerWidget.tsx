import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { fmtTimerClock, fmtTimeOfDay, orderedTimers, remainingSecondsOf, useTimer } from '../../timer/store';
import type { TimerState } from '../../timer/types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function TimerWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return <TimerWidgetView size={size} state={preview.timer.state} nowMs={preview.now.getTime()} onOpen={() => openModule('timer')} />;
  }
  return <TimerWidgetLive size={size} />;
}

function TimerWidgetLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const state = useTimer();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasRunning = state.activeTimers.some((item) => !item.done && !item.paused);

  useEffect(() => {
    if (!hasRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunning]);

  return <TimerWidgetView size={size} state={state} nowMs={nowMs} onOpen={() => openModule('timer')} />;
}

function TimerWidgetView({
  size,
  state,
  nowMs,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: TimerState;
  nowMs: number;
  onOpen: () => void;
}) {
  const ordered = orderedTimers(state.activeTimers);
  if (!ordered.length) {
    return (
      <div className="w-timer">
        <Head icon="⏱️" iconName="timer" title={t('nav.timer')} />
        <Empty action={t('timer.widgetStart')} onAction={onOpen}>
          {t('timer.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const finished = ordered.find((item) => item.done);
  const primary = size === 's' ? ordered[0] : (ordered.find((item) => !item.done) ?? ordered[0]);
  const status = (item: typeof primary) =>
    item.done ? t('timer.done') : item.paused ? (item.started ? t('timer.paused') : t('timer.ready')) : t('timer.running');
  const badgeText = finished ? t('timer.finished', { label: finished.label }) : status(primary);
  const rest = ordered.filter((item) => item !== primary && item !== finished);
  const seconds = remainingSecondsOf(primary, nowMs);
  const ratio = primary.done ? 1 : Math.min(1, Math.max(0, seconds / Math.max(1, primary.totalSec)));
  return (
    <div className={`w-timer ${size}${finished ? ' has-done' : ''}`}>
      <Head icon="⏱️" iconName="timer" title={t('nav.timer')} meta={size === 's' ? undefined : badgeText} />
      <div className="dw-body w-timer-face">
        <div className="w-timer-dial">
          <svg viewBox="0 0 64 64" aria-hidden>
            <circle cx="32" cy="32" r="28" />
            <circle
              className="w-timer-arc"
              cx="32"
              cy="32"
              r="28"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 - 100 * ratio}
            />
          </svg>
          <span className={`w-timer-big${Math.ceil(seconds) >= 3600 ? ' long' : ''}`}>{primary.done ? '✓' : fmtTimerClock(seconds)}</span>
        </div>
        <div className="w-timer-details">
          <strong>
            {primary.icon} {primary.done ? t('timer.finished', { label: primary.label }) : primary.label}
          </strong>
          {size === 's' && primary.paused && !primary.done && <small>{status(primary)}</small>}
          {size === 's' && primary.done && rest.length > 0 && <small>{t('timer.more', { n: rest.length })}</small>}
          {size !== 's' && finished && !primary.done && (
            <small>{!primary.paused && primary.endsAt ? t('timer.until', { time: fmtTimeOfDay(primary.endsAt) }) : status(primary)}</small>
          )}
          {size === 'm' && finished && rest.length > 0 && (
            <small>
              {rest.every((item) => item.paused && item.started && !item.done)
                ? t('timer.pausedCount', { n: rest.length })
                : t('timer.more', { n: rest.length })}
            </small>
          )}
          {rest.slice(0, size === 'l' ? 3 : size === 'm' && !finished ? 1 : 0).map((item) => (
            <div key={item.id} className="w-timer-follow">
              <span>
                {item.label}
                {item.paused && !item.done ? ` · ${status(item)}` : ''}
              </span>
              {item.done ? status(item) : fmtTimerClock(remainingSecondsOf(item, nowMs))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
