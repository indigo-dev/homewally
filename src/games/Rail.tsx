import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { locale, t } from '../i18n';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useIsPhone } from '../lib/hooks';
import { useStore } from '../store';
import type { Member } from '../types';
import { Avatar } from '../components/Avatar';
import { boardValues, formatRecordValue, GAME_BOARDS, goalText, scopedRecords, type RecordFormat, type Scope } from './leaderboard';
import { onLive, useLive } from './live';
import { crossed, goalFor, liveAt, runners } from './logic/rail';
import { RoundContext } from './round';
import { GUEST, useRecords, type Records } from './store';

/** Face on the rail; the guest has no picture of their own. */
export function RailFace({ member, size }: { member?: Member; size: number }) {
  return member ? (
    <Avatar member={member} size={size} ring={false} />
  ) : (
    <span className="rail-guest" style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden>
      👤
    </span>
  );
}

export const placeStyle = (at: number, slot = 0) => ({ '--at': at, '--n': slot }) as CSSProperties;

/** Lying across a phone the rail is shorter: faces need a bigger share of it to stay apart. */
const PHONE_GAP = 0.155;

/** Values on the rail are read in passing: no unit, only the number. */
export const railValue = (format: RecordFormat, value: number) =>
  format === 'time' ? formatRecordValue('time', value) : Math.floor(value).toLocaleString(locale());

/** Compares with the chosen records; on the first of a month nobody has played yet, so the lasting ones step in. */
function useRivals(board: string | undefined) {
  const round = useContext(RoundContext);
  const records = useRecords();
  const { members } = useStore();
  const gap = useIsPhone() ? PHONE_GAP : undefined;
  const spec = GAME_BOARDS.find((b) => b.key === board);
  const player = round?.player ?? GUEST;
  const scope: Scope = round?.scope ?? 'ever';
  const rivals = useMemo(() => {
    if (!spec) return [];
    const ids = members.map((m) => m.id).filter((id) => id !== player);
    const of = (r: Records) => runners(boardValues(r, spec.key, ids), spec.lowerIsBetter, { gap, even: true });
    const chosen = of(scopedRecords(records, scope));
    return chosen.length ? chosen : of(records);
  }, [spec, members, player, records, scope, gap]);
  return { spec, player, rivals, members, records };
}

/** The sentence under a finished round: what is still missing, measured with this round's result. */
export function useRoundGoal(): string | null {
  const live = useLive();
  const { spec, player, rivals, members } = useRivals(live?.board);
  if (!live || !spec || !rivals.length || live.value <= 0) return null;
  const values = Object.fromEntries(rivals.map((r) => [r.id, r.value]));
  const goal = goalFor({ ...values, [player]: Math.floor(live.value) }, player, spec.lowerIsBetter);
  return goalText(goal, spec.format, (id) => members.find((m) => m.id === id)?.name ?? '');
}

/**
 * The family beside a running round: the own face climbs with every point (or sinks with time and
 * strokes), and whoever is passed has to make way.
 */
export function RoundRail(): ReactNode {
  const live = useLive();
  const phase = useContext(RoundContext)?.phase;
  const { spec, player, rivals, members, records } = useRivals(live?.board);
  const [event, setEvent] = useState<{ ids: string[]; text: string; at: number; good: boolean; n: number } | null>(null);
  const seen = useRef(0);

  // the old best stays on the rail while it is being beaten
  const roundKey = `${player}:${live?.board}`;
  const own = spec ? records[spec.key]?.[player] : undefined;
  const [start, setStart] = useState<{ key: string; phase?: string; own?: number }>({ key: '' });
  const fresh = phase === 'playing' && start.phase !== 'playing' && (live?.value ?? 0) === 0;
  if (start.key !== roundKey || start.phase !== phase)
    setStart({ key: roundKey, phase, own: start.key !== roundKey || fresh ? own : start.own });

  useEffect(() => {
    if (!spec) return;
    // a win counts when it is complete, not on the way there
    const step = (v: number) => (spec.format === 'wins' ? Math.floor(v) : v);
    return onLive((now, before) => {
      if (!now || !before || now.board !== before.board || now.board !== spec.key) return;
      const ids = crossed(step(before.value), step(now.value), rivals);
      if (!ids.length) return;
      const last = ids[ids.length - 1];
      const name = members.find((m) => m.id === last)?.name ?? '';
      const good = !spec.lowerIsBetter;
      setEvent({
        ids,
        text: t(good ? 'games.rail.passed' : 'games.rail.passedBy', { name }),
        at: rivals.find((r) => r.id === last)?.at ?? 0.5,
        good,
        n: ++seen.current,
      });
      if (good) {
        playSound('gamePowerup');
        haptic('combo');
      }
    });
  }, [spec, rivals, members]);
  useEffect(() => {
    if (!event) return;
    const id = window.setTimeout(() => setEvent(null), 1300);
    return () => window.clearTimeout(id);
  }, [event]);

  if (!live || !spec) return null;
  const at = liveAt(live.value, rivals, spec.lowerIsBetter);
  const me = members.find((m) => m.id === player);
  const near = (y: number) => Math.abs(y - at) < 0.1;
  const old = start.own === undefined || spec.format === 'wins' ? undefined : liveAt(start.own, rivals, spec.lowerIsBetter);
  return (
    <aside className="round-rail" aria-label={t('games.rail.title')}>
      <div className="rail-track">
        <span className="rail-line" aria-hidden>
          <i style={{ ...placeStyle(at), background: me?.color }} />
        </span>
        {old !== undefined && <span className="rail-old" style={placeStyle(old)} title={t('games.stats.best')} aria-hidden />}
        {rivals.map((r) => (
          <div key={r.id} className={`rail-run ${event?.ids.includes(r.id) ? 'duck' : ''}`} style={placeStyle(r.at)}>
            <RailFace member={members.find((m) => m.id === r.id)} size={40} />
            <span className={`rail-label ${near(r.at) ? 'gone' : ''}`}>
              <b>{railValue(spec.format, r.value)}</b>
            </span>
          </div>
        ))}
        <div className="rail-run me" style={placeStyle(at)}>
          <RailFace member={me} size={40} />
          <span className="rail-label">
            <b>{railValue(spec.format, live.value)}</b>
          </span>
        </div>
        {event && (
          <span key={event.n} className={`rail-shout ${event.good ? 'good' : ''}`} style={placeStyle(event.at)} role="status">
            {event.text}
          </span>
        )}
      </div>
    </aside>
  );
}
