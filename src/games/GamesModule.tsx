import { memo, useCallback, useEffect, useLayoutEffect, useRef, type RefObject, useMemo, useState, type ComponentType } from 'react';
import { locale, t } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmtHour } from '../lib/dates';
import { onGameRequest } from '../lib/gamesNav';
import { updateSoundSettings, useSoundSettings } from '../lib/sounds';
import { WappToolbar } from '../components/ViewTabs';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { RoundContext, type Phase, type Round, type Side } from './round';
import { usePlayTime } from './usePlayTime';
import { useStore } from '../store';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon } from '../components/Icon';
import { Minefield } from './Minefield';
import { TilePairs } from './TilePairs';
import { Gems } from './Gems';
import { Paddle } from './Paddle';
import { BrickBreaker } from './BrickBreaker';
import { RocketDuel } from './RocketDuel';
import { Pool } from './Pool';
import { Minigolf } from './Minigolf';
import { Pinball } from './Pinball';
import { SkyHopper } from './SkyHopper';
import { FlappyWing } from './FlappyWing';
import { LittleThings } from './LittleThings';
import { GamesCorner, type Launch } from './GamesCorner';
import { buildLeaderboard, formatRecordValue, scopedRecords, type Scope } from './leaderboard';
import { nextInLine } from './logic/rail';
import { RoundRail } from './Rail';
import { ScopeToggle } from './shared';
import {
  GUEST,
  remainingSeconds,
  clockTime,
  gate,
  monthRecords,
  setPlayer,
  useGamesSettings,
  usePlayedToday,
  usePlayer,
  useRecords,
  type GameId,
} from './store';
import './games.css';

