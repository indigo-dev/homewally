import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { fmt, startOfDay } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { playSound } from '../../lib/sounds';
import { upcomingCollections, useWaste, wasteBinBodyColor, type WasteState } from '../../lib/waste';
import { useStore } from '../../store';
import { WasteBinSvg } from '../../waste/WasteBinSvg';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysUntil(today: Date, ymd: string): number {
  return Math.round((startOfDay(parseYmd(ymd)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

function countdownLabel(days: number): string {
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  return t('dashboard.inDays', { n: days });
}

export function WasteWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return <WasteView size={size} state={preview.waste} now={preview.now} onOpen={() => openModule('waste')} />;
  }
  return <WasteLive size={size} />;
}

function WasteLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { state, togglePutOut } = useWaste();
  const now = useToday();
  return (
    <WasteView
      size={size}
      state={state}
      now={now}
      onOpen={() => openModule('waste')}
      onToggle={(binId, ymd) => {
        const out = togglePutOut(binId, ymd);
        playSound(out ? 'todoDone' : 'shopPop');
        haptic('tap');
      }}
    />
  );
}

function WasteView({
  size,
  state,
  now,
  onOpen,
  onToggle,
}: {
  size: WidgetProps['size'];
  state: WasteState;
  now: Date;
  onOpen: () => void;
  onToggle?: (binId: string, ymd: string) => void;
}) {
  const { memberById } = useStore();
  const cols = upcomingCollections(state, now, 35);

  if (state.bins.filter((b) => b.active).length === 0) {
    return (
      <div className="w-waste">
        <Head icon="🗑️" iconName="waste" title={t('nav.waste')} />
        <Empty action={t('waste.addBtn')} onAction={onOpen}>
          {t('waste.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const next = cols[0];

  if (size === 's') {
    if (!next) {
      return (
        <div className="w-waste">
          <Head icon="🗑️" iconName="waste" title={t('nav.waste')} />
          <Empty>{t('waste.noneUpcoming')}</Empty>
        </div>
      );
    }
    const days = daysUntil(now, next.date);
    return (
      <div className="w-waste">
        <Head icon="🗑️" iconName="waste" title={t('nav.waste')} />
        <div className="w-waste-s">
          <WasteBinSvg
            color={next.bin.color}
            bodyColor={wasteBinBodyColor(next.bin)}
            kind={next.bin.kind}
            emblem={next.bin.emblem}
            size={46}
            putOut={next.putOut}
          />
          <strong>{next.bin.name}</strong>
          <span className="muted small">{next.putOut ? `✓ ${t('waste.putOutDone')}` : countdownLabel(days)}</span>
        </div>
      </div>
    );
  }

  const limit = size === 'm' ? 2 : 5;
  const shown = cols.slice(0, limit);

  return (
    <div className="w-waste">
      <Head icon="🗑️" iconName="waste" title={t('nav.waste')} meta={next ? countdownLabel(daysUntil(now, next.date)) : undefined} />
      <div className="w-waste-list">
        {shown.map((col) => {
          const days = daysUntil(now, col.date);
          const dateLabel = fmt(parseYmd(col.date), { weekday: 'short', day: 'numeric', month: 'short' });
          return (
            <div
              key={`${col.bin.id}:${col.date}`}
              className={`w-waste-row ${col.putOut ? 'is-out' : ''}`}
              style={{ '--bin-c': col.bin.color } as CSSProperties}
            >
              <WasteBinSvg
                color={col.bin.color}
                bodyColor={wasteBinBodyColor(col.bin)}
                kind={col.bin.kind}
                emblem={col.bin.emblem}
                size={28}
                putOut={col.putOut}
              />
              <div className="w-waste-row-main">
                <strong>{col.bin.name}</strong>
                <span>
                  {dateLabel} · {countdownLabel(days)}
                </span>
              </div>
              {col.bin.memberId && memberById.get(col.bin.memberId) && (
                <Avatar member={memberById.get(col.bin.memberId)!} size={22} ring={false} />
              )}
              {days <= 1 && onToggle && (
                <button
                  type="button"
                  className={`btn small ${col.putOut ? '' : 'primary'}`}
                  onPointerDown={stop}
                  onClick={(e) => {
                    stop(e);
                    onToggle(col.bin.id, col.date);
                  }}
                >
                  {col.putOut ? '✓' : t('waste.outShort')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
