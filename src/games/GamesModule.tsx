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
import { GameArt } from './GameArt';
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
