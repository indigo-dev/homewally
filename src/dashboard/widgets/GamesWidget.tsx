import { useMemo } from 'react';
import { useStore } from '../../store';
import { useRecords } from '../../games/store';
import { buildLeaderboard, formatRecordValue, type BoardStanding, type PlayerRanking } from '../../games/leaderboard';
import { Avatar } from '../../components/Avatar';
import { Empty, Head, useDash, type WidgetProps } from './shared';
import { t } from '../../i18n';

const MEDALS = ['🥇', '🥈', '🥉'];

function PlayerBadge({ player, size = 26 }: { player: Pick<PlayerRanking, 'member' | 'name'>; size?: number }) {
  if (player.member) return <Avatar member={player.member} size={size} ring={false} />;
  return (
    <span className="dw-hs-guest" style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }} aria-hidden>
      👤
    </span>
  );
}

/** Family highscores widget across all games in the games corner (s 1×1, m 2×1, t 1×2, l 2×2). */
export function GamesWidget({ size }: WidgetProps) {
  const { members: liveMembers } = useStore();
  const liveRecords = useRecords();
  const { openModule, preview } = useDash();
  const members = preview?.games.members ?? liveMembers;
  const records = preview?.games.records ?? liveRecords;
  const lb = useMemo(() => buildLeaderboard(records, members), [records, members]);

  const title = t('dashboard.widgets.games.title');
  const meta = lb.boards.length > 0 ? t('dashboard.highscores.boardsCount', { n: lb.boards.length }) : undefined;

  if (lb.boards.length === 0) {
    return (
      <div className={`dw-hs ${size}`}>
        <Head icon="🎲" iconName="games" title={title} />
        <Empty action={t('dashboard.highscores.play')} onAction={() => openModule('games')}>
          {t('dashboard.highscores.empty')}
        </Empty>
      </div>
    );
  }

  const champ = lb.champions[0];
  const tied = lb.champions.length > 1;

  if (size === 's') {
    return (
      <div className="dw-hs s">
        <Head icon="🎲" iconName="games" title={title} />
        <div className="dw-hs-hero">
          <div className="dw-hs-avatars">
            {lb.champions.slice(0, 3).map((c) => (
              <PlayerBadge key={c.playerId} player={c} size={tied ? 34 : 44} />
            ))}
          </div>
          <strong className="dw-hs-champ-name">{tied ? lb.champions.map((c) => c.name).join(' & ') : champ.name}</strong>
          <span className="dw-hs-crowns">👑 {t('dashboard.highscores.crowns', { n: champ.crowns })}</span>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    return (
      <div className="dw-hs m">
        <Head icon="🎲" iconName="games" title={title} meta={meta} />
        <div className="dw-hs-mid">
          <div className="dw-hs-podium-col">
            {lb.ranking.slice(0, 3).map((r, i) => (
              <div key={r.playerId} className={`dw-hs-rank ${i === 0 ? 'top' : ''}`}>
                <span className="dw-hs-medal" aria-hidden>
                  {MEDALS[i]}
                </span>
                <PlayerBadge player={r} size={22} />
                <span className="dw-hs-rank-name">{r.name}</span>
                <span className="dw-hs-rank-val">👑 {r.crowns}</span>
              </div>
            ))}
          </div>
          <div className="dw-hs-mini-boards">
            {lb.boards.slice(0, 3).map((b) => (
              <BoardRow key={b.spec.key} board={b} compact />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (size === 't') {
    return (
      <div className="dw-hs t">
        <Head icon="🎲" iconName="games" title={title} meta={meta} />
        <div className="dw-hs-banner">
          <PlayerBadge player={champ} size={28} />
          <div className="dw-hs-banner-text">
            <strong>{tied ? lb.champions.map((c) => c.name).join(' & ') : champ.name}</strong>
            <span className="muted">👑 {t('dashboard.highscores.crowns', { n: champ.crowns })}</span>
          </div>
        </div>
        <div className="dw-body dw-scroll dw-hs-list">
          {lb.boards.map((b) => (
            <BoardRow key={b.spec.key} board={b} />
          ))}
        </div>
      </div>
    );
  }

  // l (2×2): Podium strip + full game record board
  return (
    <div className="dw-hs l">
      <Head icon="🎲" iconName="games" title={title} meta={meta} />
      <div className="dw-hs-podium-strip">
        {lb.ranking.slice(0, 3).map((r, i) => (
          <div key={r.playerId} className={`dw-hs-pill ${i === 0 ? 'top' : ''}`}>
            <span className="dw-hs-medal" aria-hidden>
              {MEDALS[i]}
            </span>
            <PlayerBadge player={r} size={24} />
            <span className="dw-hs-pill-name">{r.name}</span>
            <span className="dw-hs-pill-crowns">👑 {r.crowns}</span>
          </div>
        ))}
      </div>
      <div className="dw-body dw-scroll dw-hs-list two-col">
        {lb.boards.map((b) => (
          <BoardRow key={b.spec.key} board={b} />
        ))}
      </div>
    </div>
  );
}

function BoardRow({ board, compact = false }: { board: BoardStanding; compact?: boolean }) {
  const val = formatRecordValue(board.spec.format, board.leader.value);
  return (
    <div className={`dw-hs-row ${compact ? 'compact' : ''}`}>
      <span className="dw-hs-game-icon" aria-hidden>
        {board.spec.icon}
      </span>
      <div className="dw-hs-row-text">
        <span className="dw-hs-game-name">{compact ? board.spec.shortLabel() : board.spec.label()}</span>
        {!compact && <span className="dw-hs-holder muted">{board.leaders.map((l) => l.name).join(' & ')}</span>}
      </div>
      <PlayerBadge player={board.leader} size={compact ? 20 : 22} />
      <strong className="dw-hs-val">{val}</strong>
    </div>
  );
}
