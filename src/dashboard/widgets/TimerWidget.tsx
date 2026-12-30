import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { fmtTimerClock, fmtTimeOfDay, remainingSecondsOf, useTimer } from '../../timer/store';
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
  const timer = state.activeTimers[0];
  if (!timer) {
    return (
      <div className="w-timer">
        <Head icon="⏱️" iconName="timer" title={t('nav.timer')} />
        <Empty action={t('timer.widgetStart')} onAction={onOpen}>
          {t('timer.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const seconds = remainingSecondsOf(timer, nowMs);
  // The same hour disc as in the Wapp: ten minutes look the same everywhere.
  const share = timer.done ? 100 : Math.min(100, (seconds / 3600) * 100);
  const status = timer.done
    ? t('timer.done')
    : timer.paused
      ? t('timer.paused')
      : t('timer.until', { time: fmtTimeOfDay(timer.endsAt ?? nowMs) });
  return (
    <div className={`w-timer ${size}${timer.done ? ' has-done' : ''}${timer.paused && !timer.done ? ' is-paused' : ''}`}>
      <Head icon="⏱️" iconName="timer" title={t('nav.timer')} />
      <div className="dw-body w-timer-face">
        <div className="w-timer-dial">
          <svg viewBox="0 0 64 64" aria-hidden>
            <circle cx="32" cy="32" r="26" />
            <circle className="w-timer-arc" cx="32" cy="32" r="26" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - share} />
          </svg>
          <span className={`w-timer-big${Math.ceil(seconds) >= 3600 ? ' long' : ''}`}>{timer.done ? '✓' : fmtTimerClock(seconds)}</span>
        </div>
        <div className="w-timer-details">
          <strong>
            {timer.icon} {timer.label}
          </strong>
          <small>{status}</small>
        </div>
      </div>
    </div>
  );
}
