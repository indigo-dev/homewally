import { useEffect, useRef } from 'react';
import { GlyphIcon } from '../components/Icon';
import { fmtTime } from '../lib/dates';
import { hourOf, lineBlocks, lineRange, onLine, spreadTokens } from '../lib/dayLine';
import { calm } from '../lib/flight';
import { useIsPhone } from '../lib/hooks';
import type { DayTaskItem } from '../modules/dayProviders';
import type { CalEvent } from '../types';
import { t } from '../i18n';

const LANES = 2;

/** The day as a line: what is planned stands on it, what is done lands on it. */
export function DayLine({
  day,
  now,
  past = false,
  events,
  done,
  complete,
  colorOf,
  onEvent,
}: {
  /** midnight of the day shown */
  day: Date;
  /** only on today */
  now?: Date;
  /** a day that is over */
  past?: boolean;
  /** timed events of the day */
  events: CalEvent[];
  done: DayTaskItem[];
  /** nothing is left */
  complete: boolean;
  colorOf: (memberIds: readonly string[]) => string;
  onEvent: (event: CalEvent) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const phone = useIsPhone(520);
  const nowHour = now && hourOf(now, day);
  const range = lineRange([
    ...events.flatMap((ev) => [hourOf(ev.start, day), hourOf(ev.end, day)]),
    ...(nowHour === undefined ? [] : [nowHour]),
  ]);
  const blocks = lineBlocks(events, day, range);
  const lanes = Math.min(LANES, Math.max(0, ...blocks.map((b) => b.lane + 1)));
  const hidden = blocks.filter((b) => b.lane >= LANES).length;
  const byKey = new Map(events.map((ev) => [ev.key, ev]));
  const nowAt = nowHour === undefined ? (past ? 100 : 0) : onLine(nowHour, range);

  const tokens = done
    .map((item) => ({ item, x: Math.min(nowAt, item.doneAt ? onLine(hourOf(new Date(item.doneAt), day), range) : nowAt) }))
    .sort((a, b) => a.x - b.x);
  const places = spreadTokens(
    tokens.map((x) => x.x),
    phone ? 11 : 6.5,
  );

  // The last thing of the day: once, everything that was done hops along the line.
  const before = useRef(complete);
  useEffect(() => {
    if (complete && !before.current && !calm())
      row.current?.querySelectorAll('.myday-token').forEach((el, i) =>
        el.animate([{ translate: '0 0' }, { translate: '0 -16px' }, { translate: '0 0' }], {
          duration: 420,
          delay: 480 + i * 70,
          easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)',
        }),
      );
    before.current = complete;
  }, [complete]);

  return (
    <div className="myday-line" style={{ ['--lanes' as string]: lanes }}>
      {blocks.length > 0 && (
        <div className="myday-line-events">
          {blocks
            .filter((b) => b.lane < LANES)
            .map((b) => {
              const ev = byKey.get(b.key)!;
              const past = nowHour !== undefined && hourOf(ev.end, day) < nowHour;
              return (
                <button
                  key={b.key}
                  type="button"
                  className={`myday-line-event ${past ? 'is-past' : ''}`}
                  style={{
                    left: `${b.left}%`,
                    width: `${b.width}%`,
                    ['--lane' as string]: b.lane,
                    ['--ev' as string]: colorOf(ev.memberIds),
                  }}
                  aria-label={`${fmtTime(ev.start)} ${ev.title}`}
                  onClick={() => onEvent(ev)}
                >
                  <span>{ev.title}</span>
                  <i style={{ left: `${(b.barLeft / b.width) * 100}%`, width: `${(b.barWidth / b.width) * 100}%` }} />
                </button>
              );
            })}
        </div>
      )}
      <div className="myday-line-track" aria-hidden="true">
        <i style={{ width: `${nowAt}%` }} />
        {now && (
          <b style={{ left: `${nowAt}%` }}>
            <span className={nowAt > 85 ? 'is-left' : nowAt < 15 ? 'is-right' : ''}>{t('myday.now')}</span>
          </b>
        )}
        <span data-day-now style={{ left: `${nowAt}%` }} />
        <span data-day-later />
      </div>
      <div className="myday-line-tokens" ref={row} role="img" aria-label={t('myday.lineDone', { n: done.length })}>
        {tokens.map(({ item }, i) => (
          <span key={item.id} className="myday-token" style={{ left: `${places[i]}%`, ['--ev' as string]: colorOf(item.memberIds) }}>
            <GlyphIcon glyph={item.emoji} name={item.iconName} />
          </span>
        ))}
      </div>
      {hidden > 0 && <p className="muted small myday-line-more">{t('myday.moreEvents', { n: hidden })}</p>}
    </div>
  );
}
