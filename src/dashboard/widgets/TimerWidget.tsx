import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { fmtTimerClock, localYmdOf, remainingSecondsOf, useTimer } from '../../timer/store';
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
  const todayKey = localYmdOf(nowMs);
  const todaySessions = state.sessions.filter((s) => localYmdOf(s.at) === todayKey);
  const todayMin = todaySessions.reduce((sum, s) => sum + s.minutes, 0);

  if (active.length === 0 && doneCount === 0 && state.sessions.length === 0) {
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
          : `${todayMin} ${t('timer.minShort')}`;

  if (size === 's') {
    if (primary) {
      const rem = remainingSecondsOf(primary, nowMs);
      return (
        <div className="w-timer">
          <Head icon="⏱️" iconName="timer" title={t('nav.timer')} meta={badgeText} />
          <div className="w-timer-s">
            <span className="w-timer-big">{fmtTimerClock(rem)}</span>
            <strong>
              {primary.icon} {primary.label}
            </strong>
          </div>
        </div>
      );
    }
    return (
      <div className="w-timer">
        <Head icon="⏱️" iconName="timer" title={t('nav.timer')} />
        <div className="w-timer-s">
          <span className="w-timer-big">
            {doneCount > 0 ? '✓' : todayMin}
            {doneCount === 0 && <small>m</small>}
          </span>
          <strong>{doneCount > 0 ? t('timer.done') : t('timer.completedToday')}</strong>
        </div>
      </div>
    );
  }

  const rows = active.length > 0 ? active.slice(0, size === 'm' ? 2 : 4) : null;
  const recent = state.sessions.slice(0, size === 'm' ? 2 : 4);

  return (
    <div className="w-timer">
      <Head icon="⏱️" iconName="timer" title={t('nav.timer')} meta={badgeText} />
      {primary && size === 'l' && (
        <div className="w-timer-hero">
          <span className="w-timer-big">{fmtTimerClock(remainingSecondsOf(primary, nowMs))}</span>
          <div className="w-timer-hero-meta">
            <strong>
              {primary.icon} {primary.label}
            </strong>
            <span className="muted small">{t(`timer.categories.${primary.category}`)}</span>
          </div>
        </div>
      )}
      <div className="w-timer-list">
        {rows
          ? rows.map((item) => (
              <div key={item.id} className="w-timer-row">
                <span aria-hidden>{item.icon}</span>
                <span className="w-timer-row-name">{item.label}</span>
                <span className="w-timer-row-time">{fmtTimerClock(remainingSecondsOf(item, nowMs))}</span>
              </div>
            ))
          : recent.map((s) => (
              <div key={s.id} className="w-timer-row">
                <span aria-hidden>{s.icon || '⏱️'}</span>
                <span className="w-timer-row-name">{s.subject}</span>
                <span className="w-timer-row-time">{s.minutes}m</span>
              </div>
            ))}
      </div>
    </div>
  );
}
