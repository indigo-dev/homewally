import { useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { locale, t } from '../i18n';
import { useStore } from '../store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { Avatar } from '../components/Avatar';
import { OptionGroup } from '../components/OptionGroup';
import { GameArt } from './GameArt';
import { buildLeaderboard, formatRecordValue, type Scope } from './leaderboard';
import { useRoundGoal } from './Rail';
import { RoundContext, useDuelNames, type Side } from './round';
import { GUEST, setPlayer, useGamesThemes, useRecords, type GameId } from './store';

/** This month or for ever: one switch for the start page and the records. */
export function ScopeToggle({ value, onChange }: { value: Scope; onChange: (scope: Scope) => void }) {
  return (
    <OptionGroup<Scope>
      label={t('games.rail.period')}
      value={value}
      onChange={onChange}
      options={[
        { value: 'month', label: new Date().toLocaleDateString(locale(), { month: 'short' }) },
        { value: 'ever', label: t('games.rail.ever') },
      ]}
    />
  );
}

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
  const round = useContext(RoundContext);
  const duel = recordKey === null;
  // chosen on the start page or "again": the round begins without this page
  const start = useRef(onStart);
  useLayoutEffect(() => {
    start.current = onStart;
  });
  const takeAuto = round?.takeAuto;
  useLayoutEffect(() => {
    if (takeAuto?.()) start.current();
  }, [takeAuto]);
  const records = useRecords();
  const themes = useGamesThemes();
  const activeTheme = themes[gameId];
  const { members } = useStore();
  const { myBest, leaderText } = useMemo(() => {
    if (recordKey === null) return { myBest: null, leaderText: null };
    const lb = buildLeaderboard(records, members);
    const matchingBoards = lb.boards.filter((b) => (recordKey ? b.spec.key === recordKey : b.spec.gameId === gameId));
    const board = matchingBoards[0];
    if (!board) return { myBest: null, leaderText: null };
    const mine = board.entries.find((e) => e.playerId === player);
    return {
      myBest: mine ? formatRecordValue(board.spec.format, mine.value) : null,
      leaderText: `${board.leaders.map((l) => l.name).join(' & ')} · ${formatRecordValue(board.spec.format, board.leader.value)}`,
    };
  }, [records, members, gameId, recordKey, player]);

  return (
    <div className="game-start" role="dialog" aria-label={t(`games.${gameId}.name`)}>
      <div className="game-start-card">
        <div className="game-start-hero">
          <div className={`game-start-cover game-art art-${gameId}`} data-game-theme={activeTheme} aria-hidden>
            <GameArt id={gameId} />
          </div>
          <div className="game-start-head">
            <h3>{t(`games.${gameId}.name`)}</h3>
            <p className="muted">{t(`games.${gameId}.note`)}</p>
          </div>
        </div>
        <div className="game-start-body">
          <div className="game-start-player">
            <PlayerPicker label={t('games.whoPlays')} player={player} onPick={setPlayer} />
            {duel && round && <PlayerPicker label={t('games.duel.against')} player={round.rival} onPick={round.setRival} />}
          </div>
          {controls && <div className="game-start-settings">{controls}</div>}
          <section className="game-start-panel game-start-area-scores" aria-label={t('games.start.records')}>
            {recordKey === null ? (
              <p className="game-start-empty-note muted">{t('games.start.duoNoRecord')}</p>
            ) : (
              <dl className="game-start-scores">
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
              </dl>
            )}
          </section>
          {hint && (
            <details>
              <summary>{t('games.start.howToPlay')}</summary>
              {hint}
            </details>
          )}
          {theme && (
            <details>
              <summary>{t('games.theme')}</summary>
              {theme}
            </details>
          )}
        </div>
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

/** A finger still tapping from the game must not press a button of the result that just appeared. */
const SETTLE_MS = 450;

/**
 * End of a round: won or not, round stats, a new record, what is still missing to the next one – and then
 * straight on: next stage, the next person at the table, or the same again.
 */
export function Result({
  won,
  title,
  text,
  stats,
  icon,
  record,
  interim = false,
  duel,
  onAgain,
  nextLabel,
  onNext,
}: {
  won: boolean;
  title?: string;
  text: string;
  stats?: ResultStat[];
  icon?: string;
  record?: boolean;
  /** only a stage of a longer round: no next person, no verdict yet */
  interim?: boolean;
  /** a duel names its winner and keeps count */
  duel?: Side | 'draw';
  onAgain: () => void;
  nextLabel?: string;
  onNext?: () => void;
}) {
  const round = useContext(RoundContext);
  const names = useDuelNames();
  const goal = useRoundGoal();
  const shownAt = useRef(0);
  const counted = useRef(false);
  const countWin = round?.countWin;
  useEffect(() => {
    playSound(won ? (record ? 'gameRecord' : 'gameWin') : 'gameLose');
  }, [won, record, title]);
  useEffect(() => {
    shownAt.current = performance.now();
    if (counted.current || !duel || duel === 'draw') return;
    counted.current = true;
    countWin?.(duel);
  }, [duel, countWin]);

  const calm = (act: () => void) => () => {
    if (performance.now() - shownAt.current >= SETTLE_MS) act();
  };
  const heading = title ?? (duel === 'draw' ? t('games.pool.draw') : t('games.duel.wins', { name: names[duel === 'right' ? 1 : 0] }));
  const badgeIcon = icon ?? (record ? '🏆' : won ? '🎉' : '🙈');
  const next = !duel && !interim ? round?.next : undefined;
  const again = (player?: string) => {
    playSound('gameStart');
    haptic('hit');
    if (round) round.again(onAgain, player);
    else onAgain();
  };

  return (
    <div className={`game-result ${won ? 'won' : 'lost'}${record ? ' record' : ''}`} role="status">
      <div className="game-result-card">
        <div className="game-result-icon" aria-hidden>
          {badgeIcon}
        </div>
        <h3>{heading}</h3>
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
        {duel && round && (
          <p className="game-tally">
            {names[0]} <b>{round.tally[0]}</b> : <b>{round.tally[1]}</b> {names[1]}
          </p>
        )}
        {!duel && !interim && goal && <p className="game-result-goal">{goal}</p>}
        <div className="game-result-actions">
          {nextLabel && onNext && (
            <button className="btn primary" onClick={calm(onNext)}>
              {nextLabel}
            </button>
          )}
          {next && (
            <button className={`btn ${nextLabel && onNext ? '' : 'primary'}`} onClick={calm(() => again(next.id))}>
              {t('games.duel.turn', { name: next.name })}
            </button>
          )}
          <button className={`btn ${next || (nextLabel && onNext) ? '' : 'primary'}`} onClick={calm(() => again())}>
            {t(duel ? 'games.duel.rematch' : 'games.again')}
          </button>
          <button className="btn" onClick={calm(onAgain)}>
            {t('games.adjust')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Who plays? Records are kept per family member (or as guest). */
export function PlayerPicker({ label, player, onPick }: { label: string; player: string; onPick: (id: string) => void }) {
  const { members } = useStore();
  const pick = (id: string) => {
    playSound('gameSelect', { pitch: 1.05 });
    haptic('tap');
    onPick(id);
  };
  return (
    <div className="game-players" role="radiogroup" aria-label={label}>
      <span className="game-players-label">{label}</span>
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
            <Avatar member={m} size={28} ring={false} />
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
