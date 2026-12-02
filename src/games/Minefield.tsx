import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { t } from '../i18n';
import { LEVELS, emptyField, isLost, isWon, layMines, open, type Field, type Level } from './logic/mines';
import { MINE_THEMES, clockTime, submitResult, updateGamesThemes, useGamesThemes, useRecords, type MineTheme } from './store';
import { GameStart, Result } from './shared';
import { nowMs } from './time';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';

const HOLD_MS = 420;

/** Minefield: tap opens, long press (or right-click) toggles a flag. Record = best time per level. */
export function Minefield({ player }: { player: string }) {
  const [startedGame, setStartedGame] = useState(false);
  const [level, setLevel] = useState<Level>(LEVELS[0]);
  const [fields, setFields] = useState<Field[]>(() => emptyField(LEVELS[0].w, LEVELS[0].h));
  const [started, setStarted] = useState<number | null>(null);
  const [now, setNow] = useState(() => nowMs());
  const [end, setEnd] = useState<{ won: boolean; seconds: number; record: boolean } | null>(null);
  const hold = useRef<{ timer: number; fired: boolean } | null>(null);
  const records = useRecords();
  const themes = useGamesThemes();
  const [stageRef, stage] = useSize<HTMLDivElement>();
  /** size of the running game (fixed at the first tap, so turning the device never breaks a game) */
  const [gameDims, setGameDims] = useState({ w: LEVELS[0].w, h: LEVELS[0].h });
  // on a portrait screen a wide field is turned upright: the same fields, but much larger to tap
  const portrait = stage.height > stage.width * 1.15;
  const want = portrait && level.w > level.h ? { w: level.h, h: level.w } : { w: level.w, h: level.h };
  // before the first tap all fields are alike (same count either way), so the field may follow the screen
  const dims = started === null ? want : gameDims;
  const key = `mines:${level.id}`;
  const best = records[key]?.[player];

  const reset = (l = level, keepStarted = true) => {
    setLevel(l);
    setFields(emptyField(l.w, l.h));
    setStarted(null);
    setEnd(null);
    setStartedGame(keepStarted);
  };

  // the clock runs while playing
  useEffect(() => {
    if (started === null || end) return;
    const id = window.setInterval(() => setNow(nowMs()), 250);
    return () => window.clearInterval(id);
  }, [started, end]);
  const seconds = started === null ? 0 : Math.max(0, Math.floor((now - started) / 1000));

  const finish = (next: Field[]) => {
    if (isLost(next)) {
      haptic('error');
      setFields(next.map((f) => (f.mine ? { ...f, open: true } : f)));
      setEnd({ won: false, seconds, record: false });
    } else if (isWon(next)) {
      haptic('combo');
      const s = Math.max(1, Math.round((nowMs() - (started ?? nowMs())) / 1000));
      setFields(next.map((f) => (f.mine ? { ...f, flag: true } : f)));
      setEnd({ won: true, seconds: s, record: submitResult(key, player, s, true) });
    } else {
      playSound('gameSelect');
      haptic('tap');
      setFields(next);
    }
    setNow(nowMs());
  };

  const tap = (i: number) => {
    if (!startedGame || end) return;
    const f = fields[i];
    if (f.flag || f.open) return;
    if (started === null) {
      // the first tap is always safe: the mines are laid now
      const laid = layMines(dims.w, dims.h, level.mines, i);
      setGameDims(dims);
      setStarted(nowMs());
      return finish(open(laid, dims.w, dims.h, i));
    }
    finish(open(fields, dims.w, dims.h, i));
  };

  const toggleFlag = (i: number) => {
    if (!startedGame || end || fields[i].open || started === null) return;
    playSound('gameWall');
    haptic('hit');
    setFields((cur) => cur.map((f, j) => (j === i ? { ...f, flag: !f.flag } : f)));
  };

  const flags = fields.filter((f) => f.flag).length;

  return (
    <div className="game mines" data-board-theme={themes.mines}>
      <div className="game-bar">
        <div className="segmented small" role="tablist">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              role="tab"
              aria-selected={l.id === level.id}
              className={l.id === level.id ? 'active' : ''}
              onClick={() => reset(l, startedGame)}
            >
              {t(`games.mines.${l.id}`)}
            </button>
          ))}
        </div>
        <span className="game-spacer" />
        <span className="game-stat">💣 {level.mines - flags}</span>
        <span className="game-stat">⏱ {clockTime(seconds)}</span>
        {best !== undefined && <span className="game-stat muted">{t('games.bestTime', { time: clockTime(best) })}</span>}
        <button className="btn" onClick={() => reset(level, false)} aria-label={t('games.theme')}>
          ⚙
        </button>
        <button className="btn" onClick={() => reset(level, true)}>
          {t('games.newGame')}
        </button>
      </div>
      <div className="game-stage" ref={stageRef}>
        <div
          className="mines-grid"
          style={{ '--w': dims.w, '--h': dims.h } as CSSProperties}
          role="grid"
          aria-label={t('games.mines.name')}
          onContextMenu={(e) => e.preventDefault()}
        >
          {fields.map((f, i) => (
            <button
              key={i}
              className={`mines-cell ${f.open ? 'open' : ''} ${f.open && f.mine ? 'mine' : ''} ${f.flag ? 'flag' : ''} n${f.n}`}
              onPointerDown={() => {
                const h = { fired: false, timer: 0 };
                h.timer = window.setTimeout(() => {
                  h.fired = true;
                  toggleFlag(i);
                }, HOLD_MS);
                hold.current = h;
              }}
              onPointerUp={() => window.clearTimeout(hold.current?.timer)}
              onPointerLeave={() => window.clearTimeout(hold.current?.timer)}
              onContextMenu={(e) => {
                e.preventDefault();
                toggleFlag(i);
              }}
              onClick={() => {
                if (hold.current?.fired) return;
                tap(i);
              }}
              aria-label={f.open ? (f.mine ? '💣' : String(f.n)) : f.flag ? '⚑' : ''}
            >
              {f.open ? (f.mine ? '💣' : f.n || '') : f.flag ? '⚑' : ''}
            </button>
          ))}
        </div>
        {!startedGame && (
          <GameStart
            gameId="mines"
            player={player}
            recordKey={key}
            hint={t('games.mines.hint')}
            onStart={() => setStartedGame(true)}
            settings={
              <>
                <div className="game-start-row">
                  <span>{t('games.difficulty')}</span>
                  <div className="segmented small" role="tablist" aria-label={t('games.difficulty')}>
                    {LEVELS.map((l) => (
                      <button
                        key={l.id}
                        role="tab"
                        aria-selected={l.id === level.id}
                        className={l.id === level.id ? 'active' : ''}
                        onClick={() => reset(l, false)}
                      >
                        {t(`games.mines.${l.id}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="game-start-row">
                  <span>{t('games.theme')}</span>
                  <select
                    className="game-theme-select"
                    value={themes.mines}
                    onChange={(e) => updateGamesThemes({ mines: e.target.value as MineTheme })}
                  >
                    {MINE_THEMES.map((id) => (
                      <option key={id} value={id}>
                        {t(`games.mines.themes.${id}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            }
          />
        )}
        {end && startedGame && (
          <Result
            won={end.won}
            title={end.won ? t('games.won') : t('games.lost')}
            text={end.won ? t('games.mines.time', { time: clockTime(end.seconds) }) : t('games.mines.boom')}
            stats={(() => {
              const totalSafe = dims.w * dims.h - level.mines;
              const openedSafe = fields.filter((f) => f.open && !f.mine).length;
              const diffLabel = t(`games.mines.${level.id}`);
              if (end.won) {
                return [
                  { label: t('games.stats.time'), value: clockTime(end.seconds), highlight: true },
                  { label: t('games.stats.difficulty'), value: diffLabel },
                  { label: t('games.stats.mines'), value: String(level.mines) },
                  ...(best !== undefined ? [{ label: t('games.stats.best'), value: clockTime(best) }] : []),
                ];
              }
              return [
                { label: t('games.stats.found'), value: `${openedSafe}/${totalSafe}` },
                { label: t('games.stats.time'), value: clockTime(end.seconds) },
                { label: t('games.stats.difficulty'), value: diffLabel },
                { label: t('games.stats.mines'), value: String(level.mines) },
              ];
            })()}
            record={end.record}
            nextLabel={(() => {
              if (!end.won) return undefined;
              const idx = LEVELS.findIndex((l) => l.id === level.id);
              const next = idx >= 0 && idx < LEVELS.length - 1 ? LEVELS[idx + 1] : null;
              return next ? `${t('games.nextStage')}: ${t(`games.mines.${next.id}`)}` : undefined;
            })()}
            onNext={(() => {
              if (!end.won) return undefined;
              const idx = LEVELS.findIndex((l) => l.id === level.id);
              const next = idx >= 0 && idx < LEVELS.length - 1 ? LEVELS[idx + 1] : null;
              return next ? () => reset(next, true) : undefined;
            })()}
            onAgain={() => reset(level, true)}
          />
        )}
      </div>
      <p className="game-hint">{t('games.mines.hint')}</p>
    </div>
  );
}
