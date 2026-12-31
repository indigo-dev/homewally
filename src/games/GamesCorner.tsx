import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useLifeSign } from '../lib/useLifeSign';
import { GlyphIcon } from '../components/Icon';
import type { Member } from '../types';
import { GameArt } from './GameArt';
import { boardValues, boardVariant, formatRecordValue, goalText, railBoard, scopedRecords, type Scope } from './leaderboard';
import { goalFor, mostTempting, runners } from './logic/rail';
import { RailFace } from './Rail';
import { ScopeToggle } from './shared';
import { GAME_IDS, GUEST, setPlayer, useGamesThemes, useRecords, type GameId } from './store';

/** Games two people can play against each other on one screen. */
const DUELS: ReadonlySet<GameId> = new Set(['minigolf', 'paddle', 'rockets', 'pool']);

export type Launch = 'play' | 'setup' | 'duel';

/**
 * The start page: a reel of games below, the family on a rail beside it. Turning the reel moves every face
 * to its place in the game that is passing the notch, so one look tells where there is something to win.
 */
export function GamesCorner({
  members,
  player,
  scope,
  onScope,
  pick,
  onPick,
  onLaunch,
}: {
  members: Member[];
  player: string;
  scope: Scope;
  onScope: (scope: Scope) => void;
  pick: number | null;
  onPick: (index: number) => void;
  onLaunch: (id: GameId, how: Launch, board: string) => void;
}) {
  const all = useRecords();
  const themes = useGamesThemes();
  const records = useMemo(() => scopedRecords(all, scope), [all, scope]);
  const ids = useMemo(() => [...members.map((m) => m.id), ...(player === GUEST ? [GUEST] : [])], [members, player]);
  const [track, size] = useSize<HTMLDivElement>();
  // upright or lying down, long or short: neighbours on the rail keep a face's width apart
  const long = Math.max(size.width, size.height) === size.width;
  const face = size.height < 160 ? (long ? 40 : 32) : 52;
  const gap = Math.min(0.34, Math.max(0.12, (face + 3) / Math.max(1, (long ? size.width : size.height) - face)));
  const games = useMemo(
    () =>
      GAME_IDS.map((id) => {
        const spec = railBoard(id, { ...all, ...records }, player);
        const values = boardValues(records, spec.key, ids);
        const at = new Map(runners(values, spec.lowerIsBetter, { gap }).map((r) => [r.id, r.at]));
        return { id, spec, values, lowerIsBetter: spec.lowerIsBetter, at };
      }),
    [all, records, ids, player, gap],
  );
  const [cur, setCur] = useState(() => pick ?? mostTempting(games, player, 2));
  const game = games[cur];

  const reel = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const shown = useRef(cur);
  const width = () => (reel.current?.firstElementChild as HTMLElement | null)?.offsetWidth || 1;

  /** faces and covers between two games: everything follows the finger */
  const place = useCallback(() => {
    const el = reel.current;
    if (!el || !track.current) return 0;
    const x = Math.max(0, Math.min(games.length - 1, el.scrollLeft / width()));
    const i = Math.floor(x);
    const from = games[i].at;
    const to = games[Math.min(games.length - 1, i + 1)].at;
    const resting = ids.filter((id) => !games[Math.round(x)].at.has(id));
    for (const run of track.current.querySelectorAll<HTMLElement>('[data-run]')) {
      const id = run.dataset.run!;
      const a = from.get(id) ?? 0;
      run.style.setProperty('--at', (a + ((to.get(id) ?? 0) - a) * (x - i)).toFixed(4));
      run.style.setProperty('--n', String(Math.max(0, resting.indexOf(id))));
    }
    [...el.children].forEach((item, n) => {
      (item as HTMLElement).style.setProperty('--far', Math.min(1, Math.abs(n - x)).toFixed(3));
    });
    return Math.round(x);
  }, [games, ids, track]);

  // a new record, person or period: faces walk to their place instead of jumping
  const placeNow = useRef(place);
  useLayoutEffect(() => {
    placeNow.current = place;
    track.current?.classList.add('ease');
    place();
  }, [place, track]);

  // the reel opens on the game that was picked, and keeps it when the screen turns
  useLayoutEffect(() => {
    const el = reel.current;
    if (!el) return;
    const rest = () => {
      el.scrollLeft = shown.current * width();
      placeNow.current();
    };
    rest();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(rest);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const onScroll = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const n = placeNow.current();
      if (n === shown.current) return;
      track.current?.classList.remove('ease');
      shown.current = n;
      setCur(n);
      onPick(n);
      haptic('tap');
    });
  };
  const turnTo = (n: number) => {
    const el = reel.current;
    if (!el || n < 0 || n >= games.length) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: n * width(), behavior: calm ? 'auto' : 'smooth' });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: games.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    turnTo(to);
    (reel.current?.children[to] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };

  const launch = (how: Launch) => {
    if (how === 'play') {
      playSound('gameStart');
      haptic('hit');
    }
    onLaunch(game.id, how, game.spec.key);
  };

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? t('games.guest');
  const aim = goalFor(game.values, player, game.lowerIsBetter);
  const goal =
    player === GUEST
      ? t('games.rail.guest')
      : aim.kind === 'first' && scope === 'month'
        ? t('games.rail.firstMonth')
        : goalText(aim, game.spec.format, nameOf);
  const order = runners(game.values, game.lowerIsBetter);
  // rarely the one in second place gives the leader a nudge
  const nudge = useLifeSign(order.length > 1, () => true);
  const variant = boardVariant(game.spec);
  const resting = ids.filter((id) => !game.at.has(id));

  return (
    <div className="corner">
      <section className="corner-stage" aria-label={t(`games.${game.id}.name`)}>
        <span key={game.id} className={`corner-cover game-art art-${game.id}`} data-game-theme={themes[game.id]} aria-hidden>
          <GameArt id={game.id} />
        </span>
        <div className="corner-info">
          <h2>{t(`games.${game.id}.name`)}</h2>
          <p className="muted">{t(`games.${game.id}.note`)}</p>
          <p className="corner-goal" aria-live="polite">
            {goal}
          </p>
        </div>
        <div className="corner-actions">
          <button type="button" className="btn primary game-start-btn" onClick={() => launch('play')}>
            ▶ {t('games.start.play')}
          </button>
          {DUELS.has(game.id) && (
            <button type="button" className="btn" onClick={() => launch('duel')}>
              {t('games.duel.together')}
            </button>
          )}
          <button type="button" className="btn" onClick={() => launch('setup')}>
            <GlyphIcon glyph="⚙" name="gear" /> {t('games.adjust')}
          </button>
        </div>
      </section>

      <div className="corner-reel-box">
        <span className="corner-notch" aria-hidden />
        <div className="corner-reel" ref={reel} onScroll={onScroll} onKeyDown={onKeyDown} role="group" aria-label={t('games.pick')}>
          {games.map((g, n) => (
            <button
              key={g.id}
              type="button"
              data-board={g.id}
              className={`corner-item game-card-${g.id}`}
              aria-current={n === cur}
              tabIndex={n === cur ? 0 : -1}
              onClick={() => (n === cur ? launch('play') : turnTo(n))}
            >
              <span className={`game-art art-${g.id}`} data-game-theme={themes[g.id]} aria-hidden>
                <GameArt id={g.id} />
              </span>
              <span className="corner-item-name">{t(`games.${g.id}.name`)}</span>
            </button>
          ))}
        </div>
      </div>

      <aside className="corner-rail" aria-label={t('games.rail.title')}>
        <div className="corner-rail-head">
          <div>
            <h3>{t('games.rail.title')}</h3>
            {variant && <span className="muted small">{variant}</span>}
          </div>
          <ScopeToggle value={scope} onChange={onScope} />
        </div>
        <div className="rail-track" ref={track} style={{ '--many': Math.max(1, resting.length - 1) } as React.CSSProperties}>
          <span className="rail-line" aria-hidden />
          {ids.map((id) => {
            const value = game.values[id];
            const me = id === player;
            const label = value === undefined ? t('games.rail.notYet') : formatRecordValue(game.spec.format, value);
            return (
              <button
                key={id}
                type="button"
                data-run={id}
                className={`rail-run ${me ? 'me' : ''} ${nudge && order[1]?.id === id ? 'nudge' : ''}`}
                aria-pressed={me}
                aria-label={`${nameOf(id)}: ${label}`}
                onClick={() => {
                  playSound('gameSelect', { pitch: 1.05 });
                  haptic('tap');
                  setPlayer(me ? GUEST : id);
                }}
              >
                <RailFace member={members.find((m) => m.id === id)} size={52} />
                <span className={`rail-label ${value === undefined ? (resting.length > 1 ? 'none gone' : 'none') : ''}`}>
                  <span>{me && id !== GUEST ? t('games.highscores.you') : nameOf(id)}</span>
                  <b>{label}</b>
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
