import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { useStore } from '../store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { Avatar } from '../components/Avatar';
import { GameArt } from './GameArt';
import { buildLeaderboard, formatRecordValue } from './leaderboard';
import { GUEST, setPlayer, useGamesThemes, useRecords, type GameId } from './store';

/** Pre-game cover, settings & local highscore overlay shown before starting a round. */
export function GameStart({
  gameId,
  player,
  recordKey,
  hint,
  onStart,
  theme,
  settings,
  children,
}: {
  gameId: GameId;
  player: string;
  recordKey?: string | null;
  hint?: string;
  onStart: () => void;
  theme?: ReactNode;
  settings?: ReactNode;
  children?: ReactNode;
}) {
  const controls = settings ?? children;
  const records = useRecords();
  const themes = useGamesThemes();
  const activeTheme = themes[gameId];
  const { members } = useStore();
  const [showHint, setShowHint] = useState(false);
  const infoWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showHint) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (infoWrapRef.current && !infoWrapRef.current.contains(ev.target as Node)) {
        setShowHint(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setShowHint(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showHint]);

  const { myBest, leaderText, topEntries } = useMemo(() => {
    if (recordKey === null) return { myBest: null, leaderText: null, topEntries: [] };
    const lb = buildLeaderboard(records, members);
    const matchingBoards = lb.boards.filter((b) => (recordKey ? b.spec.key === recordKey : b.spec.gameId === gameId));
    const board = matchingBoards[0];
    if (!board) return { myBest: null, leaderText: null, topEntries: [] };
    const mine = board.entries.find((e) => e.playerId === player);
    return {
      myBest: mine ? formatRecordValue(board.spec.format, mine.value) : null,
      leaderText: `${board.leader.name} · ${formatRecordValue(board.spec.format, board.leader.value)}`,
      topEntries: board.entries.slice(0, 3).map((e) => ({
        playerId: e.playerId,
        name: e.name,
        member: e.member,
        value: formatRecordValue(board.spec.format, e.value),
      })),
    };
  }, [records, members, gameId, recordKey, player]);

  return (
    <div className="game-start" role="dialog" aria-label={t(`games.${gameId}.name`)}>
      <div className="game-start-card">
        <div className="game-start-hero">
          <div className="game-start-cover-wrap" ref={infoWrapRef}>
            <div className={`game-start-cover game-art art-${gameId}`} data-game-theme={activeTheme} aria-hidden>
              <GameArt id={gameId} />
            </div>
            {hint && (
              <>
                <button
                  type="button"
                  className={`game-start-info-btn ${showHint ? 'open' : ''}`}
                  aria-expanded={showHint}
                  aria-label={t('games.start.howToPlay')}
                  title={t('games.start.howToPlay')}
                  onClick={() => {
                    playSound('gameSelect', { pitch: showHint ? 0.96 : 1.08 });
                    haptic('tap');
                    setShowHint((v) => !v);
                  }}
                >
                  i
                </button>
                {showHint && (
                  <div className="game-start-info-pop" role="region" aria-label={t('games.start.howToPlay')}>
                    <div className="game-start-info-pop-head">
                      <strong>{t('games.start.howToPlay')}</strong>
                      <button
                        type="button"
                        className="game-start-info-close"
                        aria-label={t('common.close')}
                        onClick={() => setShowHint(false)}
                      >
                        ✕
                      </button>
                    </div>
                    <p>{hint}</p>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="game-start-head">
            <h3>{t(`games.${gameId}.name`)}</h3>
            <p className="muted">{t(`games.${gameId}.note`)}</p>
          </div>
        </div>

        <div className="game-start-body">
          <div className="game-start-col info">
            <section className="game-start-panel" aria-label={t('games.start.records')}>
              <span className="game-start-section-label">{t('games.start.records')}</span>
              {recordKey === null ? (
                <p className="game-start-empty-note muted">{t('games.start.duoNoRecord')}</p>
              ) : (
                <>
                  <div className="game-start-scores">
                    <div className="game-result-stat hi">
                      <dt>{t('games.start.myRecord')}</dt>
                      <dd>{myBest ?? '—'}</dd>
                    </div>
                    {leaderText && (
                      <div className="game-result-stat">
                        <dt>👑 {t('games.start.topRecord')}</dt>
                        <dd>{leaderText}</dd>
                      </div>
                    )}
                  </div>
                  {topEntries.length > 1 && (
                    <div className="game-start-podium" aria-label={t('games.start.topRecord')}>
                      {topEntries.map((entry, idx) => (
                        <span key={entry.playerId} className={`game-start-rank ${entry.playerId === player ? 'me' : ''}`}>
                          <span aria-hidden>{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
                          {entry.member && <Avatar member={entry.member} size={18} ring={false} />}
                          <span className="game-start-rank-name">{entry.name}</span>
                          <strong>{entry.value}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
            {theme && (
              <section className="game-start-panel" aria-label={t('games.theme')}>
                <span className="game-start-section-label">{t('games.theme')}</span>
                {theme}
              </section>
            )}
          </div>

          <div className="game-start-col play">
            <div className="game-start-panel game-start-player">
              <PlayerPicker player={player} />
            </div>
            {controls && <div className="game-start-panel game-start-settings">{controls}</div>}
            <div className="game-start-cta">
              <button
                type="button"
                className="btn primary game-start-btn"
                onClick={() => {
                  playSound('gameStart');
                  haptic('hit');
                  onStart();
                }}
              >
                ▶ {t('games.start.play')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ThemeOption<T extends string> {
  id: T;
  label: string;
  colors: [string, string];
}

/** Tactile visual theme swatch picker for game Start screens (replaces plain native dropdowns). */
export function GameThemePicker<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly ThemeOption<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="game-theme-grid" role="radiogroup" aria-label={t('games.theme')}>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            className={`game-theme-pill ${active ? 'active' : ''}`}
            onClick={() => {
              playSound('gameSelect', { pitch: 1.08 });
              haptic('tap');
              onChange(opt.id);
            }}
          >
            <span
              className="game-theme-swatch"
              aria-hidden
              style={{ background: `linear-gradient(135deg, ${opt.colors[0]} 48%, ${opt.colors[1]} 52%)` }}
            />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface ResultStat {
  label: string;
  value: string;
  highlight?: boolean;
}

/** End of a round: won or not, structured round stats, a new record, reward audio, back to start / next stage. */
export function Result({
  won,
  title,
  text,
  stats,
  icon,
  record,
  onAgain,
  againLabel,
  nextLabel,
  onNext,
}: {
  won: boolean;
  title: string;
  text: string;
  stats?: ResultStat[];
  icon?: string;
  record?: boolean;
  onAgain: () => void;
  againLabel?: string;
  nextLabel?: string;
  onNext?: () => void;
}) {
  useEffect(() => {
    playSound(won ? (record ? 'gameRecord' : 'gameWin') : 'gameLose');
  }, [won, record, title]);

  const badgeIcon = icon ?? (record ? '🏆' : won ? '🎉' : '🙈');

  return (
    <div className={`game-result ${won ? 'won' : 'lost'}${record ? ' record' : ''}`} role="status">
      <div className="game-result-card">
        <div className="game-result-icon" aria-hidden>
          {badgeIcon}
        </div>
        <h3>{title}</h3>
        <p>{text}</p>
        {stats && stats.length > 0 && (
          <dl className="game-result-stats">
            {stats.map((st, idx) => (
              <div key={`${st.label}-${idx}`} className={`game-result-stat ${st.highlight ? 'hi' : ''}`}>
                <dt>{st.label}</dt>
                <dd>{st.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {record && <p className="game-record">★ {t('games.newBest')}</p>}
        <div className="game-result-actions">
          {nextLabel && onNext && (
            <button className="btn primary" onClick={onNext}>
              {nextLabel}
            </button>
          )}
          <button className={`btn ${nextLabel && onNext ? '' : 'primary'}`} onClick={onAgain}>
            {againLabel ?? t('games.start.backToStart')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Who plays? Records are kept per family member (or as guest). */
export function PlayerPicker({ player }: { player: string }) {
  const { members } = useStore();
  const pick = (id: string) => {
    playSound('gameSelect', { pitch: 1.05 });
    haptic('tap');
    setPlayer(id);
  };
  return (
    <div className="game-players" role="radiogroup" aria-label={t('games.whoPlays')}>
      <span className="game-players-label">{t('games.whoPlays')}</span>
      <div className="game-players-list">
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={player === m.id}
            className={`chip ${player === m.id ? 'on' : ''}`}
            style={player === m.id ? { background: `color-mix(in srgb, ${m.color} 26%, var(--surface))`, borderColor: m.color } : undefined}
            onClick={() => pick(m.id)}
          >
            <Avatar member={m} size={28} />
            {m.name}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={player === GUEST}
          className={`chip all ${player === GUEST ? 'on' : ''}`}
          onClick={() => pick(GUEST)}
        >
          {t('games.guest')}
        </button>
      </div>
    </div>
  );
}
