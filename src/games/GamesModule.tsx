import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { onGameRequest } from '../lib/gamesNav';
import { softly } from '../lib/transition';
import { useStore } from '../store';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { Group, Row, Stepper } from '../settings/controls';
import { Minefield } from './Minefield';
import { TilePairs } from './TilePairs';
import { Gems } from './Gems';
import { Paddle } from './Paddle';
import { BrickBreaker } from './BrickBreaker';
import { RocketDuel } from './RocketDuel';
import { Pool } from './Pool';
import { Minigolf } from './Minigolf';
import { PlayerPicker } from './shared';
import { buildLeaderboard, formatRecordValue, type BoardStanding } from './leaderboard';
import {
  GAME_IDS,
  GUEST,
  addPlaySeconds,
  clockTime,
  gate,
  updateGamesSettings,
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
  { id: 'paddle', Comp: Paddle, record: (r, p) => (r.paddle?.[p] ? t('games.paddle.wins', { n: r.paddle[p] }) : null) },
  { id: 'bricks', Comp: BrickBreaker, record: (r, p) => (r.bricks?.[p] !== undefined ? t('games.bestScore', { n: r.bricks[p] }) : null) },
  { id: 'rockets', Comp: RocketDuel, record: (r, p) => (r.rockets?.[p] ? t('games.paddle.wins', { n: r.rockets[p] }) : null) },
  {
    id: 'pool',
    Comp: Pool,
    record: (r, p) => {
      const v = firstDefined(r, ['pool:quick', 'pool'], p);
      return v !== undefined ? t('games.pool.best', { n: v }) : null;
    },
  },
  {
    id: 'minigolf',
    Comp: Minigolf,
    record: (r, p) => {
      const v = firstDefined(r, ['minigolf:3', 'minigolf', 'minigolf:9'], p);
      return v !== undefined ? t('games.pool.best', { n: v }) : null;
    },
  },
];

const MEDALS = ['🥇', '🥈', '🥉'];

/** The games corner: pick a game, who plays, browse family highscores, play – within the limits set for this device. */
export function GamesModule() {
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
  const [tab, setTab] = useState<'games' | 'scores'>('games');
  const [scoreFilter, setScoreFilter] = useState<GameId | 'all'>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);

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

  if (!open.open) {
    return (
      <main className="view games-locked">
        <div className="games-locked-box">
          <span className="games-locked-icon" aria-hidden>
            {open.reason === 'hours' ? '🌙' : '⏳'}
          </span>
          <h2>{open.reason === 'hours' ? t('games.locked.hours', { from: cfg.from, to: cfg.to }) : t('games.locked.time')}</h2>
          <p className="muted">{open.reason === 'hours' ? t('games.locked.hoursHint') : t('games.locked.timeHint')}</p>
          <button className="btn" onClick={() => setSettingsOpen(true)}>
            <GlyphIcon glyph="⚙" name="gear" /> {t('games.settings')}
          </button>
        </div>
        {settingsOpen && <GamesSettingsModal onClose={() => setSettingsOpen(false)} />}
      </main>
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
        <Comp key={`${current.id}:${player}`} player={player} />
      </main>
    );
  }

  const startGame = (id: GameId) => softly(() => setGame(id), { dir: 1, axis: 'x' });

  return (
    <main className="view games-view" data-vt-section>
      <div className="games-pick-head">
        <h2>{tab === 'games' ? t('games.pick') : t('games.highscores.title')}</h2>
        <div className="segmented small" role="tablist" aria-label={t('games.highscores.tabs')}>
          <button
            role="tab"
            aria-selected={tab === 'games'}
            className={tab === 'games' ? 'active' : ''}
            onClick={() => softly(() => setTab('games'), { dir: -1, axis: 'x' })}
          >
            🎮 {t('nav.games')}
          </button>
          <button
            role="tab"
            aria-selected={tab === 'scores'}
            className={tab === 'scores' ? 'active' : ''}
            onClick={() => softly(() => setTab('scores'), { dir: 1, axis: 'x' })}
          >
            🏆 {t('games.highscores.tab')}
          </button>
        </div>
        <span className="game-spacer" />
        {open.minutesLeft !== null && <span className="game-stat muted">{t('games.left', { n: open.minutesLeft })}</span>}
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label={t('games.settings')} title={t('games.settings')}>
          <GlyphIcon glyph="⚙" name="gear" />
        </button>
      </div>

      {tab === 'games' ? (
        <>
          <PlayerPicker player={player} />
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
        </>
      ) : (
        <GamesLeaderboard lb={lb} player={player} filter={scoreFilter} onFilter={setScoreFilter} onPlay={startGame} />
      )}
      {settingsOpen && <GamesSettingsModal onClose={() => setSettingsOpen(false)} />}
    </main>
  );
}

function GamesSettingsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal onClose={onClose} label={t('games.settings')}>
      <GamesSettingsBody onClose={onClose} />
    </Modal>
  );
}

function GamesSettingsBody({ onClose }: { onClose: () => void }) {
  const g = useGamesSettings();
  const smoothClose = useModalClose(onClose);
  return (
    <div className="modal module-settings-modal">
      <div className="module-settings-head">
        <h2>{t('games.settings')}</h2>
        <button className="btn primary" onClick={smoothClose}>
          {t('common.done')}
        </button>
      </div>
      <div className="form module-settings-body">
        <Group title={t('settings.device.gamesTitle')} note={t('settings.device.gamesNote')}>
          <div className="set-card">
            <Row label={t('settings.device.gamesMinutes')} hint={t('settings.device.gamesMinutesHint')}>
              <Stepper
                value={g.dailyMinutes}
                min={0}
                max={240}
                unit={t('common.minutesShort')}
                onChange={(dailyMinutes) => updateGamesSettings({ dailyMinutes })}
              />
            </Row>
            <Row label={t('settings.device.gamesFrom')}>
              <Stepper
                value={g.from}
                min={0}
                max={23}
                unit={t('settings.device.oClock')}
                onChange={(from) => updateGamesSettings({ from })}
              />
            </Row>
            <Row label={t('settings.device.gamesTo')} hint={t('settings.device.gamesHoursHint')}>
              <Stepper value={g.to} min={1} max={24} unit={t('settings.device.oClock')} onChange={(to) => updateGamesSettings({ to })} />
            </Row>
          </div>
        </Group>
      </div>
    </div>
  );
}

