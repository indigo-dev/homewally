import { useEffect, useState, type CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { fmtTimerClock, localYmdOf, remainingSecondsOf, useTimer } from '../../timer/store';
import type { TimerState } from '../../timer/types';
import type { Member } from '../../types';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function TimerWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <TimerWidgetView
        size={size}
        state={preview.timer.state}
        members={preview.timer.members}
        nowMs={preview.now.getTime()}
        onOpen={() => openModule('timer')}
      />
    );
  }
  return <TimerWidgetLive size={size} />;
}

function TimerWidgetLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const state = useTimer();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasRunning = state.activeTimers.some((item) => !item.done && !item.paused);

  useEffect(() => {
    if (!hasRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunning]);

  return <TimerWidgetView size={size} state={state} members={members} nowMs={nowMs} onOpen={() => openModule('timer')} />;
}

function TimerWidgetView({
  size,
  state,
  members,
  nowMs,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: TimerState;
  members: Member[];
  nowMs: number;
  onOpen: () => void;
}) {
  const memberById = new Map(members.map((m) => [m.id, m]));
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
        <Head icon="⏱️" title={t('nav.timer')} />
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
          <Head icon="⏱️" title={t('nav.timer')} meta={badgeText} />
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
        <Head icon="⏱️" title={t('nav.timer')} />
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
      <Head icon="⏱️" title={t('nav.timer')} meta={badgeText} />
      {primary && size === 'l' && (
        <div className="w-timer-hero">
          <span className="w-timer-big">{fmtTimerClock(remainingSecondsOf(primary, nowMs))}</span>
          <div className="w-timer-hero-meta">
            <strong>
              {primary.icon} {primary.label}
            </strong>
            <span className="muted small">
              {primary.memberId && memberById.get(primary.memberId) ? memberById.get(primary.memberId)!.name : t('timer.family')}
            </span>
          </div>
        </div>
      )}
      <div className="w-timer-list">
        {rows
          ? rows.map((item) => {
              const mem = item.memberId ? memberById.get(item.memberId) : undefined;
              return (
                <div key={item.id} className="w-timer-row" style={mem ? ({ '--t-color': mem.color } as CSSProperties) : undefined}>
                  <span aria-hidden>{item.icon}</span>
                  <span className="w-timer-row-name">{item.label}</span>
                  {mem && <Avatar member={mem} size={18} ring={false} />}
                  <span className="w-timer-row-time">{fmtTimerClock(remainingSecondsOf(item, nowMs))}</span>
                </div>
              );
            })
          : recent.map((s) => {
              const mem = s.memberId ? memberById.get(s.memberId) : undefined;
              return (
                <div key={s.id} className="w-timer-row" style={mem ? ({ '--t-color': mem.color } as CSSProperties) : undefined}>
                  <span aria-hidden>{s.icon || '⏱️'}</span>
                  <span className="w-timer-row-name">{s.subject}</span>
                  {mem && <Avatar member={mem} size={18} ring={false} />}
                  <span className="w-timer-row-time">{s.minutes}m</span>
                </div>
              );
            })}
      </div>
    </div>
  );
}
