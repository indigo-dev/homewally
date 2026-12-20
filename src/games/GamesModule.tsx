import { memo, useEffect, useMemo, useState, type ComponentType } from 'react';
import { locale, t } from '../i18n';
import { useMinute } from '../lib/clock';
import { onGameRequest } from '../lib/gamesNav';
import { softly } from '../lib/transition';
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
import { GameArt } from './GameArt';
import { buildLeaderboard, formatRecordValue, type BoardStanding } from './leaderboard';
import {
  GUEST,
  addPlaySeconds,
  clockTime,
  gate,
  setPlayer,
  useGamesSettings,
  usePlayedToday,
  usePlayer,
  useRecords,
  type GameId,
  type Records,
} from './store';
import './games.css';

const firstDefined = (r: Records, keys: string[], p: string): number | undefined => {
  for (const k of keys) {
    if (r[k]?.[p] !== undefined) return r[k][p];
  }
  return undefined;
};

const GAMES: {
  id: GameId;
  Comp: ComponentType<{ player: string }>;
  record: (r: Records, p: string) => string | null;
}[] = [
  {
    id: 'mines',
    Comp: Minefield,
    record: (r, p) => {
      const v = firstDefined(r, ['mines:easy', 'mines:medium', 'mines:hard'], p);
      return v !== undefined ? t('games.bestTime', { time: clockTime(v) }) : null;
    },
  },
  {
    id: 'tiles',
    Comp: TilePairs,
    record: (r, p) => {
      const v = firstDefined(r, ['tiles:easy', 'tiles:medium', 'tiles'], p);
      return v !== undefined ? t('games.bestTime', { time: clockTime(v) }) : null;
    },
  },
  { id: 'gems', Comp: Gems, record: (r, p) => (r.gems?.[p] !== undefined ? t('games.bestScore', { n: r.gems[p] }) : null) },
  {
    id: 'minigolf',
    Comp: Minigolf,
    record: (r, p) => {
      const v = firstDefined(r, ['minigolf:3', 'minigolf', 'minigolf:9'], p);
      return v !== undefined ? t('games.pool.best', { n: v }) : null;
    },
  },
  { id: 'paddle', Comp: Paddle, record: (r, p) => (r.paddle?.[p] ? t('games.paddle.wins', { n: r.paddle[p] }) : null) },
  { id: 'rockets', Comp: RocketDuel, record: (r, p) => (r.rockets?.[p] ? t('games.paddle.wins', { n: r.rockets[p] }) : null) },
  {
    id: 'pool',
    Comp: Pool,
    record: (r, p) => {
      const v = firstDefined(r, ['pool:quick', 'pool', 'pool:full'], p);
      return v !== undefined ? t('games.pool.best', { n: v }) : null;
    },
  },
  { id: 'bricks', Comp: BrickBreaker, record: (r, p) => (r.bricks?.[p] !== undefined ? t('games.bestScore', { n: r.bricks[p] }) : null) },
  { id: 'pinball', Comp: Pinball, record: (r, p) => (r.pinball?.[p] !== undefined ? t('games.bestScore', { n: r.pinball[p] }) : null) },
  { id: 'hopper', Comp: SkyHopper, record: (r, p) => (r.hopper?.[p] !== undefined ? t('games.bestScore', { n: r.hopper[p] }) : null) },
  { id: 'flappy', Comp: FlappyWing, record: (r, p) => (r.flappy?.[p] !== undefined ? t('games.bestScore', { n: r.flappy[p] }) : null) },
  { id: 'things', Comp: LittleThings, record: (r, p) => (r.things?.[p] !== undefined ? t('games.bestScore', { n: r.things[p] }) : null) },
];

const MEDALS = ['🥇', '🥈', '🥉'];

/** Memoized wrapper so minute-tick updates in `GamesModule` never re-render the active game (`AGENTS.md` §11). */
const ActiveGameSlot = memo(function ActiveGameSlot({ Comp, player }: { Comp: ComponentType<{ player: string }>; player: string }) {
  return <Comp player={player} />;
});