function GamesLeaderboard({
  lb,
  player,
  filter,
  onFilter,
  onPlay,
}: {
  lb: ReturnType<typeof buildLeaderboard>;
  player: string;
  filter: GameId | 'all';
  onFilter: (f: GameId | 'all') => void;
  onPlay: (id: GameId) => void;
}) {
  const boards = filter === 'all' ? lb.boards : lb.boards.filter((b) => b.spec.gameId === filter);
  const topCrowns = lb.ranking[0]?.crowns ?? 0;

  return (
    <div className="games-hs-wrap">
      <div className="games-hs-filters" role="tablist" aria-label={t('games.highscores.filter')}>
        <button
          role="tab"
          aria-selected={filter === 'all'}
          className={`chip all ${filter === 'all' ? 'on' : ''}`}
          onClick={() => onFilter('all')}
        >
          🏆 {t('games.highscores.allGames')}
        </button>
        {GAME_IDS.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={filter === id}
            className={`chip ${filter === id ? 'on' : ''}`}
            onClick={() => onFilter(id)}
          >
            {t(`games.${id}.name`)}
          </button>
        ))}
      </div>

      <div className="games-hs-scroll">
        {filter === 'all' && lb.ranking.length > 0 && (
          <section className="games-hs-overall">
            <div className="games-hs-sec-head">
              <h3>👑 {t('games.highscores.overall')}</h3>
              <span className="muted small">{t('games.highscores.overallHint')}</span>
            </div>
            <div className="games-hs-podium">
              {lb.ranking.map((r, idx) => {
                const gap = topCrowns - r.crowns;
                const isMe = r.playerId === player;
                return (
                  <div key={r.playerId} className={`games-hs-rank-card ${idx === 0 ? 'top' : ''} ${isMe ? 'me' : ''}`}>
                    <span className="games-hs-pos">{MEDALS[idx] ?? `${idx + 1}.`}</span>
                    {r.member ? (
                      <Avatar member={r.member} size={38} ring={false} />
                    ) : (
                      <span className="games-hs-guest" aria-hidden>
                        👤
                      </span>
                    )}
                    <div className="games-hs-rank-info">
                      <strong>{r.name}</strong>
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
          </section>
        )}

        {boards.length === 0 ? (
          <div className="games-hs-empty">
            <span className="games-hs-empty-icon" aria-hidden>
              🏆
            </span>
            <strong>{t('games.highscores.emptyTitle')}</strong>
            <p className="muted">{t('games.highscores.emptyNote')}</p>
            {filter !== 'all' && (
              <button className="btn primary" onClick={() => onPlay(filter)}>
                {t('games.highscores.challenge')}
              </button>
            )}
          </div>
        ) : (
          <div className="games-hs-boards">
            {boards.map((b) => {
              const bestVal = b.leader.value;
              return (
                <section key={b.spec.key} className="games-hs-board">
                  <div className="games-hs-board-head">
                    <span className="games-hs-board-icon" aria-hidden>
                      {b.spec.icon}
                    </span>
                    <h4>{b.spec.label()}</h4>
                    <button className="btn small games-hs-play" onClick={() => onPlay(b.spec.gameId)}>
                      {t('games.highscores.challenge')}
                    </button>
                  </div>
                  <ol className="games-hs-entries">
                    {b.entries.map((e, i) => {
                      const diff = Math.abs(e.value - bestVal);
                      const isLeader = e.value === bestVal;
                      const gapStr =
                        !isLeader && diff > 0
                          ? b.spec.format === 'time'
                            ? `+${clockTime(diff)}`
                            : b.spec.format === 'strokes'
                              ? `+${diff}`
                              : `−${diff.toLocaleString()}`
                          : null;
                      return (
                        <li key={e.playerId} className={`games-hs-entry ${isLeader ? 'lead' : ''} ${e.playerId === player ? 'me' : ''}`}>
                          <span className="games-hs-entry-pos">{MEDALS[i] ?? `${i + 1}.`}</span>
                          {e.member ? (
                            <Avatar member={e.member} size={26} ring={false} />
                          ) : (
                            <span className="games-hs-guest sm" aria-hidden>
                              👤
                            </span>
                          )}
                          <span className="games-hs-entry-name">{e.name}</span>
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
        )}
      </div>
    </div>
  );
}

/** small drawn previews of the games (own artwork in the spectrum colours) */
function GameArt({ id }: { id: GameId }) {
  if (id === 'mines')
    return (
      <svg viewBox="0 0 120 80">
        {Array.from({ length: 24 }, (_, i) => {
          const x = (i % 6) * 19 + 4;
          const y = Math.floor(i / 6) * 19 + 2;
          const open = [0, 1, 2, 6, 7, 12, 13, 14, 18, 19].includes(i);
          return <rect key={i} x={x} y={y} width="17" height="17" rx="4" className={open ? 'a-open' : 'a-closed'} />;
        })}
        <text x="31.5" y="33" className="a-n1">
          1
        </text>
        <text x="50.5" y="52" className="a-n2">
          2
        </text>
        <text x="88.5" y="14" className="a-flag">
          ⚑
        </text>
      </svg>
    );
  if (id === 'tiles')
    return (
      <svg viewBox="0 0 120 80">
        {[
          // bottom layer (2 rows filling full height)
          [8, 42, 0],
          [32, 42, 0],
          [56, 42, 0],
          [80, 42, 0],
          [8, 14, 0],
          [32, 14, 0],
          [56, 14, 0],
          [80, 14, 0],
          // middle layer
          [20, 34, 1],
          [44, 34, 1],
          [68, 34, 1],
          [20, 8, 1],
          [44, 8, 1],
          [68, 8, 1],
          // top layer
          [44, 21, 2],
        ].map(([x, y, z], i) => (
          <g key={i}>
            <rect x={x + 2.5} y={y + 4} width="22" height="31" rx="4" className="a-tile-side" />
            <rect x={x} y={y} width="22" height="31" rx="4" className={`a-tile z${z}`} />
            {i % 3 === 0 ? (
              <circle cx={x + 11} cy={y + 15.5} r="5" className={`a-dot d${i % 5}`} />
            ) : i % 3 === 1 ? (
              <rect x={x + 6.5} y={y + 11} width="9" height="9" rx="2" className={`a-dot d${i % 5}`} />
            ) : (
              <path
                d={`M${x + 11},${y + 9} L${x + 16.5},${y + 15.5} L${x + 11},${y + 22} L${x + 5.5},${y + 15.5} Z`}
                className={`a-dot d${i % 5}`}
              />
            )}
          </g>
        ))}
      </svg>
    );
  if (id === 'gems')
    return (
      <svg viewBox="0 0 120 80">
        {Array.from({ length: 15 }, (_, i) => (
          <circle key={i} cx={(i % 5) * 22 + 16} cy={Math.floor(i / 5) * 24 + 16} r="8" className={`a-gem g${(i * 7) % 6}`} />
        ))}
      </svg>
    );
  if (id === 'paddle')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-field" />
        <line x1="60" y1="8" x2="60" y2="72" className="a-net" />
        <rect x="10" y="22" width="4" height="22" rx="2" className="a-left" />
        <rect x="106" y="38" width="4" height="22" rx="2" className="a-right" />
        <circle cx="74" cy="34" r="3.5" className="a-ball" />
      </svg>
    );
  if (id === 'bricks')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-field" />
        {Array.from({ length: 15 }, (_, i) => {
          const c = i % 5;
          const r = Math.floor(i / 5);
          if (r === 2 && c === 2) return null;
          return <rect key={i} x={10 + c * 20.5} y={10 + r * 9} width="18" height="6.5" rx="2" className={`a-dot d${(r + c) % 5}`} />;
        })}
        <rect x="44" y="65" width="32" height="4.5" rx="2.2" className="a-right" />
        <circle cx="64" cy="48" r="3.2" className="a-left" />
      </svg>
    );
  if (id === 'rockets')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-field" />
        <path d="M2,78 L2,60 Q32,58 60,36 Q88,58 118,60 L118,78 Z" className="a-hill" />
        <circle cx="16" cy="55" r="4.5" className="a-left" />
        <circle cx="104" cy="55" r="4.5" className="a-right" />
        <path d="M18,52 Q60,4 102,52" fill="none" className="a-arc" />
        <circle cx="60" cy="24" r="2.8" className="a-ball" />
      </svg>
    );
  if (id === 'pool')
    return (
      <svg viewBox="0 0 120 80">
        <rect x="2" y="2" width="116" height="76" rx="8" className="a-pool-rail" />
        <rect x="8" y="8" width="104" height="64" rx="4" className="a-pool-felt" />
        <circle cx="32" cy="40" r="4.8" className="a-ball" />
        {[
          [72, 40, 'd1'],
          [81, 34, 'd0'],
          [81, 46, 'd3'],
          [90, 28, 'd2'],
          [90, 40, 'd4'],
          [90, 52, 'd1'],
        ].map(([cx, cy, cls], i) => (
          <circle key={i} cx={Number(cx)} cy={Number(cy)} r="4.6" className={`a-dot ${cls}`} />
        ))}
      </svg>
    );
  return (
    <svg viewBox="0 0 120 80">
      <rect x="2" y="2" width="116" height="76" rx="10" className="a-golf-frame" />
      <rect x="6" y="6" width="108" height="68" rx="7" className="a-golf-turf" />
      <rect x="55" y="10" width="7" height="32" rx="3.5" className="a-golf-wall" />
      <rect x="55" y="47" width="7" height="22" rx="3.5" className="a-golf-gate" />
      <rect x="18" y="51" width="26" height="15" rx="6" className="a-golf-water" />
      <path d="M22,29 Q58,56 96,34" fill="none" className="a-golf-putt" />
      <circle cx="22" cy="29" r="4.2" className="a-ball" />
      <circle cx="96" cy="34" r="6.5" className="a-golf-cup-ring" />
      <circle cx="96" cy="34" r="4.8" className="a-golf-hole" />
      <line x1="96" y1="34" x2="96" y2="12" className="a-golf-pole" />
      <rect x="96" y="12" width="12" height="7.5" rx="2" className="a-golf-flag" />
    </svg>
  );
}