const GAMES: Record<GameId, ComponentType<{ player: string; initialBoard?: string }>> = {
  mines: Minefield,
  tiles: TilePairs,
  gems: Gems,
  minigolf: Minigolf,
  paddle: Paddle,
  rockets: RocketDuel,
  pool: Pool,
  bricks: BrickBreaker,
  pinball: Pinball,
  hopper: SkyHopper,
  flappy: FlappyWing,
  things: LittleThings,
};
const NO_WINS: [number, number] = [0, 0];
const MEDALS = ['🥇', '🥈', '🥉'];
const ActiveGameSlot = memo(function ActiveGameSlot({ id, player, board }: { id: GameId; player: string; board?: string }) {
  const Comp = GAMES[id];
  return <Comp player={player} initialBoard={board} />;
});
export type GameNavigation = { leave: (next: () => void) => void; back: () => void; pauseRound?: () => void };
type Tab = 'games' | 'records';
export function GamesModule({
  onOpenSettings,
  navigation: navigationRef,
  interrupted = false,
}: {
  onOpenSettings?: () => void;
  navigation?: RefObject<GameNavigation | null>;
  interrupted?: boolean;
}) {
  useMinute();
  const now = new Date();
  const cfg = useGamesSettings();
  const sounds = useSoundSettings();
  const soundOn = sounds.enabled && sounds.games;
  const toggleSound = () => updateSoundSettings(soundOn ? { games: false } : { enabled: true, games: true });
  const played = usePlayedToday(now);
  const open = gate(cfg, now, played);
  const { members } = useStore();
  const stored = usePlayer();
  // a player who was removed from the family plays as guest
  const player = stored === GUEST || members.some((m) => m.id === stored) ? stored : GUEST;
  const records = useRecords();
  const [tab, setTab] = useState<Tab>('games');
  const [game, setGame] = useState<{ id: GameId; board?: string } | null>(null);
  const [phase, setPhase] = useState<Phase>('setup');
  const [paused, setPaused] = useState(false);
  const [pendingExit, setPendingExit] = useState<(() => void) | null>(null);
  const [launch, setLaunch] = useState(0);
  const [roundPlayer, setRoundPlayer] = useState(player);
  // a month nobody has played in yet has nothing to show: open on the lasting records then
  const [scope, setScope] = useState<Scope>(() => (Object.keys(monthRecords(records)).length ? 'month' : 'ever'));
  const [pick, setPick] = useState<number | null>(null);
  const auto = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const origin = useRef<{ top: number; key: string } | null>(null);
  const lb = useMemo(() => buildLeaderboard(scopedRecords(records, scope), members), [records, scope, members]);
  const playing = phase === 'playing' && !!game && open.open;
  const pause = useCallback(() => setPaused(true), []);
  const leave = useCallback(() => {
    setGame(null);
    setPhase('setup');
    setPaused(false);
    setPendingExit(null);
  }, []);
  const nameOf = useCallback((id: string) => members.find((m) => m.id === id)?.name ?? t('games.guest'), [members]);
  const ids = useMemo(() => members.map((m) => m.id), [members]);
  const nextId = nextInLine(ids, roundPlayer);
  const takeAuto = useCallback(() => {
    const was = auto.current;
    auto.current = false;
    return was;
  }, []);
  const again = useCallback((restart: () => void, next?: string) => {
    auto.current = true;
    if (next) {
      setPlayer(next);
      setRoundPlayer(next);
    }
    restart();
  }, []);

  // the other one in a duel: whoever was chosen, else the next at the table, else a guest
  const [chosenRival, setChosenRival] = useState<string | null>(null);
  const rivalOk = chosenRival !== null && chosenRival !== roundPlayer && (chosenRival === GUEST || ids.includes(chosenRival));
  const rival = rivalOk ? chosenRival : (nextId ?? GUEST);
  const setRival = useCallback(
    (id: string) => {
      // taking the other one's place swaps the two
      if (id === roundPlayer) setPlayer(rival);
      setChosenRival(id);
    },
    [roundPlayer, rival],
  );
  const pair = `${roundPlayer}:${rival}`;
  const [wins, setWins] = useState<{ pair: string; count: [number, number] }>({ pair: '', count: [0, 0] });
  const tally = wins.pair === pair ? wins.count : NO_WINS;
  const countWin = useCallback(
    (side: Side) =>
      setWins((w) => {
        const [l, r] = w.pair === pair ? w.count : NO_WINS;
        return { pair, count: side === 'left' ? [l + 1, r] : [l, r + 1] };
      }),
    [pair],
  );
  const round = useMemo<Round>(() => {
    // two guests have no names to tell them apart: then the sides do
    const anonymous = roundPlayer === GUEST && rival === GUEST;
    return {
      phase,
      paused,
      setPhase,
      pause,
      leave,
      fromRecords: tab === 'records',
      player: roundPlayer,
      scope,
      takeAuto,
      again,
      next: nextId ? { id: nextId, name: nameOf(nextId) } : undefined,
      rival,
      setRival,
      names: anonymous ? [t('games.duel.left'), t('games.duel.right')] : [nameOf(roundPlayer), nameOf(rival)],
      tally,
      countWin,
    };
  }, [phase, paused, pause, leave, tab, roundPlayer, scope, takeAuto, again, nextId, nameOf, rival, setRival, tally, countWin]);
  usePlayTime(playing && !paused && !interrupted, cfg, played);
  const remaining = remainingSeconds(cfg, now, played);
  const closingFirst = !cfg.dailyMinutes || remaining < cfg.dailyMinutes * 60 - played;
  const time = Number.isFinite(remaining) ? (
    <span className={`game-stat ${remaining <= 60 ? 'warn' : 'muted'}`} role="status">
      {closingFirst && (!playing || paused || remaining > 60)
        ? t('games.closes', { time: fmtHour(cfg.to) })
        : remaining <= 60
          ? t('games.remaining', { n: Math.ceil(remaining) })
          : t('games.left', { n: Math.ceil(remaining / 60) })}
    </span>
  ) : null;
  if (!open.open && game) leave();
  if (phase === 'setup' && player !== roundPlayer) setRoundPlayer(player);
  if (playing && interrupted && !paused) pause();
  useLayoutEffect(() => {
    if (game || !origin.current || !scroll.current) return;
    const { top, key } = origin.current;
    scroll.current.scrollTop = top;
    scroll.current.querySelector<HTMLElement>(`[data-board="${key}"]`)?.focus({ preventScroll: true });
    origin.current = null;
  }, [game, open.open]);
  const guard = useCallback(
    (next: () => void) => {
      if (!playing) return next();
      pause();
      setPendingExit(() => next);
    },
    [playing, pause],
  );
  useEffect(
    () =>
      onGameRequest((target, requestedPlayer) => {
        if (!open.open) return;
        guard(() => {
          leave();
          if (requestedPlayer) setPlayer(requestedPlayer);
          origin.current = null;
          setTab(target === 'records' && Object.keys(records).length ? 'records' : 'games');
          if (target && target !== 'records') {
            setLaunch((n) => n + 1);
            auto.current = false;
            setGame({ id: target });
          }
        });
      }),
    [guard, leave, records, open.open],
  );
  useEffect(() => {
    if (!game || !open.open) return;
    const back = () => {
      if (pendingExit) setPendingExit(null);
      else if (!playing) leave();
      else if (paused) guard(leave);
      else pause();
    };
    if (navigationRef) navigationRef.current = { back, leave: guard, pauseRound: playing ? pause : undefined };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      back();
    };
    const hide = () => {
      if (playing) pause();
    };
    const visibility = () => {
      if (document.hidden) hide();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', hide);
    window.addEventListener('keydown', key);
    return () => {
      if (navigationRef) navigationRef.current = null;
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('keydown', key);
    };
  }, [game, playing, paused, pendingExit, guard, leave, pause, navigationRef, open.open]);
  const selectedPlayerSet = useMemo(() => (player !== GUEST ? new Set([player]) : new Set<string>()), [player]);

  if (!open.open) {
    return (
      <>
        {onOpenSettings && <ModuleHeader title={t('titles.games')} onSettings={onOpenSettings} />}
        <main className="view games-locked">
          <div className="games-locked-box">
            <span className="games-locked-icon" aria-hidden>
              {open.reason === 'hours' ? '🌙' : '⏳'}
            </span>
            <h2>{open.reason === 'hours' ? t('games.locked.hours', { from: cfg.from, to: cfg.to }) : t('games.locked.time')}</h2>
            <p className="muted">{open.reason === 'hours' ? t('games.locked.hoursHint') : t('games.locked.timeHint')}</p>
            {onOpenSettings && (
              <button className="btn" onClick={onOpenSettings}>
                <GlyphIcon glyph="⚙" name="gear" /> {t('games.settings')}
              </button>
            )}
          </div>
        </main>
      </>
    );
  }

  if (game) {
    const active = phase !== 'setup';
    const name = members.find((m) => m.id === roundPlayer)?.name ?? t('games.guest');
    return (
      <main className={`view games-view ${active ? 'round-active' : ''}`}>
        {!active && (
          <div className="games-head">
            <button className="btn" onClick={leave}>
              ‹ {t(tab === 'records' ? 'games.records' : 'games.back')}
            </button>
            <button
              type="button"
              className="btn"
              aria-pressed={!soundOn}
              aria-label={soundOn ? t('games.soundOn') : t('games.soundOff')}
              onClick={toggleSound}
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
            {time}
          </div>
        )}
        <div className="round-content" inert={paused}>
          {playing && time && <div className="round-time">{time}</div>}
          <RoundContext.Provider value={round}>
            <div className="round-table">
              <ActiveGameSlot
                key={`${launch}:${game.board ?? game.id}`}
                id={game.id}
                player={active ? roundPlayer : player}
                board={game.board}
              />
              {active && <RoundRail />}
            </div>
          </RoundContext.Provider>
        </div>
        {paused && (
          <div className="round-pause" inert={!!pendingExit}>
            <section>
              <span>
                {name} · {t(`games.${game.id}.name`)}
              </span>
              <h2>{t('games.paused')}</h2>
              {time}
              <button className="btn primary" autoFocus onClick={() => setPaused(false)}>
                {t('games.resume')}
              </button>
              <button type="button" className="btn" aria-pressed={!soundOn} onClick={toggleSound}>
                {soundOn ? `🔊 ${t('games.soundOn')}` : `🔇 ${t('games.soundOff')}`}
              </button>
              <details>
                <summary>{t('games.start.howToPlay')}</summary>
                {t(game.id === 'tiles' ? 'games.tiles.rule' : `games.${game.id}.hint`)}
              </details>
              <button className="btn" onClick={() => guard(leave)}>
                {t('games.leave')}
              </button>
            </section>
          </div>
        )}
        {pendingExit && (
          <ConfirmDialog
            title={t('games.leave')}
            confirmLabel={t('games.leave')}
            onClose={() => setPendingExit(null)}
            onConfirm={() => {
              leave();
              pendingExit();
            }}
          >
            {t('games.discard')}
          </ConfirmDialog>
        )}
      </main>
    );
  }
  const startGame = (id: GameId, board: string) => {
    origin.current = { key: board, top: scroll.current?.scrollTop ?? 0 };
    auto.current = true;
    setGame({ id, board });
  };
  const launchGame = (id: GameId, how: Launch, board: string) => {
    origin.current = { key: id, top: 0 };
    auto.current = how === 'play';
    setGame({ id, board: how === 'duel' ? 'duo' : board });
  };
  const topCrowns = lb.ranking[0]?.crowns ?? 0;

  return (
    <>
      {onOpenSettings && (
        <ModuleHeader
          title={t('titles.games')}
          onSettings={onOpenSettings}
          actions={
            <button
              type="button"
              className="icon-btn"
              aria-pressed={!soundOn}
              aria-label={soundOn ? t('games.soundOn') : t('games.soundOff')}
              title={soundOn ? t('games.soundOn') : t('games.soundOff')}
              onClick={toggleSound}
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
          }
          memberScope={
            members.length > 0
              ? {
                  mode: 'family',
                  allLabel: t('games.guest'),
                  selectedIds: selectedPlayerSet,
                  onSelectOnly: (id) => setPlayer(id === player ? GUEST : id),
                  onShowAll: () => setPlayer(GUEST),
                  multiSelect: false,
                }
              : undefined
          }
        />
      )}
      <WappToolbar<Tab>
        tabs={[
          { id: 'games', label: t('titles.games') },
          { id: 'records', label: t('games.records') },
        ]}
        value={tab}
        ariaLabel={t('games.highscores.tabs')}
        onChange={setTab}
        secondary={time}
      />
      <main className="view games-view" data-vt-section>
        {tab === 'games' ? (
          <div className="games-corner-scroll" ref={scroll} key="games">
            <GamesCorner
              members={members}
              player={player}
              scope={scope}
              onScope={setScope}
              pick={pick}
              onPick={setPick}
              onLaunch={launchGame}
            />
          </div>
        ) : (
          <div className="games-hs-scroll" ref={scroll} key="records">
            <div className="games-hs-scope">
              <ScopeToggle value={scope} onChange={setScope} />
            </div>
            {!lb.ranking.length && (
              <div>
                <h3>{t(scope === 'month' ? 'games.rail.emptyMonth' : 'games.highscores.emptyTitle')}</h3>
                <button className="btn" onClick={() => setTab('games')}>
                  {t('games.back')}
                </button>
              </div>
            )}
            {lb.ranking.length > 0 && (
              <aside className="games-hs-overall" aria-label={t('games.highscores.overall')}>
                <div className="games-hs-sec-head">
                  <h3>👑 {t('games.highscores.overall')}</h3>
                  <span className="muted small">{t('games.highscores.overallHint')}</span>
                </div>
                <div className="games-hs-podium">
                  {lb.ranking.map((r) => {
                    const gap = topCrowns - r.crowns;
                    const isMe = r.playerId === player;
                    return (
                      <div key={r.playerId} className={`games-hs-rank-card ${r.rank === 1 ? 'top' : ''}`}>
                        <span className="games-hs-pos">{MEDALS[r.rank - 1] ?? `${r.rank}.`}</span>
                        {r.member ? (
                          <Avatar member={r.member} size={38} ring={false} />
                        ) : (
                          <span className="games-hs-guest" aria-hidden>
                            👤
                          </span>
                        )}
                        <div className="games-hs-rank-info">
                          <div className="games-hs-name-row">
                            <strong>{r.name}</strong>
                            {isMe && <span className="games-hs-you">{t('games.highscores.you')}</span>}
                          </div>
                          <span className="muted small">
                            {r.rank === 1 && lb.champions.length === 1
                              ? t('games.highscores.leaderBadge')
                              : gap === 0
                                ? t('games.highscores.tiedTop')
                                : t('games.highscores.crownsBehind', { n: gap })}
                          </span>
                        </div>
                        <div className="games-hs-rank-score">
                          <strong>👑 {r.crowns}</strong>
                          <span className="muted small">{t('games.highscores.playedCount', { n: r.boardsPlayed })}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </aside>
            )}

            {lb.boards.length > 0 && (
              <section className="games-hs-games-sec">
                <div className="games-hs-sec-head">
                  <h3>🏅 {t('games.highscores.byGame')}</h3>
                  <span className="muted small">{t('games.highscores.byGameHint')}</span>
                </div>
                <div className="games-hs-boards">
                  {lb.boards.map((b) => {
                    const bestVal = b.leader.value;
                    return (
                      <section key={b.spec.key} className="games-hs-board">
                        <div className="games-hs-board-head">
                          <span className="games-hs-board-icon" aria-hidden>
                            {b.spec.icon}
                          </span>
                          <h4>
                            {b.spec.label()}
                            {b.spec.retired && <small className="muted">{t('games.highscores.oldRules')}</small>}
                          </h4>
                          {!b.spec.retired && (
                            <button
                              className="btn small games-hs-play"
                              data-board={b.spec.key}
                              onClick={() => startGame(b.spec.gameId, b.spec.key)}
                            >
                              {t('games.highscores.challenge')}
                            </button>
                          )}
                        </div>
                        <ol className="games-hs-entries">
                          {b.entries.map((e) => {
                            const diff = Math.abs(e.value - bestVal);
                            const isLeader = e.value === bestVal;
                            const isMe = e.playerId === player;
                            const gapStr =
                              !isLeader && diff > 0
                                ? b.spec.format === 'time'
                                  ? `+${clockTime(diff)}`
                                  : b.spec.format === 'strokes'
                                    ? `+${diff}`
                                    : `−${diff.toLocaleString(locale())}`
                                : null;
                            return (
                              <li key={e.playerId} className={`games-hs-entry ${isLeader ? 'lead' : ''}`}>
                                <span className="games-hs-entry-pos">{MEDALS[e.rank - 1] ?? `${e.rank}.`}</span>
                                {e.member ? (
                                  <Avatar member={e.member} size={28} ring={false} />
                                ) : (
                                  <span className="games-hs-guest sm" aria-hidden>
                                    👤
                                  </span>
                                )}
                                <span className="games-hs-entry-name">
                                  {e.name}
                                  {isMe && <span className="games-hs-you sm">{t('games.highscores.you')}</span>}
                                </span>
                                {gapStr && <span className="games-hs-entry-gap muted">{gapStr}</span>}
                                <strong className="games-hs-entry-val">{formatRecordValue(b.spec.format, e.value)}</strong>
                              </li>
                            );
                          })}
                        </ol>
                      </section>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}
