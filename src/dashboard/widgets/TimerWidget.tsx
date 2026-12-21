import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { fmtTimerClock, remainingSecondsOf, useTimer } from '../../timer/store';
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
  const active = [...state.activeTimers]
    .filter((item) => !item.done)
    .sort((a, b) => remainingSecondsOf(a, nowMs) - remainingSecondsOf(b, nowMs));
  const doneCount = state.activeTimers.filter((item) => item.done).length;
  if (active.length === 0 && doneCount === 0) {
    return (
      <div className="w-timer">
        <Head icon="⏱️" iconName="timer" title={t('nav.timer')} />
        <Empty action={t('timer.widgetStart')} onAction={onOpen}>
          {t('timer.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const primary = active[0];
  const runningCount = active.filter((item) => !item.paused).length;
  const badgeText =
    doneCount > 0
      ? t('timer.done')
      : runningCount > 1
        ? t('timer.activeCount', { n: runningCount })
        : primary
          ? primary.paused
            ? primary.started
              ? t('timer.paused')
              : t('timer.ready')
            : t('timer.running')
          : t('timer.done');
  const seconds = primary ? remainingSecondsOf(primary, nowMs) : 0;
  const ratio = primary ? Math.min(1, Math.max(0, seconds / Math.max(1, primary.totalSec))) : 0;
  return (
    <div className={`w-timer ${size}`}>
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
          <span className={`w-timer-big${seconds >= 3600 ? ' long' : ''}`}>{primary ? fmtTimerClock(seconds) : '✓'}</span>
        </div>
        <div className="w-timer-details">
          <strong>{primary ? primary.icon + ' ' + primary.label : t('timer.done')}</strong>
          {primary && size === 's' && (primary.paused || doneCount > 0) && <small>{badgeText}</small>}
          {active.slice(1, size === 'l' ? 4 : size === 'm' ? 2 : 1).map((item) => (
            <div key={item.id} className="w-timer-follow">
              <span>{item.label}</span>
              {fmtTimerClock(remainingSecondsOf(item, nowMs))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
