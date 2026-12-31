import { useMemo } from 'react';
import { useStore } from '../../store';
import { useRecords } from '../../games/store';
import { currentLeaderboard, formatRecordValue, type BoardStanding, type PlayerRanking } from '../../games/leaderboard';
import { Avatar } from '../../components/Avatar';
import { Empty, Head, useDash, type WidgetProps } from './shared';
import { t } from '../../i18n';

function names(players: { name: string }[]) {
  const text = players.map((p) => p.name).join(' & ');
  return players.length > 1 && (players.length > 3 || text.length > 19) ? t('games.leaders', { n: players.length }) : text;
}

function PlayerBadge({ player, size = 26 }: { player: Pick<PlayerRanking, 'member' | 'name'>; size?: number }) {
  if (player.member) return <Avatar member={player.member} size={size} ring={false} />;
  return (
    <span className="dw-hs-guest" style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }} aria-hidden>
      👤
    </span>
  );
}

/**
 * Who is ahead this month? The head names the month; without a round this month the lasting records step in.
 * Family highscores across all games in the games corner (s 1×1, m 2×1, t 1×2, l 2×2).
 */
export function GamesWidget({ size }: WidgetProps) {
  const { members: liveMembers } = useStore();
  const liveRecords = useRecords();
  const { openModule, preview } = useDash();
  const members = preview?.games.members ?? liveMembers;
  const records = preview?.games.records ?? liveRecords;
  const lb = useMemo(() => currentLeaderboard(records, members), [records, members]);

  const title = t('dashboard.widgets.games.title');
  const meta = lb.month ?? undefined;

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
  const small = size === 's';
  return (
    <div className={`dw-hs ${size}`}>
      <Head title={title} meta={small ? undefined : meta} />
      <div className="dw-hs-content">
        <div className="dw-hs-hero">
          <div className="dw-hs-avatars">
            {lb.champions.slice(0, 3).map((c) => (
              <PlayerBadge key={c.playerId} player={c} size={small ? 28 : 24} />
            ))}
          </div>
          <strong className="dw-hs-champ-name">{names(lb.champions)}</strong>
          <span className="dw-hs-crowns">
            {tied ? t('games.shared') : '👑'} · {t('dashboard.highscores.crowns', { n: champ.crowns })}
          </span>
        </div>
        {!small && (
          <div className="dw-body dw-scroll dw-hs-list">
            {lb.boards.slice(0, size === 'm' ? 2 : undefined).map((b) => (
              <BoardRow key={b.spec.key} board={b} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BoardRow({ board }: { board: BoardStanding }) {
  return (
    <div className="dw-hs-row">
      <div className="dw-hs-row-text">
        <span className="dw-hs-game-name">{board.spec.label()}</span>
        <span className="dw-hs-holder muted">{names(board.leaders)}</span>
      </div>
      <strong className="dw-hs-val">{formatRecordValue(board.spec.format, board.leader.value)}</strong>
    </div>
  );
}