/** The games corner: unified Games spotlight followed by family Highscores – within the limits set for this device. */
export function GamesModule({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const now = useMinute();
  const cfg = useGamesSettings();
  const played = usePlayedToday(now);
  const open = gate(cfg, now, played);
  const { members } = useStore();
  const stored = usePlayer();
  // a player who was removed from the family plays as guest
  const player = stored === GUEST || members.some((m) => m.id === stored) ? stored : GUEST;
  const records = useRecords();
  const [game, setGame] = useState<GameId | null>(null);

  const lb = useMemo(() => buildLeaderboard(records, members), [records, members]);
  const leaderByGame = useMemo(() => {
    const map = new Map<GameId, BoardStanding>();
    for (const b of lb.boards) {
      if (!map.has(b.spec.gameId)) map.set(b.spec.gameId, b);
    }
    return map;
  }, [lb.boards]);

  useEffect(() => onGameRequest((id) => setGame(id)), []);

  // play time counts while a game is open and the screen is visible
  useEffect(() => {
    if (!game || !open.open) return;
    const id = window.setInterval(() => document.visibilityState === 'visible' && addPlaySeconds(10), 10_000);
    return () => window.clearInterval(id);
  }, [game, open.open]);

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

  const current = GAMES.find((g) => g.id === game);
  if (current) {
    const { Comp } = current;
    return (
      <main className="view games-view" data-vt-section>
        <div className="games-head">
          <button className="btn" onClick={() => softly(() => setGame(null), { dir: -1, axis: 'x' })}>
            ‹ {t('games.back')}
          </button>
          <h2>{t(`games.${current.id}.name`)}</h2>
          <span className="game-spacer" />
          {open.minutesLeft !== null && <span className="game-stat muted">{t('games.left', { n: open.minutesLeft })}</span>}
        </div>
        <ActiveGameSlot key={current.id} Comp={Comp} player={player} />
      </main>
    );
  }

  const startGame = (id: GameId) => softly(() => setGame(id), { dir: 1, axis: 'x' });
  const topCrowns = lb.ranking[0]?.crowns ?? 0;

  return (
    <>
      {onOpenSettings && (
        <ModuleHeader
          title={t('titles.games')}
          onSettings={onOpenSettings}
          memberScope={
            members.length > 0
              ? {
                  mode: 'family',
                  selectedIds: selectedPlayerSet,
                  onSelectOnly: (id) => setPlayer(id === player ? GUEST : id),
                  onShowAll: () => setPlayer(GUEST),
                  multiSelect: false,
                }
              : undefined
          }
        />
      )}
      <main className="view games-view" data-vt-section>
        <div className="games-hs-scroll">
          <div className={`games-hs-split ${lb.ranking.length > 0 ? 'has-side' : ''}`}>
            {/* Section 1: Games in absolute focus */}
            <section className="games-hs-picker-sec">
              <div className="games-hs-sec-head games-sec-head-main">
                <h2>🎮 {t('nav.games')}</h2>
                <span className="muted small">{t('games.pick')}</span>
                {open.minutesLeft !== null && (
                  <span className="game-stat muted games-time-left">{t('games.left', { n: open.minutesLeft })}</span>
                )}
              </div>

              <div className="games-grid">
                {GAMES.map((g) => {
                  const standing = leaderByGame.get(g.id);
                  const myBest = g.record(records, player);
                  const isLeading = standing?.leaders.some((l) => l.playerId === player);
                  return (
                    <button key={g.id} className={`game-card game-card-${g.id}`} onClick={() => startGame(g.id)}>
                      <span className={`game-art art-${g.id}`} aria-hidden>
                        <GameArt id={g.id} />
                      </span>
                      <span className="game-card-name">{t(`games.${g.id}.name`)}</span>
                      <span className="game-card-note">{t(`games.${g.id}.note`)}</span>
                      <div className="game-card-foot">
                        <span className="game-card-best">{myBest ?? t('games.noBest')}</span>
                        {standing && (
                          <span className={`game-card-crown ${isLeading ? 'me' : ''}`}>
                            👑{' '}
                            {isLeading
                              ? t('games.highscores.youLead')
                              : `${standing.leader.name} · ${formatRecordValue(standing.spec.format, standing.leader.value)}`}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section 2: Overall Family Ranking (right sidebar on large screens, stacked on small screens) */}
            {lb.ranking.length > 0 && (
              <aside className="games-hs-overall games-hs-side" aria-label={t('games.highscores.overall')}>
                <div className="games-hs-sec-head">
                  <h3>👑 {t('games.highscores.overall')}</h3>
                  <span className="muted small">{t('games.highscores.overallHint')}</span>
                </div>
                <div className="games-hs-podium">
                  {lb.ranking.map((r, idx) => {
                    const gap = topCrowns - r.crowns;
                    const isMe = r.playerId === player;
                    return (
                      <div key={r.playerId} className={`games-hs-rank-card ${idx === 0 ? 'top' : ''}`}>
                        <span className="games-hs-pos">{MEDALS[idx] ?? `${idx + 1}.`}</span>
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
                            {idx === 0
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
          </div>

          {/* Section 3: Highscores by Game (no filter bar) */}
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
                        <h4>{b.spec.label()}</h4>
                        <button className="btn small games-hs-play" onClick={() => startGame(b.spec.gameId)}>
                          {t('games.highscores.challenge')}
                        </button>
                      </div>
                      <ol className="games-hs-entries">
                        {b.entries.map((e, i) => {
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
                              <span className="games-hs-entry-pos">{MEDALS[i] ?? `${i + 1}.`}</span>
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
      </main>
    </>
  );
}
