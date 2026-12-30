import { useMemo, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { fmt } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { playSound } from '../../lib/sounds';
import {
  canMarkWaste,
  parseYmd,
  useWaste,
  useWasteSettings,
  wasteBinBodyColor,
  wasteCountdown,
  wasteDays,
  wasteStatus,
  type WasteCollection,
  type WasteDay,
  type WasteState,
} from '../../lib/waste';
import { requestWasteView } from '../../lib/wasteNav';
import { useStore } from '../../store';
import { WasteBinSvg } from '../../waste/WasteBinSvg';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function WasteWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  if (preview) return <WasteView size={size} state={preview.waste} now={preview.now} assign />;
  return <WasteLive size={size} />;
}

function WasteLive({ size }: WidgetProps) {
  const { state, togglePutOut } = useWaste();
  const { settings } = useWasteSettings();
  const now = useToday();
  return (
    <WasteView
      size={size}
      state={state}
      now={now}
      assign={settings.assignMembers}
      toggle={(c) => {
        const out = togglePutOut(c.bin.id, c.date);
        playSound(out ? 'todoDone' : 'shopPop');
        haptic('tap');
      }}
    />
  );
}

interface Props extends Pick<WidgetProps, 'size'> {
  state: WasteState;
  now: Date;
  assign: boolean;
  toggle?: (col: WasteCollection) => void;
}

function WasteView({ size, state, now, assign, toggle }: Props) {
  const { openModule } = useDash();
  const days = useMemo(() => wasteDays(state, now), [state, now]);
  const day = days[0];
  if (!day)
    return (
      <div className="w-waste">
        <Head icon="🗑️" iconName="waste" title={t('nav.waste')} />
        <Empty
          action={t('waste.tabBins')}
          onAction={() => {
            requestWasteView('bins');
            openModule('waste');
          }}
        >
          {t(!state.bins.length ? 'waste.widgetEmpty' : state.bins.some((b) => b.active) ? 'waste.noneUpcoming' : 'waste.paused')}
        </Empty>
      </div>
    );
  return <DayWidget key={day.date} size={size} now={now} assign={assign} toggle={toggle} day={day} following={days.slice(1, 3)} />;
}

function DayWidget({ size, now, assign, toggle, day, following }: Omit<Props, 'state'> & { day: WasteDay; following: WasteDay[] }) {
  const { memberById } = useStore();
  const [outside] = useState(() => new Set(day.list.filter((c) => c.putOut).map((c) => c.bin.id)));
  const sorted = [...day.list].sort((a, b) => Number(outside.has(a.bin.id)) - Number(outside.has(b.bin.id)));
  const first = sorted[0];
  const single = sorted.length === 1;
  const when = wasteCountdown(now, day.date);
  const more = sorted.length > 2 ? t('waste.more', { n: sorted.length - 2 }) : undefined;
  const meta = more ? when + ' · +' + (sorted.length - 2) : when;
  const date = (d: WasteDay) => fmt(parseYmd(d.date), { weekday: 'short', day: 'numeric', month: 'short' });
  const icon = (c: WasteCollection, n: number) => (
    <WasteBinSvg key={c.bin.id} {...c.bin} bodyColor={wasteBinBodyColor(c.bin)} size={n} putOut={c.putOut} />
  );
  return (
    <div className={'w-waste ' + size}>
      <Head icon="🗑️" iconName="waste" title={t('nav.waste')} meta={size === 's' ? undefined : meta} />
      {size === 's' ? (
        <div className="w-waste-s">
          <div>{sorted.slice(0, 2).map((c) => icon(c, 54))}</div>
          <strong>{single ? first.bin.name : when}</strong>
          <span className="muted small">{single ? (first.putOut ? '✓ ' + when : when) : wasteStatus(day)}</span>
        </div>
      ) : (
        <div className="w-waste-list">
          {size === 'l' && (
            <div className="w-waste-summary muted small">
              {date(day)}
              {!single && ' · ' + wasteStatus(day)}
            </div>
          )}
          {sorted.slice(0, 2).map((c) => {
            const member = assign && c.bin.memberId ? memberById.get(c.bin.memberId) : undefined;
            return (
              <div key={c.bin.id} className="w-waste-row">
                {icon(c, 40)}
                <strong>{c.bin.name}</strong>
                {member && <Avatar member={member} size={22} ring={false} />}
                {canMarkWaste(now, c.date, c.putOut) && (
                  <button
                    type="button"
                    className={'btn small ' + (c.putOut ? 'done' : 'primary')}
                    aria-pressed={c.putOut}
                    aria-label={c.bin.name + ' · ' + t(c.putOut ? 'waste.putOutDone' : 'waste.markPutOut')}
                    onPointerDown={stop}
                    onClick={(e) => {
                      stop(e);
                      toggle?.(c);
                    }}
                  >
                    {c.putOut ? '✓ ' : ''}
                    <span>{t(c.putOut ? 'waste.outShort' : 'waste.markPutOut')}</span>
                  </button>
                )}
              </div>
            );
          })}
          {size === 'l' && more && <span className="w-waste-more muted small">{more}</span>}
          {following.length > 0 && (
            <div className={'w-waste-next' + (single ? ' single' : '')}>
              {size === 'l' && <div className="dw-group-label">{t('waste.after')}</div>}
              {following.slice(0, size === 'l' ? 2 : 1).map((d) => (
                <div key={d.date} className="w-waste-row">
                  {icon(d.list[0], 32)}
                  <strong>{d.list.map((c) => c.bin.name).join(' · ')}</strong>
                  <span className="muted small">{date(d)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
